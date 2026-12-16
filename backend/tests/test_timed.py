"""Exercise native confirmation with a simulated router, isolated DB and clock."""
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi.testclient import TestClient

from core import confirmations, snapshots
from core.config import settings
from core.dependencies import get_vyos_client
from main import app
from vyos import timed
from vyos.client import VyOSClient
from vyos.models import VyOSCredentials, VyOSResponse
from vyos.rest_client import VyOSRESTClient

BASE = "/api/vyos"
STATUS = BASE + "/confirmation"
COMMAND = {"op": "set", "path": ["system", "host-name"], "value": "new"}
BEFORE = """system {
 host-name old
 config-management {
  commit-confirm {
   action reload
  }
 }
}"""
AFTER = BEFORE.replace("host-name old", "host-name new")


@pytest.fixture
def lab(monkeypatch):
    monkeypatch.setattr(settings, "vyos_host", "lab.invalid")
    monkeypatch.setattr(settings, "vyos_api_url", "https://lab.invalid")
    monkeypatch.setattr(settings, "timed_commit_build", "mock-1")
    monkeypatch.setattr(timed, "VERIFIED_BUILDS", frozenset({"mock-1"}))
    client = VyOSClient(VyOSCredentials(host="lab.invalid", api_key="mock", api_url="https://lab.invalid"))
    client.operator = "demo"
    client._ssh._exec = Mock(return_value="Version: VyOS mock-1")
    client.load_config = AsyncMock(return_value=BEFORE)
    client._rest.retrieve = AsyncMock(return_value=VyOSResponse(success=True, data="reload"))
    client._rest.confirm = AsyncMock(return_value=VyOSResponse(success=True, data="Reload timer stopped"))
    client._rest.save = AsyncMock(return_value=VyOSResponse(success=True))
    client._rest.configure = AsyncMock()

    async def apply(commands, restore, minutes):
        assert snapshots.read(client.router, 1) == BEFORE
        assert minutes == confirmations.MINUTES
        client.load_config.return_value = restore or AFTER
        return VyOSResponse(success=True, data=f"Initialized commit-confirm; {minutes} minutes to confirm before reload")

    client._rest.timed_change = AsyncMock(side_effect=apply)
    monkeypatch.setitem(app.dependency_overrides, get_vyos_client, lambda: client)
    with TestClient(app) as gui:
        yield gui, client
    client._rest.configure.assert_not_awaited()


def begin(gui):
    body = {"commands": [COMMAND]}
    review = gui.post(BASE + "/configure/review", json=body).json()
    assert review["timed_commit"]
    body["revision"] = review["revision"]
    result = gui.post(BASE + "/configure", json=body)
    assert result.status_code == 200, result.text
    return result.json()


def expire(client, seconds=0):
    with snapshots.database() as db:
        db.execute("UPDATE confirmations SET deadline=unixepoch()+? WHERE router=?", (seconds, client.router))


def test_confirm_after_restart(lab):
    gui, client = lab
    assert begin(gui)["state"] == "awaiting_confirmation"
    client._rest.save.assert_not_awaited()
    with TestClient(app) as reopened:
        assert reopened.get(STATUS).json()["ready"]
        assert reopened.post(BASE + "/save").status_code == 409
        assert reopened.post(STATUS + "/2/confirm").status_code == 409
        assert reopened.post(STATUS + "/1/confirm").json()["state"] == "saved"
        assert reopened.post(STATUS + "/1/confirm").status_code == 409
        assert reopened.get(STATUS + "?version=1").json()["state"] == "saved"
    client._rest.confirm.assert_awaited_once()
    client._rest.save.assert_awaited_once()
    assert not confirmations.active(client.router)


@pytest.mark.parametrize("cancel", [False, True])
def test_expiry_requires_original_and_blocks_writes(lab, cancel):
    gui, client = lab
    begin(gui)
    if cancel:
        assert gui.post(STATUS + "/1/cancel").json()["state"] == "awaiting_rollback"
    expire(client, seconds=10)
    assert gui.post(STATUS + "/1/confirm").status_code == 409
    expire(client)
    assert not gui.get(STATUS).json()["ready"]
    assert gui.post(BASE + "/save").status_code == 409
    client.load_config.return_value = BEFORE
    assert gui.get(STATUS).json()["state"] == "rolled_back"
    assert snapshots.history(client.router)[0]["state"] == "rolled_back"
    client._rest.confirm.assert_not_awaited()
    client._rest.save.assert_not_awaited()


@pytest.mark.parametrize("failure", ["ssh", "api", "drift", "operator"])
def test_recheck_before_confirmation(lab, failure):
    gui, client = lab
    begin(gui)
    assert gui.get(STATUS).json()["ready"]
    if failure == "ssh":
        client.load_config.side_effect = TimeoutError()
    elif failure == "api":
        client._rest.retrieve.side_effect = TimeoutError()
    elif failure == "operator":
        client.operator = "someone-else"
    else:
        client.load_config.return_value = AFTER.replace("new", "changed")
    assert gui.post(STATUS + "/1/confirm").status_code == 409
    client._rest.confirm.assert_not_awaited()
    client._rest.save.assert_not_awaited()


