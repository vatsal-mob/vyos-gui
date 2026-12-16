"""HTTP error envelopes and structured request logging."""
import json
import logging
from datetime import datetime, timezone
from http import HTTPStatus
from time import perf_counter
from uuid import uuid4
from typing import Any

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from starlette.datastructures import MutableHeaders
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger(__name__)


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        data = {
            "time": datetime.fromtimestamp(record.created, timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        for field in ("request_id", "method", "route", "status", "duration_ms"):
            if hasattr(record, field):
                data[field] = getattr(record, field)
        if record.exc_info:
            data["exception"] = self.formatException(record.exc_info)
        return json.dumps(data)


class RequestContext:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        request_id = uuid4().hex
        scope.setdefault("state", {})["request_id"] = request_id
        status = 500
        started = perf_counter()

        async def send_with_id(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                MutableHeaders(scope=message)["x-request-id"] = request_id
            await send(message)

        try:
            await self.app(scope, receive, send_with_id)
        finally:
            route = getattr(scope.get("route"), "path", "")
            logger.info("HTTP request", extra={
                "request_id": request_id, "method": scope["method"], "route": route,
                "status": status, "duration_ms": round((perf_counter() - started) * 1000, 2),
            })


def error(request: Request, status: int, detail: Any,
          headers: dict[str, str] | None = None) -> JSONResponse:
    request_id = request.state.request_id
    try:
        code = HTTPStatus(status).name.lower()
    except ValueError:
        code = "http_error"
    return JSONResponse({"detail": detail, "code": code, "request_id": request_id},
                        status, headers={**(headers or {}), "X-Request-ID": request_id})


async def http_error(request: Request, exc: HTTPException) -> JSONResponse:
    return error(request, exc.status_code, exc.detail, exc.headers)


async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
    # Do not echo input values or validator context, which may contain credentials.
    details = [{key: problem[key] for key in ("type", "loc")}
               for problem in exc.errors()]
    return error(request, 422, details)


async def unexpected_error(request: Request, exc: Exception) -> JSONResponse:
    return error(request, 500, "Internal server error")
