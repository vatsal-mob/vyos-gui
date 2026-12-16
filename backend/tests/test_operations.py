import sqlite3

import pytest

from core.config import settings
from core.history import DAY, aggregate, samples
from core.notifications import Thresholds, configuration, feed, observe
from routers import metrics
from vyos.telemetry import core_load, probe_result, sensors


def test_optional_sensors_and_reset():
    data = sensors(["TEMP 43000", "TEMP 52000", "TEMP bad", "DISK 61", "CONNECTIONS 99",
                    "CORE cpu0 130 70", "SPEED eth1 -1", "SPEED eth0 1000",
                    "eth0: 500 1 2 3 0 0 0 0 900 1 4 5 0 0 0 0", "WG_OK", "WG wg0 1 2"])
    assert data["temperature_c"] == 52 and data["disk_percent"] == 61
    assert data["ports"]["eth0"] == {"errors": 6, "drops": 8}
    assert data["connections"] == 99 and data["speeds"] == {"eth0": 1000}
    assert data["wireguard"]["wg0"] == {"recent": 1, "total": 2}
    assert sensors([])["wireguard"] is None
    assert core_load({"cpu0": (100, 55)}, data["core_ticks"]) == {"cpu0": 50}
    assert core_load({"cpu0": (150, 90)}, data["core_ticks"]) == {"cpu0": None}


def test_wan_observations():
    assert probe_result("permission denied") == {}
    assert probe_result("100% packet loss") == {
        "wan_available": False, "loss_percent": 100, "latency_ms": None, "jitter_ms": None}
    assert probe_result("20% packet loss\nrtt min/avg/max/mdev = 1/2.1/4/0.7 ms") == {
        "wan_available": True, "loss_percent": 20, "latency_ms": 2.1, "jitter_ms": 0.7}


@pytest.mark.asyncio
async def test_comparison_uses_complete_hours_and_observed_weights(monkeypatch):
    now = 200 * DAY + 100
    monkeypatch.setattr(metrics, "time", lambda: now)
    monkeypatch.setattr(settings, "history_enabled", True)
    for age, value in [(40*DAY, 80), (DAY, 30), (DAY-60, 60), (7200, 0), (0, 99)]:
        samples(metrics.router_id(), now-age, 0, {"cpu_percent": value})
    result = await metrics.comparison(metrics.default)
    assert result["previous"]["cpu_percent"] == 80
    assert result["current"]["cpu_percent"] == 30
    assert result["current"]["count"] == 3
    assert len(samples(metrics.router_id(), now, 7*DAY)) == 4
    assert aggregate([{"wan_available": False}, {}, {"wan_available": True}])["wan_available"] == .5
    samples(metrics.router_id(), now+100*DAY, 0, {"reachable": False})
    with sqlite3.connect(settings.history_path) as db:
        assert db.execute("SELECT count(*) FROM rollup WHERE span=3600").fetchone()[0] == 1
        assert db.execute("SELECT count(*) FROM rollup WHERE span=86400").fetchone()[0] == 4


def test_transition_history_and_read_boundary():
    feed("r", limits=Thresholds(cpu_percent=70))
    values = dict(reachable=True, cpu_percent=70, wan="eth0",
                  traffic=[dict(name="eth0", up=True)], wireguard={"wg0": dict(recent=1, total=1)})
    observe("r", values)
    observe("r", values)
    first = feed("r")
    assert first["unread"] == 1 and len(first["active"]) == 1
    values.update(cpu_percent=50, traffic=[dict(name="eth0", up=False)],
                  wireguard={"wg0": dict(recent=0, total=1)})
    observe("r", values)
    configuration("r", 3, "saved")
    result = feed("r", through=first["events"][0]["id"])
    assert result["unread"] == 5
    assert result["active"] == ["WAN interface eth0 down"]
    assert {e["category"] for e in result["events"]} == {
        "alert", "recovery", "interface", "vpn", "configuration"}
    assert not feed("other")["events"]


@pytest.mark.asyncio
async def test_traffic_rank_includes_sources_outside_connection_top_ten():
    from unittest.mock import AsyncMock
    from routers.diagnostics import get_top_talkers

    client = AsyncMock()
    client.show_conntrack.return_value = "\n".join(
        f"tcp ESTABLISHED src=192.0.2.{i} dst=192.0.2.254 bytes={i} src=192.0.2.254 bytes=500"
        for i in range(1, 12))
    result = await get_top_talkers(client)
    assert len(result["talkers"]) == 10
    assert result["by_bytes"][0] == {"ip": "192.0.2.11", "connections": 1, "bytes": 11}
