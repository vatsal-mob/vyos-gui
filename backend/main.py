"""FastAPI application entrypoint."""
import sqlite3
import asyncio
from contextlib import asynccontextmanager
import logging
import sys

from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException

from core.http import JsonFormatter, RequestContext, http_error, validation_error, unexpected_error
from vyos.rest_client import connection_pool

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from core.config import settings
from core.dependencies import staging
from core import audit
from core.storage import connect
from routers import auth, system, interfaces, routing, firewall, nat, dhcp, dns, configure, diagnostics, vpn
from routers import services
from routers import audit as audit_router
from routers import ids, flow, adguard
from routers import metrics

handler = logging.StreamHandler(sys.stdout)
handler.setFormatter(JsonFormatter())
logging.basicConfig(level=logging.INFO, handlers=[handler])

audit.install()


@asynccontextmanager
async def lifespan(app):
    tasks = []
    if settings.history_enabled:
        tasks.append(asyncio.create_task(metrics.recorder()))
    if settings.scheduled_backups:
        tasks.append(asyncio.create_task(configure.scheduler()))
    async with connection_pool():
        try:
            yield
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)


app = FastAPI(lifespan=lifespan, title="VyOS GUI API", version="1.6.0")

app.add_exception_handler(StarletteHTTPException, http_error)
app.add_exception_handler(RequestValidationError, validation_error)
app.add_exception_handler(Exception, unexpected_error)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID"],
)
app.add_middleware(RequestContext)

app.include_router(staging)
app.include_router(auth.router)
app.include_router(system.router)
app.include_router(metrics.router)
app.include_router(interfaces.router)
app.include_router(routing.router)
app.include_router(firewall.router)
app.include_router(nat.router)
app.include_router(dhcp.router)
app.include_router(dns.router)
app.include_router(configure.router)
app.include_router(diagnostics.router)
app.include_router(vpn.router)
app.include_router(services.router)
app.include_router(audit_router.router)
app.include_router(ids.router)
app.include_router(flow.router)
app.include_router(adguard.router)


@app.get("/healthz")
async def health():
    return {"status": "ok"}


@app.get("/readyz")
def readiness() -> dict[str, str]:
    try:
        with connect(timeout=2) as db:
            db.execute("SELECT id FROM audit LIMIT 1")
    except (OSError, sqlite3.Error):
        raise HTTPException(503, "Application storage unavailable") from None
    return {"status": "ready"}


@app.get("/api/health/router")
async def router_health(
    monitor: metrics.Monitor = Depends(metrics.selected),
) -> dict[str, bool]:
    try:
        async with asyncio.timeout(10):
            await monitor.ping()
            return {"reachable": True}
    except Exception:
        pass
    raise HTTPException(503, "Router unavailable")
