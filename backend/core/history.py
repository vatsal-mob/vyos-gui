"""Minute observations, with hourly and daily means weighted by valid readings."""
import json
import sqlite3
from contextlib import closing
from pathlib import Path

from core.config import settings

DAY = 86400
WEEK = 7 * DAY
FIELDS = ("cpu_percent", "memory_percent", "disk_percent", "temperature_c",
          "connections", "connected_devices", "download_mbps", "upload_mbps",
          "latency_ms", "jitter_ms", "loss_percent", "wan_available", "reachable")


def aggregate(rows: list[dict]) -> dict:
    counts = {}
    result = {"count": sum(row.get("count", 1) for row in rows)}
    for field in FIELDS:
        pairs = [(row[field], row.get("counts", {}).get(field, 1))
                 for row in rows if row.get(field) is not None]
        count = sum(n for _, n in pairs)
        if count:
            counts[field] = count
            result[field] = round(sum(value*n for value, n in pairs)/count, 6)
    result["counts"] = counts
    return result


def samples(router: str, now: int, seconds: int, point: dict | None = None) -> list:
    path = Path(settings.history_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS history (router TEXT, ts INTEGER, "
                   "data TEXT, PRIMARY KEY(router, ts))")
        db.execute("CREATE TABLE IF NOT EXISTS rollup (router TEXT, span INTEGER, ts INTEGER, "
                   "data TEXT, PRIMARY KEY(router, span, ts))")
        if point is not None:
            db.execute("DELETE FROM history WHERE ts <= ?", (now - WEEK,))
            db.execute("INSERT OR REPLACE INTO history VALUES (?,?,?)",
                       (router, now, json.dumps(point)))
            for span, days in ((3600, 90), (DAY, 365)):
                start = now - now % span
                source = "history" if span == 3600 else "rollup"
                selection = "" if span == 3600 else " AND span=3600"
                rows = db.execute(f"SELECT data FROM {source} WHERE router=? AND ts>=? AND ts<?"
                                  + selection, (router, start, start+span))
                summary = aggregate([json.loads(data) for data, in rows])
                db.execute("INSERT OR REPLACE INTO rollup VALUES (?,?,?,?)",
                           (router, span, start, json.dumps(summary)))
                db.execute("DELETE FROM rollup WHERE span=? AND ts<=?", (span, now-days*DAY))
            return []
        if seconds >= 30 * DAY:
            # Exclude the incomplete current hour for equal comparison windows.
            end = now - now % 3600
            rows = db.execute("SELECT ts,data FROM rollup WHERE router=? AND span=3600 "
                              "AND ts>=? AND ts<? ORDER BY ts", (router, end-seconds, end))
        else:
            rows = db.execute("SELECT ts,data FROM history WHERE router=? AND ts>? AND ts<=? "
                              "ORDER BY ts", (router, now-seconds, now))
        return [dict(ts=ts, **json.loads(data)) for ts, data in rows]
