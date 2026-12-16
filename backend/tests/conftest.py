import os

# Must set env vars BEFORE any app imports trigger Settings() validation
os.environ["SECRET_KEY"] = "a" * 64
os.environ["GUI_USERNAME"] = "admin"
os.environ["GUI_PASSWORD_HASH"] = "$pbkdf2-sha256$260000$dummysaltfortesting00000000000000$dummyhashfortestingpurposesonly000000000000="
os.environ["VYOS_HOST"] = "10.10.10.1"
os.environ["VYOS_SSH_USER"] = "vyos"
os.environ["VYOS_SSH_PASSWORD"] = "vyos"

import pytest


@pytest.fixture(autouse=True)
def isolate_storage(tmp_path, monkeypatch):
    from core.config import settings

    monkeypatch.setattr(settings, "history_path", str(tmp_path / "metrics.sqlite3"))
    monkeypatch.setattr(settings, "history_enabled", False)
    monkeypatch.setattr(settings, "device_history_enabled", False)
    monkeypatch.setattr(settings, "device_flow_enabled", False)
    monkeypatch.setattr(settings, "scheduled_backups", False)
