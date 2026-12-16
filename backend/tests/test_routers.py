"""Integration-style tests for API routers using FastAPI TestClient."""
import os

import pytest
from fastapi.testclient import TestClient
from unittest.mock import AsyncMock, MagicMock, patch

from core.security import hash_password, create_access_token, encrypt_vyos_creds
from core.config import settings
from vyos.models import VyOSCredentials

# settings is a singleton already loaded — patch it directly with a real hash
settings.gui_password_hash = hash_password("testpass")


@pytest.fixture(scope="module")
def app():
    from main import app as _app
    return _app


@pytest.fixture(scope="module")
def client(app):
    return TestClient(app, raise_server_exceptions=True)


@pytest.fixture(scope="module")
def session_cookie():
    """Craft a valid session cookie with encrypted VyOS creds."""
    creds = VyOSCredentials(host="10.10.10.1", ssh_user="vyos", ssh_password="vyos")
    encrypted = encrypt_vyos_creds(creds.model_dump())
    token = create_access_token({"sub": "admin", "vyos_creds": encrypted})
    return {"session": token}


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------

def test_healthz(client):
    resp = client.get("/healthz")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_login_success(client):
    resp = client.post(
        "/api/auth/login",
        json={"username": "admin", "password": "testpass"},
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"
    assert "session" in resp.cookies


def test_login_wrong_password(client):
    resp = client.post(
        "/api/auth/login",
        json={"username": "admin", "password": "wrongpass"},
    )
    assert resp.status_code == 401


def test_logout(client, session_cookie):
    resp = client.post("/api/auth/logout", cookies=session_cookie)
    assert resp.status_code == 200


# ---------------------------------------------------------------------------
# Auth guards
# ---------------------------------------------------------------------------

def test_system_info_requires_auth(client):
    resp = client.get("/api/system/info")
    assert resp.status_code == 401


def test_interfaces_requires_auth(client):
    resp = client.get("/api/interfaces/")
    assert resp.status_code == 401


def test_routing_table_requires_auth(client):
    resp = client.get("/api/routing/table")
    assert resp.status_code == 401


def test_firewall_chains_requires_auth(client):
    resp = client.get("/api/firewall/chains")
    assert resp.status_code == 401


def test_nat_source_requires_auth(client):
    resp = client.get("/api/nat/source")
    assert resp.status_code == 401


def test_dhcp_pools_requires_auth(client):
    resp = client.get("/api/dhcp/pools")
    assert resp.status_code == 401


def test_dns_forwarding_requires_auth(client):
    resp = client.get("/api/dns/forwarding")
    assert resp.status_code == 401


def test_services_requires_auth(client):
    resp = client.get("/api/services/")
    assert resp.status_code == 401


# ---------------------------------------------------------------------------
# Services — bool(raw) fix
# ---------------------------------------------------------------------------

def _make_mock_client(retrieve_returns):
    """Build a mock VyOSClient whose retrieve() returns the given values in order."""
    mock = MagicMock()
    mock.retrieve = AsyncMock(side_effect=retrieve_returns)
    return mock


def test_services_list_ssh_empty_string_means_disabled(client, session_cookie):
    """SSH retrieve() returns '' for missing paths — must be treated as disabled."""
    # All services return empty string (SSH path not found)
    from routers.services import SERVICES
    n = len(SERVICES)
    mock_client = _make_mock_client([""] * n)

    with patch("core.dependencies.VyOSClient", return_value=mock_client):
        resp = client.get("/api/services/", cookies=session_cookie)

    assert resp.status_code == 200
    services = resp.json()
    assert all(s["enabled"] is False for s in services), \
        "Empty string from SSH must mean disabled, not enabled"


def test_services_list_ssh_nonempty_string_means_enabled(client, session_cookie):
    """SSH retrieve() returns config text for existing paths — must be treated as enabled."""
    from routers.services import SERVICES
    n = len(SERVICES)
    mock_client = _make_mock_client(["set service ssh"] * n)

    with patch("core.dependencies.VyOSClient", return_value=mock_client):
        resp = client.get("/api/services/", cookies=session_cookie)

    assert resp.status_code == 200
    services = resp.json()
    assert all(s["enabled"] is True for s in services)


def test_services_list_rest_none_means_disabled(client, session_cookie):
    """REST retrieve() returns None for non-existent config path — must be disabled."""
    from routers.services import SERVICES
    n = len(SERVICES)
    mock_client = _make_mock_client([None] * n)

    with patch("core.dependencies.VyOSClient", return_value=mock_client):
        resp = client.get("/api/services/", cookies=session_cookie)

    assert resp.status_code == 200
    services = resp.json()
    assert all(s["enabled"] is False for s in services)


def test_services_list_rest_dict_means_enabled(client, session_cookie):
    """REST retrieve() returns a dict when path exists — must be enabled."""
    from routers.services import SERVICES
    n = len(SERVICES)
    mock_client = _make_mock_client([{"port": 22}] * n)

    with patch("core.dependencies.VyOSClient", return_value=mock_client):
        resp = client.get("/api/services/", cookies=session_cookie)

    assert resp.status_code == 200
    services = resp.json()
    assert all(s["enabled"] is True for s in services)


def test_enable_service_calls_configure(client, session_cookie):
    """POST /services/ssh/enable must call configure with a set op."""
    mock_client = MagicMock()
    mock_client.configure = AsyncMock(return_value=True)

    with patch("core.dependencies.VyOSClient", return_value=mock_client):
        resp = client.post("/api/services/ssh/enable", cookies=session_cookie)

    assert resp.status_code == 200
    assert resp.json()["enabled"] is True
    mock_client.configure.assert_called_once()
    cmd = mock_client.configure.call_args[0][0][0]
    assert cmd["op"] == "set"
    assert cmd["path"] == ["service", "ssh"]


def test_disable_service_calls_configure(client, session_cookie):
    """POST /services/ssh/disable must call configure with a delete op."""
    mock_client = MagicMock()
    mock_client.configure = AsyncMock(return_value=True)

    with patch("core.dependencies.VyOSClient", return_value=mock_client):
        resp = client.post("/api/services/ssh/disable", cookies=session_cookie)

    assert resp.status_code == 200
    assert resp.json()["enabled"] is False
    cmd = mock_client.configure.call_args[0][0][0]
    assert cmd["op"] == "delete"
    assert cmd["path"] == ["service", "ssh"]


def test_enable_unknown_service_returns_404(client, session_cookie):
    resp = client.post("/api/services/nonexistent-svc/enable", cookies=session_cookie)
    assert resp.status_code == 404


def test_disable_unknown_service_returns_404(client, session_cookie):
    resp = client.post("/api/services/nonexistent-svc/disable", cookies=session_cookie)
    assert resp.status_code == 404


def test_enable_service_configure_failure_returns_500(client, session_cookie):
    """If configure raises, endpoint must return 500."""
    mock_client = MagicMock()
    mock_client.configure = AsyncMock(side_effect=Exception("SSH timeout"))

    with patch("core.dependencies.VyOSClient", return_value=mock_client):
        resp = client.post("/api/services/ssh/enable", cookies=session_cookie)

    assert resp.status_code == 500


@pytest.fixture
def metrics_ssh(monkeypatch):
    from routers import metrics

    monkeypatch.setattr(metrics, "default", metrics.Monitor(metrics.configured()))
    leases = (
        "192.0.2.1 aa:bb:cc:dd:ee:01 active\n"
        "192.0.2.2 aa:bb:cc:dd:ee:02 expired\n"
        "192.0.2.3 aa:bb:cc:dd:ee:03 ACTIVE\nLEASES_DONE\n"
        "set service dhcp-server shared-network-name LAN subnet 192.0.2.0/24 "
        "static-mapping pc mac 'AA:BB:CC:DD:EE:01'\n"
        "set service dhcp-server shared-network-name LAN subnet 192.0.2.0/24 "
        "static-mapping tv mac-address 'aa:bb:cc:dd:ee:04'\nCONFIG_DONE"
    )
    def fake(command, **kwargs):
        if "LEASES_DONE" in command:
            return leases
        if command == "hostname":
            return "private"
        return ("87.5\n4096 1024\nup 2 days\n0.24 0.31 0.28\nprivate\nversion\n"
                "default via 10.0.0.1 dev eth1\n1: eth1: <UP,LOWER_UP>\n"
                "eth1: 42 0 0 0 0 0 0 0 57")

    with patch.object(metrics.VyOSSSHClient, "_exec", side_effect=fake) as ssh:
        yield ssh


def test_public_metrics(client, metrics_ssh, monkeypatch):
    url = "/api/metrics/glances"
    with patch("routers.metrics.monotonic", return_value=100) as clock:
        response = client.get(url)
        assert response.status_code == 200
        assert response.json() == {
            "cpu_percent": 12.5, "memory_total": 4096, "memory_used": 1024,
            "memory_percent": 25.0, "uptime": "up 2 days",
            "connected_devices": 3, "active_leases": 2, "static_reservations": 2,
            "interfaces_up": 1, "interfaces_down": 0, "reachable": True,
            "download_mbps": None, "upload_mbps": None, "router_latency_ms": 0,
            "load_1m": 0.24, "load_5m": 0.31, "load_15m": 0.28,
        }
        assert client.get(url).json() == response.json()
        assert metrics_ssh.call_count == 3
        clock.return_value = 115
        metrics_ssh.side_effect = RuntimeError("private details")
        for _ in range(2):
            error = client.get(url)
            assert error.status_code == 503
            assert "private details" not in error.text
        assert metrics_ssh.call_count == 4
        monkeypatch.setattr(settings, "metrics_enabled", False)
        assert client.get(url).status_code == 404
    assert client.get("/api/system/info").status_code == 401


@pytest.mark.asyncio
@pytest.mark.parametrize("login_override", [False, True])
async def test_concurrent_metrics(metrics_ssh, login_override):
    import asyncio
    from routers import metrics
    from vyos.client import VyOSClient

    if login_override:
        creds = metrics.configured().model_copy(update={"host": "192.0.2.100"})
        client = VyOSClient(creds)
        requests = [metrics.live(metrics.selected(client)) for _ in range(24)]
    else:
        requests = [metrics.glances() for _ in range(24)]
    results = await asyncio.gather(*requests)
    assert all(result == results[0] for result in results)
    assert metrics_ssh.call_count == 3


def test_empty_dhcp(client, metrics_ssh):
    from vyos.inventory import inventory
    assert inventory(["LEASES_DONE", "CONFIG_DONE"]) == []


def test_missing_dhcp_data(client, metrics_ssh):
    with patch("vyos.ssh_client.VyOSSSHClient.get_devices", return_value=None):
        assert client.get("/api/metrics/glances").json()["connected_devices"] is None


def test_private_metrics(client, metrics_ssh, session_cookie):
    for path in ["metrics/live", "metrics/history", "dhcp/devices"]:
        assert client.get("/api/"+path).status_code == 401
    assert client.get("/api/metrics/live", cookies=session_cookie).json()["wan"] == "eth1"
    items = client.get("/api/dhcp/devices", cookies=session_cookie).json()
    assert len(items) == 3
    assert items[0]["active"] and items[0]["reserved"]


def test_bandwidth():
    from routers.metrics import rates
    assert rates((0, 0), (2000000, 1000000), 8) == [2, 1]
    assert rates((1, 2), (0, 2), 5) == [None, None]
    assert rates(None, (0, 2), 5) == [None, None]


def test_history_retention(tmp_path, monkeypatch):
    from core.history import samples, WEEK
    monkeypatch.setattr(settings, "history_path", str(tmp_path / "db"))
    for ts in [0, 60, WEEK-60, WEEK]:
        samples("router", ts, 0, {"reachable": ts != WEEK})
    assert samples("other", WEEK, WEEK) == []
    assert len(samples("router", WEEK, WEEK*2)) == 3
    assert samples("router", WEEK, 60) == [{"ts": WEEK, "reachable": False}]


@pytest.mark.asyncio
async def test_wan_override_and_outage(metrics_ssh, monkeypatch):
    from routers import metrics
    from fastapi import HTTPException

    monkeypatch.setattr(settings, "wan_interface", "pppoe0")
    clock = MagicMock(return_value=100)
    monkeypatch.setattr(metrics, "monotonic", clock)
    monitor = metrics.default
    result = await monitor.read()
    assert result["wan"] == "pppoe0" and result["download_mbps"] is None
    original = metrics_ssh.side_effect
    metrics_ssh.side_effect = RuntimeError("offline")
    clock.return_value = 105
    with pytest.raises(HTTPException) as error:
        await monitor.read(0)
    assert error.value.status_code == 503
    metrics_ssh.side_effect = original
    clock.return_value = 115
    assert (await monitor.read(0))["reachable"]


def test_seven_days_of_minute_samples(tmp_path, monkeypatch):
    import sqlite3
    from core.history import WEEK, samples

    path = tmp_path / "history.db"
    monkeypatch.setattr(settings, "history_path", str(path))
    assert samples("router", WEEK, WEEK) == []
    with sqlite3.connect(path) as db:
        db.executemany("INSERT INTO history VALUES (?,?,?)",
                       (("router", ts, '{"cpu_percent":12}') for ts in range(0, WEEK, 60)))
    samples("router", WEEK, 0, {"cpu_percent": 24})
    for hours in (1, 6, 24, 168):
        result = samples("router", WEEK, hours*3600)
        assert len(result) == hours*60
        assert result[-1]["cpu_percent"] == 24


def test_conntrack_vyos_table():
    from routers.diagnostics import _parse_conntrack, _parse_top_talkers

    header = "Id Original src Original dst Reply src Reply dst Protocol State Timeout Mark Zone\n"
    raw = header + (
        "1 192.0.2.1:1234 192.0.2.2:443 192.0.2.2:443 192.0.2.3:1234 tcp ESTABLISHED 30 0\n"
        "2 192.0.2.1:1235 192.0.2.2:53 192.0.2.2:53 192.0.2.3:1235 udp   15 0\n"
        "3 192.0.2.4 192.0.2.2 192.0.2.2 192.0.2.3 icmp 10 0\n"
    )
    tcp, udp, icmp = _parse_conntrack(raw)
    assert (tcp["src"], tcp["dport"], tcp["state"]) == ("192.0.2.1", "443", "ESTABLISHED")
    assert udp["state"] == "" and udp["bytes"] is None
    assert icmp["sport"] == "" and icmp["packets"] is None
    assert _parse_top_talkers(raw)[0] == {"ip": "192.0.2.1", "connections": 2, "bytes": None}
    assert _parse_conntrack(header) == []
    with pytest.raises(ValueError):
        _parse_conntrack("Invalid command")


def test_conntrack_legacy_format():
    from routers.diagnostics import _parse_conntrack

    raw = ("tcp 6 42 ESTABLISHED src=192.0.2.1 dst=192.0.2.2 sport=5000 dport=443 "
           "packets=1 bytes=0 src=192.0.2.2 dst=192.0.2.3 packets=3 bytes=120")
    entry, = _parse_conntrack(raw)
    assert entry["src"] == "192.0.2.1"
    assert entry["packets"] == 1 and entry["bytes"] == 0


def test_audit_restart_restore_export(client, session_cookie, tmp_path):
    import json
    import subprocess
    import sys
    from pathlib import Path
    from time import time
    from core import audit
    from core.backup import snapshot
    from core.history import samples

    path = Path(settings.history_path)
    env = dict(os.environ, HISTORY_PATH=str(path))
    subprocess.run([sys.executable, "-c",
                    "import logging; from core import audit; audit.install(); "
                    "logging.getLogger('routers.auth').info('{\"event\":\"login\"}')"],
                   env=env, check=True)
    assert audit.get_recent()[0]["event"] == "login"
    now = int(time())
    samples("mock", now, 0, {"reachable": True})
    with audit.database() as db:
        db.execute("INSERT INTO audit(created,data) VALUES (0,'{}')")
    backup = tmp_path / "backup"
    snapshot(path, backup)
    clean = tmp_path / "fresh" / "metrics.sqlite3"
    snapshot(backup, clean)
    with pytest.raises(FileExistsError):
        snapshot(backup, clean)
    settings.history_path = str(clean)
    assert samples("mock", now, 60) == [{"ts": now, "reachable": True}]
    assert client.get("/api/audit/export").status_code == 401
    result = client.get("/api/audit/export", cookies=session_cookie)
    assert result.status_code == 200
    assert [json.loads(line)["event"] for line in result.text.splitlines()] == ["login"]


def test_health_recovery(client, session_cookie, monkeypatch, tmp_path):
    from routers import metrics

    assert client.get("/api/health/router").status_code == 401
    with patch.object(metrics.VyOSSSHClient, "_exec", side_effect=[OSError(), "mock"]):
        assert client.get("/api/health/router", cookies=session_cookie).status_code == 503
        assert client.get("/readyz").status_code == 200
        assert client.get("/api/health/router", cookies=session_cookie).status_code == 200
    monkeypatch.setattr(settings, "history_path", str(tmp_path))
    assert client.get("/readyz").status_code == 503
    assert client.get("/healthz").status_code == 200


@pytest.mark.asyncio
async def test_single_recorder_failover(monkeypatch):
    import asyncio
    from routers import metrics

    started = asyncio.Queue()
    retry = asyncio.Event()

    async def run():
        await started.put(asyncio.current_task())
        await asyncio.Event().wait()

    async def wait(_):
        retry.set()
        await resume.wait()

    resume = asyncio.Event()
    monkeypatch.setattr(metrics, "record_samples", run)
    monkeypatch.setattr(metrics.asyncio, "sleep", wait)
    first = asyncio.create_task(metrics.recorder())
    assert await asyncio.wait_for(started.get(), 2) is first
    second = asyncio.create_task(metrics.recorder())
    await asyncio.wait_for(retry.wait(), 2)
    assert started.empty()
    first.cancel()
    await asyncio.gather(first, return_exceptions=True)
    resume.set()
    assert await asyncio.wait_for(started.get(), 2) is second
    second.cancel()
    await asyncio.gather(second, return_exceptions=True)


def test_operations_auth_and_limits(client, session_cookie):
    for method, path in [("get", "comparison"), ("get", "notifications"),
                         ("put", "thresholds"), ("post", "notifications/read?through=2")]:
        assert client.request(method, "/api/metrics/" + path, json={}).status_code == 401
    path = "/api/metrics/thresholds"
    assert client.put(path, json={"cpu_percent": 101}, cookies=session_cookie).status_code == 422
    result = client.put(path, json={"cpu_percent": 72}, cookies=session_cookie)
    assert result.json()["limits"]["cpu_percent"] == 72


@pytest.mark.asyncio
async def test_wan_only_probed_by_enabled_recorder(metrics_ssh, monkeypatch):
    from ipaddress import IPv4Address
    from routers import metrics

    monkeypatch.setattr(settings, "history_enabled", True)
    monkeypatch.setattr(settings, "wan_probe_target", "")
    await metrics.record_once()
    assert metrics_ssh.call_count == 3
    monkeypatch.setattr(settings, "wan_probe_target", IPv4Address("192.0.2.1"))
    metrics_ssh.side_effect = lambda command, timeout: "100% packet loss"
    await metrics.record_once()
    assert metrics_ssh.call_count == 4
    live = await metrics.live(metrics.default)
    assert live["wan_available"] is False
    assert "wan_available" not in (await metrics.glances()).model_dump()
    assert metrics_ssh.call_count == 4


def test_device_profiles(client, session_cookie, metrics_ssh):
    url = "/api/dhcp/inventory"
    path = url + "/aa:bb:cc:dd:ee:01"
    assert client.get(url).status_code == 401
    assert client.get(path).status_code == 401
    assert client.put(path, json={}).status_code == 401
    assert client.put(path, json={"icon": "bad"}, cookies=session_cookie).status_code == 422
    assert client.put(path, json={"alias": "Office"}, cookies=session_cookie).status_code == 200
    data = client.get(url, cookies=session_cookie).json()
    assert len(data["items"]) == 3 and not data["fresh"]
    assert data["items"][0]["profile"]["alias"] == "Office"
    assert client.get(path, cookies=session_cookie).json() == {"events": [], "samples": []}
    assert "Office" not in client.get("/api/metrics/glances").text


def test_reviewed_reservation_targets_matching_subnet(client, session_cookie):
    from core.snapshots import unseal
    from vyos.client import VyOSClient

    mapping = {"pool": "LAN", "ip": "192.0.2.40", "mac": "02:00:00:00:00:01", "name": "lab"}
    path = "/api/stage/dhcp/static-mapping"
    subnets = {"192.0.3.0/24": {}, "192.0.2.0/24": {}}
    with patch.object(VyOSClient, "retrieve", return_value={"LAN": {"subnet": subnets}}):
        result = client.post(path, json=mapping, cookies=session_cookie)
        assert result.status_code == 200
        commands = [unseal("10.10.10.1:22", token) for token in result.json()["staged"]]
        assert len(commands) == 2
        assert all("192.0.2.0/24" in c["path"] for c in commands)
        subnets["192.0.2.0/24"]["static-mapping"] = {"other": {"ip-address": mapping["ip"]}}
        assert client.post(path, json=mapping, cookies=session_cookie).status_code == 409
        subnets["192.0.2.0/25"] = {}
        assert client.post(path, json=mapping, cookies=session_cookie).status_code == 422
