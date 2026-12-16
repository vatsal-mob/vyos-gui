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
from core.history import DAY, aggregate, samples
from core import devices, notifications
from vyos.telemetry import core_load, probe_result
from fastapi import Depends
from vyos.client import VyOSClient

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from core.config import settings
from vyos.models import VyOSCredentials
from vyos.ssh_client import VyOSSSHClient
from vyos.transport import run_ssh

router = APIRouter(prefix="/api/metrics", tags=["metrics"])
CACHE_SECONDS = 15
PROBE_FIELDS = ("wan_available", "latency_ms", "loss_percent", "jitter_ms")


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
        self.failures = 0

    async def read(self, collect, ttl):
        async with self.lock:
            interval = max(ttl, min(60, 5 * 2 ** self.failures)) if self.failures else ttl
            if self.updated is None or monotonic() - self.updated >= interval:
                try:
                    self.value = await collect()
                    self.failures = 0
                except Exception as exc:
                    logging.warning("Monitoring failed (%s)", type(exc).__name__)
                    self.value = None
                    self.failures = min(4, self.failures + 1)
                self.updated = monotonic()
            return self.value


class MonitorState:
    def __init__(self):
        self.devices = Cached()
        self.live = Cached()
        self.health = Cached()
        self.baseline = {}


class Monitor:
    def __init__(self, creds, state=None):
        self.ssh = VyOSSSHClient(creds)
        self.state = state if state is not None else MonitorState()
        self.devices = self.state.devices
        self.live = self.state.live
        self.baseline = self.state.baseline

    async def inventory(self):
        return await self.devices.read(lambda: run_ssh(self.ssh.get_devices), 29)

    async def ping(self):
        start = monotonic()
        hostname = await run_ssh(self.ssh._exec, "hostname", timeout=8)
        if not hostname:
            raise HTTPException(503, "Router unavailable")
        return round((monotonic() - start) * 1000, 1)

    async def collect(self):
        latency = await self.state.health.read(self.ping, 4)
        if latency is None:
            raise HTTPException(503, "Router unavailable")
        raw = await run_ssh(self.ssh.get_metrics)
        now = monotonic()
        counters = raw.pop("counters")
        links = raw.pop("links")
        wan = settings.wan_interface or raw["wan"]
        previous, last = self.baseline.get("sample", ({}, 0))
        ticks = raw.pop("core_ticks", {})
        raw["cores"] = core_load(self.baseline.get("ticks", {}), ticks)
        self.baseline["ticks"] = ticks
        speeds, ports = raw.pop("speeds", {}), raw.pop("ports", {})
        traffic = []
        for name, up in links.items():
            rx, tx = rates(previous.get(name), counters.get(name), now - last)
            speed = speeds.get(name)
            utilization = round(max(rx, tx)*100/speed, 2) if speed and rx is not None else None
            traffic.append(dict(name=name, up=up, rx=rx, tx=tx, speed_mbps=speed,
                                utilization=utilization, **ports.get(name, {})))
        self.baseline["sample"] = (counters, now)
        edge = next((item for item in traffic if item["name"] == wan), {})
        raw.update(wan=wan, traffic=traffic, sampled_at=time(), reachable=True,
                   router_latency_ms=latency,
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


# Share bounded cache state per credential fingerprint.
@lru_cache(maxsize=32)
def monitor_state(identity: bytes) -> MonitorState:
    return MonitorState()


def selected(client: VyOSClient = Depends(get_vyos_client)) -> Monitor:
    if client.creds == configured():
        return default
    identity = sha256(client.creds.model_dump_json().encode()).digest()
    return Monitor(client.creds, monitor_state(identity))


@router.get("/glances")
async def glances() -> Metrics:
    if not settings.metrics_enabled:
        raise HTTPException(404, "Not found")
    return Metrics(**await default.read(CACHE_SECONDS))


@router.get("/live")
async def live(monitor: Monitor = Depends(selected)):
    data = await monitor.read()
    enabled = monitor is default and settings.history_enabled
    if enabled and settings.wan_probe_target:
        latest = await asyncio.to_thread(samples, router_id(), int(time()), 125)
        if latest and latest[-1].get("wan_available") is not None:
            data.update({key: latest[-1].get(key) for key in PROBE_FIELDS})
            data["probed_at"] = latest[-1]["ts"]
    return dict(data, history_enabled=enabled, probe_enabled=bool(enabled and settings.wan_probe_target))


@router.get("/history")
async def history(hours: Literal["1", "6", "24", "168", "720"] = "1",
                  monitor: Monitor = Depends(selected)):
    if monitor is not default or not settings.history_enabled:
        return []
    return await asyncio.to_thread(samples, router_id(), int(time()), int(hours)*3600)


@router.get("/comparison")
async def comparison(monitor: Monitor = Depends(selected)) -> dict:
    if monitor is not default or not settings.history_enabled:
        return {"current": {}, "previous": {}}
    now = int(time())
    rows = await asyncio.to_thread(samples, router_id(), now, 60 * DAY)
    split = now - now % 3600 - 30 * DAY
    return {"current": aggregate([r for r in rows if r["ts"] >= split]),
            "previous": aggregate([r for r in rows if r["ts"] < split])}


@router.get("/notifications")
def inbox(client: VyOSClient = Depends(get_vyos_client)) -> dict:
    return notifications.feed(client.router)


@router.put("/thresholds")
def thresholds(limits: notifications.Thresholds, client: VyOSClient = Depends(get_vyos_client)) -> dict:
    return notifications.feed(client.router, limits=limits)


@router.post("/notifications/read")
def mark_read(through: int, client: VyOSClient = Depends(get_vyos_client)) -> dict:
    return notifications.feed(client.router, through=through)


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


async def record_once() -> None:
    try:
        data = await default.read()
    except HTTPException:
        data = {"reachable": False}
    if data["reachable"]:
        probe = {}
        if settings.wan_probe_target:
            try:
                raw = await run_ssh(default.ssh._exec,
                    f"LC_ALL=C ping -n -c 5 -W 1 -w 8 {settings.wan_probe_target}", timeout=10)
                probe = probe_result(raw)
            except Exception:
                logging.warning("WAN probe unavailable")
        data.update(probe)
        point = Metrics(**data).model_dump()
        for key in ("connections", "disk_percent", "temperature_c", *PROBE_FIELDS):
            point[key] = data.get(key)
    else:
        point = data
    await asyncio.to_thread(samples, router_id(), int(time()), 0, point)
    await asyncio.to_thread(notifications.observe, router_id(), data)
    if settings.device_history_enabled:
        await record_devices(data["reachable"])


async def record_devices(reachable: bool) -> None:
    observed = None
    traffic = {}
    if reachable:
        try:
            raw = await run_ssh(
                default.ssh._exec,
                "ip -j -d link show type vlan; echo VLAN_DONE; "
                "ip -4 neigh show nud reachable && echo NEIGH_DONE", timeout=8)
            observed = devices.neighbours(raw)
            if observed and settings.device_flow_enabled:
                flows = await run_ssh(default.ssh.show_flow_accounting)
                traffic = devices.flow_bytes(flows, observed)
        except Exception:
            logging.warning("Optional device telemetry unavailable")
    await asyncio.to_thread(devices.observe, router_id(), int(time()), observed, traffic)


async def record_samples() -> None:
    while True:
        started = monotonic()
        try:
            await record_once()
        except Exception as exc:
            logging.warning("History sample failed (%s)", type(exc).__name__)
        await asyncio.sleep(max(1, 60 - (monotonic() - started)))
