"""Configuration workflows use isolated storage and mocked router transports."""
import json
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from core import audit, snapshots
from core.config import settings
from core.security import create_access_token, encrypt_vyos_creds
from main import app
from routers.configure import scheduled_capture
from vyos.client import VyOSClient
from vyos.models import VyOSCredentials, VyOSResponse
from vyos.review import changes
from vyos.ssh_client import VyOSSSHClient


TEXT = """system {
    host-name old
    login {
        user demo {
            authentication {
                encrypted-password "hidden-test-value"
            }
        }
    }
}
"""
NEXT = TEXT.replace("host-name old", "host-name new")
COMMAND = {"op": "set", "path": ["system", "host-name"], "value": "new"}
API = "/api/vyos"


@pytest.fixture
def gui():
    creds = VyOSCredentials(host="mock")
    token = create_access_token({"sub": "operator", "vyos_creds": encrypt_vyos_creds(creds.model_dump())})
    with TestClient(app, cookies={"session": token}) as client:
        yield client


@pytest.fixture(autouse=True)
def router():
    with patch.object(VyOSSSHClient, "load_config", return_value=TEXT) as read, \
            patch.object(VyOSSSHClient, "configure", return_value=True) as apply, \
            patch.object(VyOSSSHClient, "restore_config", return_value=True) as restore:
        yield read, apply, restore


def test_authentication():
    with TestClient(app) as client:
        assert client.get(API + "/snapshots").status_code == 401
        assert client.get(API + "/snapshots/1/download").status_code == 401
        assert client.post(API + "/configure/review", json={}).status_code == 401


def test_stage_review_apply(gui, router):
    read, apply, _ = router
    response = gui.put("/api/stage/system/hostname", json={"hostname": "new"})
    batch = {"tokens": response.json()["staged"]}
    read.assert_not_called()
    apply.assert_not_called()
    assert gui.post(API + "/configure", json=batch).status_code == 409
    preview = gui.post(API + "/configure/review", json=batch).json()
    assert preview["changes"] == [{"path": "system host-name", "kind": "modify",
                                   "before": ["system host-name old"], "after": ["system host-name new"]}]
    assert preview["timed_commit"] is False
    batch.update(revision=preview["revision"], note="test description")
    read.return_value = NEXT
    assert gui.post(API + "/configure", json=batch).status_code == 409
    apply.assert_not_called()
    read.return_value = TEXT
    result = gui.post(API + "/configure", json=batch).json()
    assert result["state"] == "saved"
    apply.assert_called_once_with([COMMAND])
    history = gui.get(API + "/snapshots").json()["versions"]
    assert history[0]["operator"] == "operator"
    assert history[0]["note"] == batch["note"]
    assert audit.get_recent()[-1]["snapshot"] == result["snapshot"]
    assert b"hidden-test-value" not in Path(settings.history_path).read_bytes()
    assert b"test description" not in Path(settings.history_path).read_bytes()


def test_direct_write_requires_backup(gui, router):
    read, apply, _ = router
    read.side_effect = TimeoutError
    assert gui.post("/api/services/ssh/enable").is_error
    apply.assert_not_called()
    read.side_effect = None
    assert gui.post("/api/services/ssh/enable").is_success
    assert snapshots.read("mock:22", 1) == TEXT


def test_restore_review_drift_and_recovery(gui, router):
    read, _, restore = router
    version = gui.post(API + "/snapshots").json()["id"]
    url = f"{API}/snapshots/{version}"
    assert gui.get(url + "/download").text == TEXT
    assert "hidden-test-value" not in gui.get(API + "/config").text
    read.return_value = NEXT
    diff = gui.get(url + "/compare").json()
    assert "+system host-name old" in diff["diff"]
    assert "hidden-test-value" not in json.dumps(diff)
    restore.assert_not_called()
    read.return_value = TEXT
    assert gui.post(url + "/restore", json=diff).status_code == 409
    restore.assert_not_called()
    read.return_value = NEXT
    result = gui.post(url + "/restore", json=diff).json()
    restore.assert_called_once_with(TEXT)
    assert snapshots.read("mock:22", result["snapshot"]) == NEXT
    assert gui.get(url + "/compare?base=2").json()["diff"] == diff["diff"]


def test_upload_requires_matching_preview(gui, router):
    _, _, restore = router
    url = API + "/config/restore"
    assert gui.post(url, files={"file": b"incomplete"}).status_code == 422
    revision = gui.post(url, files={"file": NEXT}).json()["revision"]
    assert gui.post(url, files={"file": TEXT}, data={"revision": revision}).status_code == 409
    restore.assert_not_called()
    assert gui.post(url, files={"file": NEXT}, data={"revision": revision}).is_success
    restore.assert_called_once_with(NEXT)


