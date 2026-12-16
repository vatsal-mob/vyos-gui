"""Merge VyOS DHCPv4 leases and reservations without losing pool membership."""
import re
import shlex

MAC = re.compile(r"(?:[0-9a-f]{2}:){5}[0-9a-f]{2}")


def inventory(rows: list[str]) -> list[dict] | None:
    if "LEASES_DONE" not in rows or rows[-1] != "CONFIG_DONE":
        return None
    devices = {}

    def add(mac, kind, address, pool, name, expiry=""):
        mac = mac.lower()
        if not MAC.fullmatch(mac):
            return
        device = devices.setdefault(mac, dict(mac=mac, active=False, reserved=False, entries=[]))
        device[kind] = True
        device["entries"].append(dict(ip=address, pool=pool, name=name, expiry=expiry, kind=kind))

    split = rows.index("LEASES_DONE")
    for row in rows[:split]:
        parts = row.split()
        if len(parts) < 3 or parts[2].lower() != "active":
            continue
        # Rolling releases include two timestamps, sometimes with timezone offsets.
        fields = re.split(r"\s{2,}", row.strip())
        if len(fields) >= 7 and fields[2].lower() == "active":
            add(parts[1], "active", parts[0], fields[6], fields[7] if len(fields) > 7 else "", fields[4])
        else:
            add(parts[1], "active", parts[0], parts[8] if len(parts)>8 else "",
                parts[9] if len(parts)>9 else "", " ".join(parts[5:7]))
    mappings = {}
    for row in rows[split+1:-1]:
        try:
            tokens = shlex.split(row)
            i = tokens.index("static-mapping")
            key = (tokens[tokens.index("shared-network-name")+1], tokens[tokens.index("subnet")+1], tokens[i+1])
            mappings.setdefault(key, {})[tokens[i+2]] = tokens[i+3]
        except (ValueError, IndexError):
            continue
    for (pool, _, name), data in mappings.items():
        add(data.get("mac-address") or data.get("mac", ""), "reserved", data.get("ip-address", ""), pool, name)
    return list(devices.values())
