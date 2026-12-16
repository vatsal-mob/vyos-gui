"""httpx-based async wrapper for VyOS HTTP API."""
import asyncio
from collections.abc import AsyncIterator
from contextlib import AsyncExitStack, asynccontextmanager
from http.cookiejar import CookieJar, DefaultCookiePolicy
from typing import Any

import httpx

from vyos.models import VyOSCredentials, VyOSResponse

_pools: dict[asyncio.AbstractEventLoop, dict[bool, httpx.AsyncClient]] = {}


class StatelessCookies(DefaultCookiePolicy):
    def set_ok(self, cookie, request) -> bool:
        return False


def new_client(verify: bool) -> httpx.AsyncClient:
    return httpx.AsyncClient(
        verify=verify, timeout=httpx.Timeout(30, connect=10, pool=3),
        cookies=CookieJar(policy=StatelessCookies()),
        limits=httpx.Limits(max_connections=8, max_keepalive_connections=4),
    )


@asynccontextmanager
async def connection_pool() -> AsyncIterator[None]:
    loop = asyncio.get_running_loop()
    async with AsyncExitStack() as stack:
        _pools[loop] = {verify: await stack.enter_async_context(new_client(verify))
                        for verify in (True, False)}
        try:
            yield
        finally:
            _pools.pop(loop, None)


class RESTClientError(Exception):
    pass


class VyOSRESTClient:
    def __init__(self, creds: VyOSCredentials):
        self.creds = creds
        self._base_url = creds.api_url.rstrip("/")
        self._key = creds.api_key
        self._verify = creds.tls_verify

    @asynccontextmanager
    async def _client(self) -> AsyncIterator[httpx.AsyncClient]:
        pool = _pools.get(asyncio.get_running_loop())
        if pool is not None:
            yield pool[self._verify]
        else:
            async with new_client(self._verify) as client:
                yield client

    async def _post(self, endpoint: str, data: dict[str, Any]) -> VyOSResponse:
        url = f"{self._base_url}/{endpoint.lstrip('/')}"
        import json as _json
        form = {
            "key": self._key,
            "data": _json.dumps(data),
        }
        try:
            async with self._client() as client:
                resp = await client.post(url, data=form)
            resp.raise_for_status()
            payload = resp.json()
            return VyOSResponse(
                success=payload.get("success", False),
                data=payload.get("data"),
                error=payload.get("error"),
            )
        except httpx.ConnectError as e:
            raise RESTClientError("Cannot connect to VyOS API") from e
        except httpx.HTTPStatusError as e:
            raise RESTClientError(f"VyOS API HTTP error {e.response.status_code}") from e
        except Exception as e:
            raise RESTClientError(f"VyOS API request failed ({type(e).__name__})") from e

    async def retrieve(self, path: list[str]) -> VyOSResponse:
        """GET config node value."""
        return await self._post(
            "retrieve",
            {"op": "returnValue", "path": path},
        )

    async def retrieve_values(self, path: list[str]) -> VyOSResponse:
        """GET config node values (list)."""
        return await self._post(
            "retrieve",
            {"op": "returnValues", "path": path},
        )

    async def show_config(self, path: list[str]) -> VyOSResponse:
        """Show configuration at path as dict."""
        return await self._post(
            "retrieve",
            {"op": "showConfig", "path": path},
        )

    async def configure(self, commands: list[dict[str, Any]]) -> VyOSResponse:
        """Send set/delete operations. Each: {"op": "set"|"delete", "path": [...]}."""
        return await self._post("configure", commands)

    async def show(self, path: list[str]) -> VyOSResponse:
        """Operational show command."""
        return await self._post(
            "show",
            {"op": "show", "path": path},
        )

    async def save(self) -> VyOSResponse:
        return await self._post("config-file", {"op": "save"})

    async def generate(self, path: list[str]) -> VyOSResponse:
        return await self._post("generate", {"op": "generate", "path": path})

    async def reboot(self) -> VyOSResponse:
        return await self._post("reboot", {"op": "reboot", "path": ["now"]})

    async def health_check(self) -> bool:
        """Return True if REST API is reachable and key is valid."""
        try:
            resp = await self.show_config(["system", "host-name"])
            return resp.success
        except RESTClientError:
            return False

    async def timed_change(self, commands: list[dict], restore: str | None,
                           minutes: int) -> VyOSResponse:
        """One native timed transaction. Never retry it as a plain commit."""
        if restore is not None:
            return await self._post("config-file", {
                "op": "load", "string": restore, "confirm_time": minutes,
            })
        return await self._post("configure", {"commands": commands, "confirm_time": minutes})

    async def confirm(self) -> VyOSResponse:
        return await self._post("config-file", {"op": "confirm"})
