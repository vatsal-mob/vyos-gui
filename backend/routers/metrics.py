"""Shared monitoring for authenticated views, history and Homepage."""
import fcntl
from pathlib import Path
import asyncio
from time import monotonic, time
from functools import lru_cache
from hashlib import sha256
from typing import Literal
import logging
from core.dependencies import get_vyos_client
from core.history import samples
from fastapi import Depends
from vyos.client import VyOSClient

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from core.config import settings
from vyos.models import VyOSCredentials
from vyos.ssh_client import VyOSSSHClient

router = APIRouter(prefix="/api/metrics", tags=["metrics"])
CACHE_SECONDS = 15


class Metrics(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)

    cpu_percent: float = Field(ge=0, le=100)
    memory_percent: float = Field(ge=0, le=100)
    memory_total: int = Field(gt=0)
    memory_used: int = Field(ge=0)
    uptime: str = Field(min_length=1)
    connected_devices: int | None = Field(ge=0)
    load_1m: float = Field(ge=0)
    load_5m: float = Field(ge=0)
    load_15m: float = Field(ge=0)
    active_leases: int | None
    static_reservations: int | None
    interfaces_up: int | None
    interfaces_down: int | None
    download_mbps: float | None
    upload_mbps: float | None
    router_latency_ms: float | None
    reachable: bool


def rates(previous, current, elapsed):
    if not previous or not current or not 0 < elapsed < 125 or any(
        a < b for a, b in zip(current, previous)
    ):
        return [None, None]
    return [round((a - b) * 8 / elapsed / 1e6, 4) for a, b in zip(current, previous)]


class Cached:
    def __init__(self):
        self.lock = asyncio.Lock()
        self.updated = None
        self.value = None

    async def read(self, collect, ttl):
        async with self.lock:
            if self.updated is None or monotonic() - self.updated >= ttl:
                try:
                    self.value = await collect()
                except Exception as exc:
                    logging.warning("Monitoring failed (%s)", type(exc).__name__)
                    self.value = None
                self.updated = monotonic()
            return self.value


class Monitor:
    def __init__(self, creds):
        self.ssh = VyOSSSHClient(creds)
        self.devices = Cached()
        self.live = Cached()
        self.baseline = {}

    async def inventory(self):
        return await self.devices.read(lambda: asyncio.to_thread(self.ssh.get_devices), 29)

    async def collect(self):
        start = monotonic()
        health = await asyncio.to_thread(self.ssh._exec, "hostname")
        latency = round((monotonic() - start) * 1000, 1)
        raw = await asyncio.to_thread(self.ssh.get_metrics)
        now = monotonic()
        counters = raw.pop("counters")
        links = raw.pop("links")
        wan = settings.wan_interface or raw["wan"]
        previous, last = self.baseline.get("sample", ({}, 0))
        traffic = []
        for name, up in links.items():
            rx, tx = rates(previous.get(name), counters.get(name), now - last)
            traffic.append(dict(name=name, up=up, rx=rx, tx=tx))
        self.baseline["sample"] = (counters, now)
        edge = next((item for item in traffic if item["name"] == wan), {})
        raw.update(wan=wan, traffic=traffic, sampled_at=time(), reachable=True,
                   router_latency_ms=latency if health else None,
                   interfaces_up=sum(links.values()) if links else None,
                   interfaces_down=len(links)-sum(links.values()) if links else None,
                   download_mbps=edge.get("rx"), upload_mbps=edge.get("tx"))
        return raw

    async def read(self, ttl=4):
        raw, devices = await asyncio.gather(self.live.read(self.collect, ttl), self.inventory())
        if raw is None:
            raise HTTPException(503, "Router metrics unavailable")
        return dict(raw, connected_devices=len(devices) if devices is not None else None,
                    active_leases=sum(d["active"] for d in devices) if devices is not None else None,
                    static_reservations=sum(d["reserved"] for d in devices) if devices is not None else None)


def configured():
    return VyOSCredentials(**{k[5:]: v for k, v in settings.model_dump().items()
                              if k.startswith("vyos_")})


default = Monitor(configured())


# Store only the previous counters for login overrides, never their credentials.
@lru_cache(maxsize=32)
def prior_counters(identity: bytes):
    return {}


def selected(client: VyOSClient = Depends(get_vyos_client)) -> Monitor:
    if client.creds == configured():
        return default
    monitor = Monitor(client.creds)
    identity = sha256(client.creds.model_dump_json().encode()).digest()
    monitor.baseline = prior_counters(identity)
    return monitor


@router.get("/glances")
async def glances() -> Metrics:
    if not settings.metrics_enabled:
        raise HTTPException(404, "Not found")
    return Metrics(**await default.read(CACHE_SECONDS))


@router.get("/live")
async def live(monitor: Monitor = Depends(selected)):
    return await monitor.read()


@router.get("/history")
async def history(hours: Literal["1", "6", "24", "168"] = "1",
                  monitor: Monitor = Depends(selected)):
    if monitor is not default or not settings.history_enabled:
        return []
    return await asyncio.to_thread(samples, router_id(), int(time()), int(hours)*3600)


def router_id():
    return f"{settings.vyos_host}:{settings.vyos_port}"


async def recorder() -> None:
    """Only the process holding the shared volume lock may poll the router."""
    path = Path(settings.history_path + ".lock")
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a") as lock:
        while True:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                await asyncio.sleep(5)
        await record_samples()


async def record_samples() -> None:
    while True:
        started = monotonic()
        try:
            try:
                point = Metrics(**await default.read()).model_dump()
            except HTTPException:
                point = {"reachable": False}
            await asyncio.to_thread(samples, router_id(), int(time()), 0, point)
        except Exception as exc:
            logging.warning("History sample failed (%s)", type(exc).__name__)
        await asyncio.sleep(max(1, 60 - (monotonic() - started)))
