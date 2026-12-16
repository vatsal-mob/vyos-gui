"""Persistent structured events in the application's SQLite database."""
import json
import logging
import sqlite3
import time
from collections.abc import Iterator
from contextlib import closing, contextmanager
from pathlib import Path

from core.config import settings


@contextmanager
def database() -> Iterator[sqlite3.Connection]:
    path = Path(settings.history_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path, timeout=2)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS audit "
                   "(id INTEGER PRIMARY KEY, created REAL NOT NULL, data TEXT NOT NULL)")
        db.execute("CREATE INDEX IF NOT EXISTS audit_time ON audit(created)")
        cutoff = time.time() - settings.audit_retention_days * 86400
        db.execute("DELETE FROM audit WHERE created <= ?", (cutoff,))
        yield db


class AuditHandler(logging.Handler):
    def emit(self, record: logging.LogRecord) -> None:
        if not isinstance(record.msg, str) or not record.msg.startswith('{"event"'):
            return
        try:
            # Router log templates put %s fields inside JSON quotes.
            args = tuple(json.dumps(v)[1:-1] if isinstance(v, str) else v
                         for v in record.args or ())
            entry = json.loads(record.msg % args)
            entry["time"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(record.created))
            with database() as db:
                db.execute("INSERT INTO audit(created,data) VALUES (?,?)",
                           (record.created, json.dumps(entry)))
        except Exception as exc:
            logging.error("Audit write failed (%s)", type(exc).__name__)


def install() -> None:
    root = logging.getLogger()
    if not any(isinstance(handler, AuditHandler) for handler in root.handlers):
        root.addHandler(AuditHandler(logging.INFO))
    logging.getLogger("routers").setLevel(logging.INFO)


def get_recent(limit: int = 200) -> list[dict]:
    with database() as db:
        rows = db.execute("SELECT data FROM audit ORDER BY id DESC LIMIT ?", (limit,))
        return [json.loads(row[0]) for row in rows][::-1]


def export_events() -> Iterator[str]:
    """Page through a bounded range without holding locks across network writes."""
    with database() as db:
        end = db.execute("SELECT coalesce(max(id),0) FROM audit").fetchone()[0]
    last = 0
    while last < end:
        with database() as db:
            rows = db.execute("SELECT id,data FROM audit WHERE id>? AND id<=? "
                              "ORDER BY id LIMIT 500", (last, end)).fetchall()
        if not rows:
            break
        for last, data in rows:
            yield data + "\n"
