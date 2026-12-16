"""Regression coverage for migrations and correlated error responses."""
import json
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from time import time

from fastapi.testclient import TestClient

from core.audit import get_recent
from core.backup import snapshot
from core.config import settings
from core.storage import connect
from main import app


def test_requests_have_distinct_ids_without_echoing_validation_inputs(caplog):
    with TestClient(app) as client:
        unauthorized = client.get("/api/system/info")
        invalid = client.post("/api/auth/login?test=do-not-log", json={
            "username": "invalid", "password": ["do-not-echo"],
        })
    assert unauthorized.status_code == 401
    assert invalid.status_code == 422
    assert invalid.json()["detail"] == [{"type": "string_type", "loc": ["body", "password"]}]
    for response in (unauthorized, invalid):
        assert response.headers["x-request-id"] == response.json()["request_id"]
    assert unauthorized.headers["x-request-id"] != invalid.headers["x-request-id"]
    assert "do-not-echo" not in invalid.text
    assert "do-not-log" not in caplog.text


def test_concurrent_upgrade_and_restore_preserve_existing_audit_data(tmp_path, monkeypatch):
    source = Path(settings.history_path)
    event = {"event": "existing"}
    with closing(sqlite3.connect(source)) as db, db:
        db.execute("CREATE TABLE audit (id INTEGER PRIMARY KEY, created REAL NOT NULL, data TEXT NOT NULL)")
        db.execute("INSERT INTO audit VALUES (1, ?, ?)", (time(), json.dumps(event)))

    def version(_):
        with connect() as db:
            return db.execute("PRAGMA user_version").fetchone()[0]

    with ThreadPoolExecutor(max_workers=8) as pool:
        assert list(pool.map(version, range(8))) == [1] * 8
    assert get_recent() == [event]

    restored = tmp_path / "restored" / "metrics.sqlite3"
    snapshot(source, restored)
    monkeypatch.setattr(settings, "history_path", str(restored))
    assert version(None) == 1
    assert get_recent() == [event]


def test_newer_database_reports_unready(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "history_path", str(tmp_path / "future.db"))
    with closing(sqlite3.connect(settings.history_path)) as db:
        db.execute("PRAGMA user_version = 100")
    with TestClient(app) as client:
        assert client.get("/readyz").status_code == 503
        assert client.get("/healthz").status_code == 200
