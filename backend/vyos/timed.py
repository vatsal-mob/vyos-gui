"""Native VyOS commit-confirm. No browser timers or background writes to restore."""
import asyncio
import re
from typing import TYPE_CHECKING
from urllib.parse import urlsplit

from fastapi import HTTPException

from core import confirmations as journal, snapshots
from core.config import settings
from vyos import review

if TYPE_CHECKING:
    from vyos.client import VyOSClient

# Add exact builds only after isolated hardware tests. Tests patch this set locally.
VERIFIED_BUILDS: frozenset[str] = frozenset()
POLICY = ["system", "config-management", "commit-confirm"]
RELOAD = POLICY + ["action", "reload"]


def protected(client: "VyOSClient") -> bool:
    return bool(settings.timed_commit_build and client.creds.host == settings.vyos_host)


def revision(client: "VyOSClient", current: str, target: list) -> str:
    mode = settings.timed_commit_build if protected(client) else ""
    return snapshots.revision(client.router, current, [mode, target])


async def check(client: "VyOSClient", current: str) -> None:
    build = settings.timed_commit_build
    if (not protected(client) or build not in VERIFIED_BUILDS or not client._rest
            or client.creds.port != settings.vyos_port
            or client.creds.api_url != settings.vyos_api_url
            or urlsplit(client.creds.api_url).hostname != client.creds.host
            or RELOAD not in review.validate_text(current)):
        raise HTTPException(409, "Timed changes require a verified build and explicit reload policy.")
    try:
        async with asyncio.timeout(10):
            output = await client._run_ssh(
                client._ssh._exec, "/opt/vyatta/bin/vyatta-op-cmd-wrapper show version"
            )
            action = await client._rest.retrieve(POLICY + ["action"])
    except Exception:
        raise HTTPException(503, "Cannot verify SSH and API connectivity.") from None
    if (not re.search(r"(?m)^Version:\s*VyOS\s+" + re.escape(build) + r"\s*$", output)
            or not action.success or action.data != "reload"):
        raise HTTPException(409, "Router build or rollback policy changed.")


async def preflight(client: "VyOSClient", text: str, commands: list[dict],
                    restore: str | None = None) -> None:
    if not protected(client):
        return
    for command in commands:
        path = command["path"]
        for reserved in (POLICY, ["service", "https"]):
            n = min(len(path), len(reserved))
            if path[:n] == reserved[:n]:
                raise HTTPException(422, "Cannot change the timer or API during a timed commit.")
    if restore is not None:
        rows = review.validate_text(restore)
        https = [row for row in rows if row[:2] == ["service", "https"]]
        original = [row for row in review.validate_text(text) if row[:2] == ["service", "https"]]
        if RELOAD not in rows or original != https:
            raise HTTPException(422, "Restore must preserve reload and HTTPS settings.")
    await check(client, text)


async def start(client: "VyOSClient", version: int, payload: list[dict],
                restore: str | None) -> dict:
    journal.reserve(client.router, version, client.operator)
    row = journal.active(client.router)
    try:
        response = await client._rest.timed_change(payload, restore, journal.MINUTES)
        if not response.success:
            journal.transition(row, "rejected", finish=True)
            raise HTTPException(422, "Timed change rejected.")
        marker = rf"Initialized commit-confirm;\s*{journal.MINUTES} minutes? to confirm before reload"
        if not re.search(marker, str(response.data), re.I):
            raise ValueError
        # Bind confirmation to the first post-commit read, never to a later external edit.
        applied = await asyncio.wait_for(client.running(), timeout=10)
        if applied == snapshots.read(client.router, version):
            raise ValueError
        journal.transition(row, "awaiting_confirmation",
                           digest=snapshots.revision(client.router, applied))
    except Exception:
        if row["state"] == "rejected":
            raise
        journal.transition(row, "unknown")
    return journal.status(row)


async def inspect(client: "VyOSClient", row: dict) -> dict:
    result = journal.status(row)
    result["ready"] = False
    remaining = result["remaining"]
    if remaining and row["state"] != "awaiting_confirmation":
        return result
    try:
        current = await asyncio.wait_for(client.running(), timeout=10)
        original = snapshots.read(client.router, row["version"])
        if not remaining:
            if review.validate_text(current) == review.validate_text(original):
                state = ("rolled_back" if row["state"] in ("awaiting_confirmation", "awaiting_rollback")
                         else "original_verified")
                journal.transition(row, state, finish=True)
                return journal.status(row)
            return dict(result, reason="Expiry reached. Original configuration not yet verified.")
        if current == original:
            return dict(result, reason="Waiting for the new running configuration.")
        await check(client, current)
        digest = snapshots.revision(client.router, current)
        if digest != row["digest"]:
            return dict(result, reason="Configuration changed again. Confirmation blocked.")
        result = journal.status(row)
        result["ready"] = result["remaining"] > journal.MARGIN
        return result
    except Exception:
        return dict(result, reason="Cannot verify router connectivity or configuration.")


async def decide(client: "VyOSClient", version: int, cancel: bool) -> dict:
    with snapshots.exclusive(client.router):
        row = journal.active(client.router)
        if not row or row["version"] != version or row["operator"] != client.operator:
            raise HTTPException(409, "No matching pending change.")
        if row["state"] != "awaiting_confirmation":
            raise HTTPException(409, "This change cannot be confirmed.")
        if cancel:
            journal.transition(row, "awaiting_rollback")
            return journal.status(row)
        if not row["digest"] or not (await inspect(client, row)).get("ready"):
            raise HTTPException(409, "Cannot confirm. Check connectivity and time remaining.")
        journal.transition(row, "confirming")
        if journal.status(row)["remaining"] <= journal.MARGIN:
            journal.transition(row, "awaiting_rollback")
            raise HTTPException(409, "Confirmation window closed.")
        try:
            async with asyncio.timeout(journal.MARGIN - 2):
                response = await client._rest.confirm()
            if not response.success or "reload timer stopped" not in str(response.data).lower():
                raise ValueError
        except Exception:
            journal.transition(row, "confirmation_unknown")
            raise HTTPException(502, "Confirmation uncertain. No save attempted.") from None
        journal.transition(row, "confirmed")
        try:
            if snapshots.revision(client.router, await client.running()) != row["digest"]:
                raise ValueError
            if not (await client._rest.save()).success:
                raise ValueError
        except Exception:
            journal.transition(row, "confirmed_unsaved", finish=True)
            return journal.status(row)
        journal.transition(row, "saved", finish=True)
        return journal.status(row)