def test_invalid_masked_and_ordered(gui):
    for cmd in [dict(COMMAND, op="other"), dict(COMMAND, path=[]), dict(COMMAND, value="bad host")]:
        assert gui.post(API + "/configure/review", json={"commands": [cmd]}).status_code == 422
    result = changes(TEXT, [{"op": "delete", "path": ["system", "login"]},
                            {"op": "set", "path": ["system", "api-key"], "value": "hide-me"}])
    assert [item["kind"] for item in result] == ["delete", "add"]
    assert "hidden-test-value" not in str(result) and "hide-me" not in str(result)


@pytest.mark.asyncio
async def test_retention_scheduling_and_exclusion(router):
    client = VyOSClient(VyOSCredentials(host="mock"))
    await scheduled_capture(client)
    await scheduled_capture(client)
    router[0].assert_called_once()
    with snapshots.exclusive(client.router), pytest.raises(HTTPException):
        await client.apply([COMMAND])
    for i in range(32):
        snapshots.record(client.router, TEXT, "commit", "demo")
    history = snapshots.history(client.router)
    assert len(history) == 31 and history[-1]["kind"] == "scheduled"
    assert not snapshots.history("other")
    with pytest.raises(HTTPException):
        snapshots.read("other", history[0]["id"])


@pytest.mark.asyncio
@pytest.mark.parametrize("accepted,state", [(True, "applied"), (False, "rejected")])
async def test_no_retry_after_rest_write(accepted, state, router):
    client = VyOSClient(VyOSCredentials(host="mock", api_key="demo"))
    client._rest.configure = AsyncMock(return_value=VyOSResponse(success=accepted))
    client._rest.save = AsyncMock(return_value=VyOSResponse(success=False))
    with pytest.raises(HTTPException):
        await client.apply([COMMAND])
    assert snapshots.history(client.router)[0]["state"] == state
    assert client._rest.save.await_count == int(accepted)
    router[1].assert_not_called()


def test_timeout_is_unknown(gui, router):
    router[1].side_effect = TimeoutError
    batch = {"commands": [COMMAND]}
    batch["revision"] = gui.post(API + "/configure/review", json=batch).json()["revision"]
    assert gui.post(API + "/configure", json=batch).status_code == 502
    assert snapshots.history("mock:22")[0]["state"] == "unknown"


def test_delete_one_address_and_empty_block():
    text = """interfaces {
 ethernet eth0 {
  address 192.0.2.1/24
  address 192.0.2.2/24
 }
}
service {
 ssh {
 }
}
"""
    diff = changes(text, [
        {"op": "delete", "path": ["interfaces", "ethernet", "eth0", "address"], "value": "192.0.2.1/24"},
        {"op": "delete", "path": ["service", "ssh"]},
    ])
    assert diff[0]["after"] == ["interfaces ethernet eth0 address 192.0.2.2/24"]
    assert diff[1]["before"] == ["service ssh"]


def test_unconfirmed_ssh_save(gui, router):
    from vyos.ssh_client import SaveUnconfirmed

    router[1].side_effect = SaveUnconfirmed("No save acknowledgement")
    batch = {"commands": [COMMAND]}
    batch["revision"] = gui.post(API + "/configure/review", json=batch).json()["revision"]
    response = gui.post(API + "/configure", json=batch)
    assert response.status_code == 502
    assert "Applied" in response.json()["detail"]
    assert snapshots.history("mock:22")[0]["state"] == "applied"


def test_snapshot_failure_blocks_write(gui, router):
    batch = {"commands": [COMMAND]}
    batch["revision"] = gui.post(API + "/configure/review", json=batch).json()["revision"]
    with patch.object(snapshots, "record", side_effect=HTTPException(503, "Storage unavailable")):
        assert gui.post(API + "/configure", json=batch).status_code == 503
    router[1].assert_not_called()


def test_stage_service_and_firewall_delete_are_read_only(gui, router):
    service = gui.post("/api/stage/services/ssh/enable")
    assert service.is_success
    assert snapshots.unseal("mock:22", service.json()["staged"][0])["op"] == "set"
    path = "/firewall/rules/ipv4/input/filter/101"
    token = gui.post("/api" + path + "/confirm-token").json()["confirm_token"]
    deletion = gui.request("DELETE", "/api/stage" + path, json={"confirm_token": token})
    assert deletion.is_success
    command = snapshots.unseal("mock:22", deletion.json()["staged"][0])
    assert command["op"] == "delete"
    assert command["path"][-2:] == ["rule", "101"]
    for operation in router:
        operation.assert_not_called()


def test_reject_different_command_after_review(gui, router):
    preview = gui.post(API + "/configure/review", json={"commands": [COMMAND]}).json()
    changed = {"commands": [dict(COMMAND, value="another")], "revision": preview["revision"]}
    assert gui.post(API + "/configure", json=changed).status_code == 409
    router[1].assert_not_called()
