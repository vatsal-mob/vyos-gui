"""Router-scoped device metadata and passive neighbour observations."""
import gzip
import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from functools import lru_cache
from ipaddress import IPv4Address
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from core import notifications
from core.history import WEEK
from vyos.inventory import MAC


class Profile(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    alias: str = Field(default="", max_length=64)
    group: str = Field(default="", max_length=48)
    icon: Literal["computer", "phone", "server", "printer", "camera", "other"] = "computer"


@lru_cache(maxsize=1)
def registry() -> dict[str, str]:
    with gzip.open(Path(__file__).with_name("vendors.json.gz"), "rt", encoding="utf-8") as source:
        return json.load(source)


def vendor(mac: str) -> str | None:
    if int(mac[:2], 16) & 2:
        return "Locally administered"
    key = mac.replace(":", "").upper()
    values = registry()
    return next((values[key[:n]] for n in (9, 7, 6) if key[:n] in values), None)


def neighbours(raw: str) -> dict[str, list[dict]] | None:
    """Only positive reachability evidence. Distinguish failed and empty reads."""
    links, marker, table = raw.partition("VLAN_DONE\n")
    vlans = {}
    if marker:
        try:
            for link in json.loads(links):
                info = link.get("linkinfo", {})
                if info.get("info_kind") == "vlan":
                    vlans[link["ifname"]] = info["info_data"]["id"]
        except (ValueError, KeyError, TypeError, AttributeError):
            vlans = {}
    rows = (table if marker else raw).splitlines()
    if not rows or rows[-1] != "NEIGH_DONE":
        return None
    result = {}
    for line in rows[:-1]:
        parts = line.split()
        if not parts or parts[-1] != "REACHABLE":
            continue
        try:
            address = str(IPv4Address(parts[0]))
            interface = parts[parts.index("dev") + 1]
            mac = parts[parts.index("lladdr") + 1].lower()
        except (IndexError, ValueError):
            continue
        if not MAC.fullmatch(mac) or int(mac[:2], 16) & 1 or mac == "00:00:00:00:00:00":
            continue
        entry = {"ip": address, "interface": interface, "vlan": vlans.get(interface)}
        if entry not in result.setdefault(mac, []):
            result[mac].append(entry)
    return result


def flow_bytes(raw: str, observed: dict) -> dict[str, int]:
    """A snapshot of matching outbound rows, never a delta or daily total."""
    result = {}
    for line in raw.splitlines():
        fields = line.split()
        if len(fields) < 11 or not fields[10].isdigit():
            continue
        mac = fields[1].lower()
        if any(item["ip"] == fields[3] and item["interface"] == fields[0]
               for item in observed.get(mac, [])):
            size = result.get(mac, 0) + int(fields[10])
            if size < 2**63:
                result[mac] = size
    return result


@contextmanager
def database() -> Iterator[sqlite3.Connection]:
    with notifications.database() as db:
        db.execute("CREATE TABLE IF NOT EXISTS devices (router TEXT, mac TEXT, profile TEXT, "
                   "first_seen INTEGER, last_seen INTEGER, addresses TEXT DEFAULT '[]', "
                   "observed INTEGER DEFAULT 0, PRIMARY KEY(router,mac))")
        db.execute("CREATE TABLE IF NOT EXISTS device_events (router TEXT, mac TEXT, ts INTEGER, "
                   "addresses TEXT, PRIMARY KEY(router,mac,ts))")
        db.execute("CREATE TABLE IF NOT EXISTS device_traffic (router TEXT, mac TEXT, ts INTEGER, "
                   "bytes INTEGER, PRIMARY KEY(router,mac,ts))")
        db.execute("CREATE TABLE IF NOT EXISTS device_scan (router TEXT PRIMARY KEY, ts INTEGER)")
        for table in ("device_events", "device_traffic"):
            db.execute(f"CREATE INDEX IF NOT EXISTS {table}_ts ON {table}(ts)")
        yield db


def observe(router: str, now: int, seen: dict | None, traffic: dict) -> None:
    with database() as db:
        for table in ("device_events", "device_traffic"):
            db.execute(f"DELETE FROM {table} WHERE ts<=?", (now-WEEK,))
        if seen is None:
            return
        previous = db.execute("SELECT ts FROM device_scan WHERE router=?", (router,)).fetchone()
        db.execute("INSERT OR REPLACE INTO device_scan VALUES (?,?)", (router, now))
        known = {row["mac"]: row for row in db.execute(
            "SELECT * FROM devices WHERE router=?", (router,))}
        for mac in seen.keys() | {key for key, row in known.items() if row["observed"]}:
            old = known.get(mac)
            addresses = json.dumps(sorted(seen.get(mac, []), key=lambda e: (e["ip"], e["interface"])))
            if mac in seen:
                if previous and (not old or old["first_seen"] is None):
                    notifications.insert(db, router, "device", f"New device · {mac}")
                if (not old or not old["observed"] or old["addresses"] != addresses
                        or now - old["last_seen"] > 125):
                    db.execute("INSERT OR REPLACE INTO device_events VALUES (?,?,?,?)",
                               (router, mac, now, addresses))
                db.execute("INSERT INTO devices(router,mac,first_seen,last_seen,addresses,observed) "
                           "VALUES (?,?,?,?,?,1) ON CONFLICT(router,mac) DO UPDATE SET "
                           "first_seen=coalesce(first_seen,excluded.first_seen), last_seen=excluded.last_seen,"
                           "addresses=excluded.addresses, observed=1", (router, mac, now, now, addresses))
                if mac in traffic:
                    db.execute("INSERT OR REPLACE INTO device_traffic VALUES (?,?,?,?)",
                               (router, mac, now, traffic[mac]))
            else:
                db.execute("UPDATE devices SET observed=0 WHERE router=? AND mac=?", (router, mac))
                db.execute("INSERT OR REPLACE INTO device_events VALUES (?,?,?,?)",
                           (router, mac, now, addresses))


def save(router: str, mac: str, profile: Profile) -> Profile:
    with database() as db:
        db.execute("INSERT INTO devices(router,mac,profile) VALUES (?,?,?) ON CONFLICT(router,mac) "
                   "DO UPDATE SET profile=excluded.profile", (router, mac, profile.model_dump_json()))
    return profile


def listing(router: str, leases: list[dict], now: int, enabled: bool) -> dict:
    items = {d["mac"]: dict(d) for d in leases}
    with database() as db:
        scan = db.execute("SELECT ts FROM device_scan WHERE router=?", (router,)).fetchone()
        fresh = bool(enabled and scan and 0 <= now - scan["ts"] <= 125)
        for row in db.execute("SELECT * FROM devices WHERE router=?", (router,)):
            mac = row["mac"]
            item = items.setdefault(mac, dict(mac=mac, active=False, reserved=False, entries=[]))
            item.update(first_seen=row["first_seen"], last_seen=row["last_seen"],
                        addresses=json.loads(row["addresses"]), observed=bool(row["observed"] and fresh),
                        profile=json.loads(row["profile"] or "{}"))
    for item in items.values():
        item["vendor"] = vendor(item["mac"])
    return dict(items=list(items.values()), scanned_at=scan["ts"] if scan else None, fresh=fresh)


def detail(router: str, mac: str, now: int) -> dict:
    with database() as db:
        args = (router, mac, now-WEEK)
        events = db.execute("SELECT ts,addresses FROM device_events WHERE router=? AND mac=? "
                            "AND ts>? ORDER BY ts DESC LIMIT 100", args)
        samples = db.execute("SELECT ts,bytes FROM device_traffic WHERE router=? AND mac=? "
                             "AND ts>? ORDER BY ts", args)
        return {"events": [dict(ts=r["ts"], addresses=json.loads(r["addresses"])) for r in events],
                "samples": [dict(r) for r in samples]}
