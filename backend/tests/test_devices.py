from unittest.mock import Mock

import pytest

from core import devices, notifications
from core.config import settings
from core.history import WEEK
from routers import metrics

MAC = "00:22:72:00:00:01"
SECOND = "02:00:00:00:00:02"
ADDRESS = {"ip": "192.0.2.15", "interface": "eth1.40", "vlan": 40}
RAW = ('[{"ifname":"eth1.40","linkinfo":{"info_kind":"vlan","info_data":{"id":40}}}]\n'
       'VLAN_DONE\n192.0.2.15 dev eth1.40 lladdr 00:22:72:00:00:01 REACHABLE\n'
       '192.0.2.16 dev eth1 lladdr 02:00:00:00:00:02 STALE\nNEIGH_DONE')


def test_passive_collection_and_offline_registry():
    assert devices.neighbours(RAW) == {MAC: [ADDRESS]}
    assert devices.neighbours("permission denied") is None
    assert devices.neighbours("NEIGH_DONE") == {}
    assert "American Micro" in devices.vendor(MAC)
    assert devices.vendor(SECOND) == "Locally administered"


def test_observations_and_lease_status_are_independent():
    devices.observe("router", 100, {MAC: [ADDRESS]}, {MAC: 256})
    assert not notifications.feed("router")["events"]
    devices.save("router", MAC, devices.Profile(alias="Office", group="Work", icon="printer"))
    leases = [dict(mac=SECOND, entries=[], active=True, reserved=True)]
    result = devices.listing("router", leases, 101, True)
    assert len(result["items"]) == 2
    assert not result["items"][0].get("observed")
    assert result["items"][1]["observed"] and not result["items"][1]["active"]
    devices.observe("router", 160, None, {})
    assert not devices.listing("router", [], 250, True)["fresh"]
    assert len(devices.detail("router", MAC, 250)["events"]) == 1
    devices.observe("router", 280, {SECOND: [ADDRESS]}, {})
    devices.observe("router", 340, {SECOND: [ADDRESS]}, {})
    devices.observe("router", 400, {MAC: [ADDRESS]}, {MAC: 256})
    assert notifications.feed("router")["unread"] == 1
    assert notifications.feed("router")["events"][0]["category"] == "device"
    rows = devices.listing("router", leases, 400, True)["items"]
    assert len(rows) == 2
    local = next(d for d in rows if d["mac"] == MAC)
    assert local["profile"]["alias"] == "Office"
    assert (local["first_seen"], local["last_seen"]) == (100, 400)
    assert not devices.listing("other", [], 400, True)["items"]
    assert not devices.detail("other", MAC, 400)["samples"]
    assert len(devices.detail("router", MAC, 400)["events"]) == 3
    devices.observe("router", 401+WEEK, {}, {})
    assert devices.detail("router", MAC, 401+WEEK)["samples"] == []


@pytest.mark.asyncio
async def test_flow_snapshots_require_matching_address_mac_interface(monkeypatch):
    monkeypatch.setattr(settings, "device_flow_enabled", True)
    ssh = Mock()
    ssh._exec.return_value = RAW
    row = f"eth1.40 {MAC} unused 192.0.2.15 192.0.2.20 5000 443 tcp 0 4 120"
    ssh.show_flow_accounting.return_value = "\n".join(
        [row, row.replace("eth1.40", "eth2"), row.replace(".15 ", ".16 "), row.replace(MAC, SECOND)])
    monkeypatch.setattr(metrics.default, "ssh", ssh)
    await metrics.record_devices(True)
    await metrics.record_devices(True)
    details = devices.detail(metrics.router_id(), MAC, int(metrics.time()))
    assert details["samples"][-1]["bytes"] == 120
    assert len(details["events"]) == 1
    assert "daily_total" not in details