def test_restore_and_save_failure(lab):
    gui, client = lab
    url = BASE + "/config/restore"
    files = {"file": AFTER}
    preview = gui.post(url, files=files).json()
    assert preview["timed_commit"]
    result = gui.post(url, files=files, data={"revision": preview["revision"]})
    assert result.json()["state"] == "awaiting_confirmation"
    client._rest.timed_change.assert_awaited_once_with([], AFTER, 3)
    client._rest.save.return_value = VyOSResponse(success=False)
    assert gui.post(STATUS + "/1/confirm").json()["state"] == "confirmed_unsaved"
    assert not confirmations.active(client.router)


@pytest.mark.parametrize("step", ["apply", "confirm"])
def test_ambiguous_result_never_saves(lab, step):
    gui, client = lab
    if step == "apply":
        client._rest.timed_change.side_effect = TimeoutError()
        assert begin(gui)["state"] == "unknown"
    else:
        begin(gui)
        client._rest.confirm.side_effect = TimeoutError()
        assert gui.post(STATUS + "/1/confirm").status_code == 502
    assert gui.post(STATUS + "/1/confirm").status_code == 409
    client._rest.save.assert_not_awaited()
    assert confirmations.active(client.router)


@pytest.mark.parametrize("reason", ["build", "policy", "disabled", "change_policy"])
def test_no_unsafe_fallback(lab, monkeypatch, reason):
    gui, client = lab
    body = {"commands": [COMMAND]}
    body["revision"] = gui.post(BASE + "/configure/review", json=body).json()["revision"]
    if reason == "build":
        client._ssh._exec.return_value = "Version: VyOS different"
    elif reason == "policy":
        client._rest.retrieve.return_value = VyOSResponse(success=True, data="reboot")
    elif reason == "disabled":
        monkeypatch.setattr(settings, "timed_commit_build", "")
    else:
        body["commands"] = [{"op": "delete", "path": ["system", "config-management"]}]
        assert gui.post(BASE + "/configure/review", json=body).status_code == 422
    assert gui.post(BASE + "/configure", json=body).is_error
    client._rest.timed_change.assert_not_awaited()


@pytest.mark.asyncio
async def test_native_request_shapes():
    rest = VyOSRESTClient(VyOSCredentials(host="lab.invalid"))
    rest._post = AsyncMock()
    await rest.timed_change([COMMAND], None, 3)
    rest._post.assert_awaited_with("configure", {"commands": [COMMAND], "confirm_time": 3})
    await rest.timed_change([], AFTER, 3)
    rest._post.assert_awaited_with("config-file", {"op": "load", "string": AFTER, "confirm_time": 3})
    await rest.confirm()
    rest._post.assert_awaited_with("config-file", {"op": "confirm"})


def test_native_timer_runs_without_gui(lab, monkeypatch):
    gui, client = lab
    clock = Mock()
    clock.time.return_value = 1000
    monkeypatch.setattr(confirmations, "time", clock)
    reload_at = None

    async def apply(commands, restore, minutes):
        nonlocal reload_at
        reload_at = clock.time() + minutes * 60
        return VyOSResponse(success=True, data="Initialized commit-confirm; 3 minutes to confirm before reload")

    async def read():
        return AFTER if reload_at and clock.time() < reload_at else BEFORE

    client._rest.timed_change.side_effect = apply
    client.load_config.side_effect = read
    assert begin(gui)["remaining"] == 180
    clock.time.return_value = 1181
    # No GUI polling, save, confirm or restore request during the deadline.
    with TestClient(app) as reopened:
        assert reopened.get(STATUS).json()["state"] == "rolled_back"
    client._rest.timed_change.assert_awaited_once()
    client._rest.save.assert_not_awaited()
    client._rest.confirm.assert_not_awaited()


def test_unverified_build_cannot_be_enabled(lab, monkeypatch):
    gui, client = lab
    monkeypatch.setattr(timed, "VERIFIED_BUILDS", frozenset())
    assert gui.post(BASE + "/configure/review", json={"commands": [COMMAND]}).status_code == 409
    assert gui.post(BASE + "/config/restore", files={"file": AFTER}).status_code == 409
    client._rest.timed_change.assert_not_awaited()


def test_changes_on_missing_acknowledgement_stay_locked(lab):
    gui, client = lab
    client._rest.timed_change.side_effect = None
    client._rest.timed_change.return_value = VyOSResponse(success=True, data=None)
    assert begin(gui)["state"] == "unknown"
    assert gui.post(STATUS + "/1/confirm").status_code == 409
    client._rest.confirm.assert_not_awaited()
    client._rest.save.assert_not_awaited()


def test_timer_rejection_does_not_leave_lock(lab):
    gui, client = lab
    client._rest.timed_change.side_effect = None
    client._rest.timed_change.return_value = VyOSResponse(success=False)
    body = {"commands": [COMMAND]}
    body["revision"] = gui.post(BASE + "/configure/review", json=body).json()["revision"]
    assert gui.post(BASE + "/configure", json=body).status_code == 422
    assert confirmations.active(client.router) is None
    assert snapshots.history(client.router)[0]["state"] == "rejected"


def test_status_and_decisions_require_login():
    with TestClient(app) as gui:
        assert gui.get(STATUS).status_code == 401
        assert gui.post(STATUS + "/1/confirm").status_code == 401
        assert gui.post(STATUS + "/1/cancel").status_code == 401
