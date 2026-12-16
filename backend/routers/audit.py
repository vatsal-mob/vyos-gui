"""Audit log read endpoint."""
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse

from core.audit import export_events, get_recent
from core.dependencies import get_vyos_client
from vyos.client import VyOSClient

router = APIRouter(prefix="/api/audit", tags=["audit"])


@router.get("/logs")
def get_audit_logs(
    _: Annotated[VyOSClient, Depends(get_vyos_client)],
    limit: int = Query(200, ge=1, le=1000),
) -> list[dict]:
    """Return recent audit log entries."""
    return get_recent(limit)


@router.get("/export")
def export_audit_logs(
    _: Annotated[VyOSClient, Depends(get_vyos_client)],
) -> StreamingResponse:
    return StreamingResponse(export_events(), media_type="application/x-ndjson", headers={
        "Content-Disposition": 'attachment; filename="audit.ndjson"',
        "Cache-Control": "no-store",
    })
