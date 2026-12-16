"""Network diagnostics — ping, traceroute, ARP table, conntrack, logs."""
import logging
import re
from collections import defaultdict
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from core.dependencies import get_vyos_client
from vyos.client import VyOSClient
from vyos.models import ARPEntry, DiagResult

router = APIRouter(prefix="/api/diag", tags=["diagnostics"])
logger = logging.getLogger(__name__)

_HOST_RE = re.compile(r"^[\w\.\-]+$")


def _validate_host(host: str) -> str:
    if not _HOST_RE.match(host) or len(host) > 253:
        raise HTTPException(status_code=400, detail=f"Invalid host: {host!r}")
    return host


def _parse_arp(raw: str) -> list[ARPEntry]:
    entries: list[ARPEntry] = []
    if not isinstance(raw, str):
        return entries
    for line in raw.splitlines():
        # Format: IP address       HW type     Flags       HW address            Mask     Device
        # or: Address    HWtype  HWaddress   Flags Iface
        parts = line.split()
        if len(parts) >= 3 and re.match(r"^\d{1,3}(\.\d{1,3}){3}$", parts[0]):
            ip = parts[0]
            # Try to find MAC (6 groups of 2 hex digits separated by colons)
            mac = ""
            iface = ""
            for p in parts[1:]:
                if re.match(r"^([0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}$", p):
                    mac = p
                elif re.match(r"^[a-z][a-z0-9\.\-]+$", p) and "." not in p:
                    iface = p
            entries.append(ARPEntry(ip=ip, mac=mac, interface=iface))
    return entries


@router.get("/ping")
async def ping(
    host: str,
    count: int = 4,
    client: Annotated[VyOSClient, Depends(get_vyos_client)] = None,
):
    _validate_host(host)
    if count < 1 or count > 20:
        raise HTTPException(status_code=400, detail="count must be 1–20")
    try:
        output = await client.ping(host, count)
        success = "bytes from" in output or "64 bytes" in output
        logger.info('{"event": "ping", "host": "%s"}', host)
        return DiagResult(host=host, output=output, success=success)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/traceroute")
async def traceroute(
    host: str,
    client: Annotated[VyOSClient, Depends(get_vyos_client)] = None,
):
    _validate_host(host)
    try:
        output = await client.traceroute(host)
        logger.info('{"event": "traceroute", "host": "%s"}', host)
        return DiagResult(host=host, output=output)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/arp", response_model=list[ARPEntry])
async def get_arp(client: Annotated[VyOSClient, Depends(get_vyos_client)]):
    try:
        raw = await client.show_arp()
        return _parse_arp(raw if isinstance(raw, str) else "")
    except Exception as e:
        logger.error("get_arp failed: %s", e)
        raise HTTPException(status_code=500, detail=str(e))


def _parse_conntrack(raw: str) -> list[dict]:
    """Parse conntrack table output into structured records."""
    entries = []
    table = "Original src" in raw and "Original dst" in raw
    for line in raw.splitlines():
        parts = line.split()
        if len(parts) < 3:
            continue
        if table:
            if not parts[0].isdigit() or len(parts) < 6:
                continue
            # Use the original direction only. UDP often has a blank state,
            # in which case the timeout immediately follows the protocol.
            src, _, sport = parts[1].partition(":")
            dst, _, dport = parts[2].partition(":")
            if not all(re.fullmatch(r"(?:[0-9]{1,3}\.){3}[0-9]{1,3}", ip)
                       for ip in (src, dst)):
                continue
            state = parts[6] if len(parts) > 6 and parts[6].isupper() else ""
            entries.append(dict(protocol=parts[5], src=src, dst=dst,
                                sport=sport, dport=dport, state=state,
                                bytes=None, packets=None))
        elif "src=" in line and "dst=" in line:
            original = line.split("src=", 2)
            fields = dict(re.findall(r"(\w+)=([0-9.]+)", "src=" + original[1]))
            if not fields.get("src") or not fields.get("dst"):
                continue
            state = next((p for p in original[0].split()[1:] if p.isupper()), "")
            entries.append(dict(
                protocol=parts[0], src=fields["src"], dst=fields["dst"],
                sport=fields.get("sport", ""), dport=fields.get("dport", ""),
                state=state, bytes=int(fields["bytes"]) if "bytes" in fields else None,
                packets=int(fields["packets"]) if "packets" in fields else None,
            ))
    if not entries and raw.strip() and (not table or re.search(r"(?m)^\s*\d+\s", raw)):
        raise ValueError("Unrecognized connection table")
    return entries


def _parse_top_talkers(raw: str) -> list[dict]:
    counts: dict = defaultdict(lambda: {"connections": 0, "bytes": None})
    for entry in _parse_conntrack(raw):
        item = counts[entry["src"]]
        item["connections"] += 1
        if entry["bytes"] is not None:
            item["bytes"] = (item["bytes"] or 0) + entry["bytes"]
    return sorted(
        [{"ip": k, **v} for k, v in counts.items()],
        key=lambda x: x["connections"],
        reverse=True
    )


@router.get("/conntrack")
async def get_conntrack(client: Annotated[VyOSClient, Depends(get_vyos_client)]):
    """Return parsed conntrack table."""
    try:
        raw = await client.show_conntrack()
        return {"entries": _parse_conntrack(raw if isinstance(raw, str) else "")}
    except Exception as e:
        logger.error("get_conntrack failed: %s", e)
        raise HTTPException(status_code=502, detail="Connection table unavailable") from e


@router.get("/top-talkers")
async def get_top_talkers(client: Annotated[VyOSClient, Depends(get_vyos_client)]):
    """Rank sources by connection count and by reported original-direction bytes."""
    try:
        raw = await client.show_conntrack()
        rows = _parse_top_talkers(raw if isinstance(raw, str) else "")
        volume = sorted((row for row in rows if row["bytes"] is not None),
                        key=lambda row: row["bytes"], reverse=True)
        return {"talkers": rows[:10], "by_bytes": volume[:10]}
    except Exception as e:
        logger.error("get_top_talkers failed: %s", e)
        raise HTTPException(status_code=502, detail="Connection table unavailable") from e
