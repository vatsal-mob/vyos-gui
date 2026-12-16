"""Persist per-router alert transitions, operator thresholds and read status."""
import json
import sqlite3
import time
from collections.abc import Iterator
from contextlib import closing, contextmanager
from pathlib import Path

from pydantic import BaseModel, ConfigDict, Field

from core.config import settings


class Thresholds(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    cpu_percent: float = Field(90, gt=0, le=100)
    memory_percent: float = Field(90, gt=0, le=100)
    disk_percent: float = Field(90, gt=0, le=100)
    temperature_c: float = Field(85, gt=0, le=150)
    latency_ms: float = Field(150, gt=0, le=60000)
    jitter_ms: float = Field(40, gt=0, le=60000)
    loss_percent: float = Field(5, gt=0, le=100)


LABELS = {"cpu_percent": "CPU", "memory_percent": "Memory", "disk_percent": "Disk",
          "temperature_c": "Temperature", "latency_ms": "WAN latency",
          "jitter_ms": "WAN jitter", "loss_percent": "Packet loss"}


@contextmanager
def database() -> Iterator[sqlite3.Connection]:
    path = Path(settings.history_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("CREATE TABLE IF NOT EXISTS notices (id INTEGER PRIMARY KEY AUTOINCREMENT,"
                   "router TEXT, ts INTEGER, category TEXT, message TEXT, seen INTEGER DEFAULT 0)")
        db.execute("CREATE INDEX IF NOT EXISTS notices_by_router ON notices(router,id)")
        db.execute("CREATE TABLE IF NOT EXISTS operations (router TEXT PRIMARY KEY,"
                   "limits TEXT DEFAULT '{}', active TEXT DEFAULT '{}', observed TEXT DEFAULT '{}')")
        yield db


def insert(db: sqlite3.Connection, router: str, category: str, message: str) -> None:
    db.execute("INSERT INTO notices(router,ts,category,message) VALUES (?,?,?,?)",
               (router, int(time.time()), category, message))
    db.execute("DELETE FROM notices WHERE router=? AND id IN (SELECT id FROM notices "
               "WHERE router=? ORDER BY id DESC LIMIT -1 OFFSET 500)", (router, router))


def configuration(router: str, version: int, state: str) -> None:
    with database() as db:
        insert(db, router, "configuration", f"Snapshot #{version} · {state.replace('_', ' ')}")


def observe(router: str, data: dict) -> None:
    with database() as db:
        db.execute("INSERT OR IGNORE INTO operations(router) VALUES (?)", (router,))
        row = db.execute("SELECT * FROM operations WHERE router=?", (router,)).fetchone()
        limits = Thresholds.model_validate_json(row["limits"])
        active = json.loads(row["active"])
        prior = json.loads(row["observed"])

        def alert(key: str, bad: bool, title: str, recovered: str) -> None:
            if bad != (key in active):
                insert(db, router, "alert" if bad else "recovery", title if bad else recovered)
            if bad:
                active[key] = title
            else:
                active.pop(key, None)

        alert("router", not data["reachable"], "Router telemetry unavailable", "Router reconnected")
        if data["reachable"]:
            for key in limits.model_dump():
                if data.get(key) is None:
                    active.pop(key, None)
            if data.get("wan_available") is None:
                active.pop("wan", None)
        if data.get("wan_available") is not None:
            alert("wan", not data["wan_available"], "WAN probe failed", "WAN probe recovered")
        for field, limit in limits.model_dump().items():
            value = data.get(field)
            if value is None:
                continue
            unit = " ms" if field.endswith("_ms") else " °C" if field == "temperature_c" else "%"
            alert(field, value >= limit, f"{LABELS[field]} {value:g}{unit} ≥ {limit:g}{unit}",
                  f"{LABELS[field]} below threshold")
        if data.get("traffic") is not None:
            links = {item["name"]: item["up"] for item in data["traffic"]}
            old = prior.get("links", links)
            for name in old.keys() | links.keys():
                if old.get(name) != links.get(name):
                    state = "removed" if name not in links else "up" if links[name] else "down"
                    insert(db, router, "interface", f"{name} · {state}")
            prior["links"] = links
            edge = data.get("wan")
            if edge or prior.get("wan"):
                edge = edge or prior["wan"]
                prior["wan"] = edge
                alert("uplink", not data.get("wan") or not links.get(edge), f"WAN interface {edge} down", "WAN interface up")
        if data.get("wireguard") is not None:
            peers = data["wireguard"]
            old = prior.get("peers", peers)
            for name in old.keys() | peers.keys():
                if old.get(name) != peers.get(name):
                    peer = peers.get(name, {"recent": 0, "total": 0})
                    insert(db, router, "vpn", f"{name} · {peer['recent']}/{peer['total']} recent handshakes")
            prior["peers"] = peers
        db.execute("UPDATE operations SET active=?, observed=? WHERE router=?",
                   (json.dumps(active), json.dumps(prior), router))


def feed(router: str, limits: Thresholds | None = None, through: int | None = None) -> dict:
    with database() as db:
        if limits:
            db.execute("INSERT INTO operations(router,limits) VALUES (?,?) "
                       "ON CONFLICT(router) DO UPDATE SET limits=excluded.limits",
                       (router, limits.model_dump_json()))
        if through is not None:
            db.execute("UPDATE notices SET seen=1 WHERE router=? AND id<=?", (router, through))
        row = db.execute("SELECT * FROM operations WHERE router=?", (router,)).fetchone()
        events = db.execute("SELECT id, ts, category, message, seen FROM notices WHERE router=? "
                            "ORDER BY id DESC LIMIT 100", (router,)).fetchall()
        unread = db.execute("SELECT count(*) FROM notices WHERE router=? AND seen=0", (router,)).fetchone()[0]
        return {"limits": Thresholds.model_validate_json(row["limits"]) if row else Thresholds(),
                "active": list(json.loads(row["active"]).values()) if row else [],
                "unread": unread, "events": [dict(item) for item in events]}
