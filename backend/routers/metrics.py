"""Anonymous, read-only router statistics for Homepage."""
import asyncio
from time import monotonic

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


_lock = asyncio.Lock()
_expires = 0.0
_snapshot: Metrics | None = None


@router.get("/glances")
async def glances() -> Metrics:
    global _expires, _snapshot
    if not settings.metrics_enabled:
        raise HTTPException(404, "Not found")

    async with _lock:
        if monotonic() >= _expires:
            client = VyOSSSHClient(VyOSCredentials(
                host=settings.vyos_host, port=settings.vyos_port,
                ssh_user=settings.vyos_ssh_user, ssh_password=settings.vyos_ssh_password,
            ))
            try:
                _snapshot = Metrics(**await asyncio.to_thread(client.get_metrics))
            except Exception:
                _snapshot = None
            # Cache failures too, so repeated polls cannot hammer an offline router.
            _expires = monotonic() + CACHE_SECONDS

        if _snapshot is None:
            raise HTTPException(503, "Router metrics unavailable")
        return _snapshot
