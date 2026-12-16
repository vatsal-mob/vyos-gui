"""One aggregate per configured router and minute."""
import json
import sqlite3
from contextlib import closing
from pathlib import Path

from core.config import settings

WEEK = 7 * 86400


def samples(router: str, now: int, seconds: int, point: dict | None = None) -> list:
    path = Path(settings.history_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS history (router TEXT, ts INTEGER, "
                   "data TEXT, PRIMARY KEY(router, ts))")
        if point is not None:
            db.execute("DELETE FROM history WHERE ts <= ?", (now - WEEK,))
            db.execute("INSERT OR REPLACE INTO history VALUES (?,?,?)",
                       (router, now, json.dumps(point)))
            return []
        return [dict(ts=ts, **json.loads(data)) for ts, data in db.execute(
            "SELECT ts,data FROM history WHERE router=? AND ts>? AND ts<=? ORDER BY ts",
            (router, now - seconds, now))]
