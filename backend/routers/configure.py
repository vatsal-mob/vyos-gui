"""Configuration review, guarded application and snapshot management."""
import asyncio
import logging
from typing import Annotated

from fastapi import APIRouter, Depends, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field

from core import confirmations, snapshots
from core.config import settings
from core.dependencies import get_vyos_client
from routers.metrics import configured
from vyos import review, timed
from vyos.client import VyOSClient
from vyos.models import ConfigureCommand

router = APIRouter(prefix="/api/vyos", tags=["configure"])
logger = logging.getLogger(__name__)
Client = Annotated[VyOSClient, Depends(get_vyos_client)]


class Batch(BaseModel):
    tokens: list[str] = Field(default_factory=list, max_length=500)
    commands: list[ConfigureCommand] = Field(default_factory=list, max_length=500)
    revision: str | None = None
    note: str = Field("", max_length=240)

    def resolve(self, client: VyOSClient) -> list[dict]:
        commands = [snapshots.unseal(client.router, token) for token in self.tokens]
        commands.extend(c.model_dump(exclude_none=True) for c in self.commands)
        review.validate(commands, not client.creds.api_key)
        return commands


class Restore(BaseModel):
    revision: str = Field(min_length=64, max_length=64)
    note: str = Field("", max_length=240)


@router.post("/configure/review")
async def preview(batch: Batch, client: Client) -> dict:
    commands = batch.resolve(client)
    text = await client.running()
    await timed.preflight(client, text, commands)
    return {"revision": timed.revision(client, text, commands),
            "changes": review.changes(text, commands), "timed_commit": timed.protected(client)}


@router.post("/configure")
async def batch_configure(batch: Batch, client: Client) -> dict:
    if not batch.revision:
        raise HTTPException(409, "Review the configuration first.")
    return await client.apply(batch.resolve(client), batch.revision, batch.note)


@router.post("/save")
async def save_config(client: Client) -> dict:
    with snapshots.exclusive(client.router):
        confirmations.require_idle(client.router)
        if not await client.save():
            raise HTTPException(502, "Save not confirmed.")
        logger.info('{"event":"config_save"}')
        return {"state": "saved"}


@router.get("/config")
async def get_config(client: Client) -> dict:
    return {"config": review.display(await client.running())}


@router.get("/snapshots")
def list_snapshots(client: Client) -> dict:
    return {"versions": snapshots.history(client.router),
            "scheduled": settings.scheduled_backups and client.creds == configured()}


@router.post("/snapshots")
async def capture(client: Client) -> dict:
    with snapshots.exclusive(client.router):
        text = await client.running()
        return {"id": snapshots.record(client.router, text, "manual", client.operator)}


@router.get("/snapshots/{version}/download")
def download(version: int, client: Client) -> Response:
    return Response(snapshots.read(client.router, version), media_type="text/plain",
                    headers={"Cache-Control": "no-store",
                             "Content-Disposition": f'attachment; filename="vyos-{version}.conf"'})


def comparison(client: VyOSClient, source: str, target: str) -> dict:
    return {"diff": review.compare(source, target), "identical": source == target,
            "revision": timed.revision(client, source, [target]),
            "timed_commit": timed.protected(client)}


@router.get("/snapshots/{version}/compare")
async def compare(version: int, client: Client, base: int | None = None) -> dict:
    target = snapshots.read(client.router, version)
    source = snapshots.read(client.router, base) if base else await client.running()
    if not base:
        await timed.preflight(client, source, [], target)
    return comparison(client, source, target)


@router.post("/snapshots/{version}/restore")
async def restore(version: int, request: Restore, client: Client) -> dict:
    target = snapshots.read(client.router, version)
    result = await client.apply([], request.revision, request.note, target)
    logger.info('{"event":"config_restore","source":%d,"snapshot":%d}', version, result["snapshot"])
    return result


@router.post("/config/restore")
async def upload(file: UploadFile, client: Client, revision: str = Form("")) -> dict:
    data = await file.read(8 * 1024 * 1024 + 1)
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(413, "Configuration exceeds 8 MiB.")
    try:
        text = data.decode()
    except UnicodeDecodeError:
        raise HTTPException(422, "Expected UTF-8 configuration text.") from None
    review.validate_text(text)
    if not revision:
        source = await client.running()
        await timed.preflight(client, source, [], text)
        return comparison(client, source, text)
    return await client.apply([], revision, "Uploaded configuration", text)


async def scheduled_capture(client: VyOSClient) -> None:
    with snapshots.exclusive(client.router):
        if snapshots.due(client.router):
            text = await client.running()
            snapshots.record(client.router, text, "scheduled", "scheduler")


async def scheduler() -> None:
    client = VyOSClient(configured())
    while True:
        try:
            await scheduled_capture(client)
        except Exception as exc:
            logger.warning("Scheduled backup deferred (%s)", type(exc).__name__)
        await asyncio.sleep(300)


@router.get("/confirmation")
async def confirmation(client: Client, response: Response, version: int | None = None) -> dict:
    response.headers["Cache-Control"] = "no-store"
    if not confirmations.active(client.router):
        if version:
            with snapshots.database() as db:
                prior = db.execute("SELECT state FROM snapshots WHERE id=? AND router=? AND operator=?",
                                   (version, client.router, client.operator)).fetchone()
            if prior and prior["state"] in ("saved", "confirmed_unsaved", "rolled_back", "original_verified"):
                return {"state": prior["state"], "snapshot": version, "remaining": 0, "margin": 0}
        return {"state": "idle"}
    with snapshots.exclusive(client.router):
        row = confirmations.active(client.router)
        if not row:
            return {"state": "idle"}
        return await timed.inspect(client, row)


@router.post("/confirmation/{version}/confirm")
async def confirm(version: int, client: Client) -> dict:
    return await timed.decide(client, version, False)


@router.post("/confirmation/{version}/cancel")
async def cancel(version: int, client: Client) -> dict:
    return await timed.decide(client, version, True)
