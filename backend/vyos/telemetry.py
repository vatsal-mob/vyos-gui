"""Optional read-only system counters. Missing sensors remain unknown."""
import re
from typing import Any

# Append to the existing statistics command to avoid extra SSH round trips.
COUNTERS = r"""
printf '\n'
awk '/^cpu[0-9]+ / {print "CORE", $1, $2+$3+$4+$5+$6+$7+$8+$9, $5+$6}' /proc/stat
awk '{print "CONNECTIONS", $1}' /proc/sys/net/netfilter/nf_conntrack_count 2>/dev/null
df -P / | awk 'NR==2 {print "DISK", int($5)}'
for f in /sys/class/thermal/thermal_zone*/temp; do
  if [ -r "$f" ]; then echo "TEMP $(cat "$f" 2>/dev/null)"; fi
done
for f in /sys/class/net/*/speed; do
  if [ -r "$f" ]; then n=${f%/*}; echo "SPEED ${n##*/} $(cat "$f" 2>/dev/null)"; fi
done
if peers=$(wg show all latest-handshakes 2>/dev/null); then
  echo WG_OK
  printf '%s\n' "$peers" | awk -v now="$(date +%s)" 'NF==3 {
    total[$1]++; if ($3>0 && now>=$3 && now-$3<=180) recent[$1]++
  } END {for (i in total) print "WG", i, recent[i]+0, total[i]}'
fi
"""


def sensors(rows: list[str]) -> dict[str, Any]:
    cores, speeds, ports = {}, {}, {}
    disk = connections = peers = None
    temperatures = []
    for line in rows:
        fields = line.split()
        if not fields:
            continue
        key = fields[0]
        try:
            if key == "CORE":
                cores[fields[1]] = (int(fields[2]), int(fields[3]))
            elif key == "SPEED" and int(fields[2]) > 0:
                speeds[fields[1]] = int(fields[2])
            elif key == "TEMP" and 0 < int(fields[1]) < 150000:
                temperatures.append(int(fields[1]) / 1000)
            elif key == "DISK" and 0 <= int(fields[1]) <= 100:
                disk = int(fields[1])
            elif key == "CONNECTIONS":
                connections = int(fields[1])
            elif key == "WG_OK":
                peers = {}
            elif key == "WG" and peers is not None:
                peers[fields[1]] = dict(recent=int(fields[2]), total=int(fields[3]))
            elif key.endswith(":") and len(fields) >= 17:
                ports[key[:-1]] = dict(errors=int(fields[3])+int(fields[11]),
                                      drops=int(fields[4])+int(fields[12]))
        except (IndexError, ValueError):
            continue
    return dict(core_ticks=cores, speeds=speeds, ports=ports, disk_percent=disk,
                connections=connections, temperature_c=max(temperatures, default=None),
                wireguard=peers)


def core_load(previous: dict, current: dict) -> dict[str, float | None]:
    result = {}
    for name, (total, idle) in current.items():
        old_total, old_idle = previous.get(name, (total, idle))
        delta, wait = total - old_total, idle - old_idle
        result[name] = round(100 * (1 - wait / delta), 1) if delta > 0 and 0 <= wait <= delta else None
    return result


def probe_result(text: str) -> dict:
    loss = re.search(r"([\d.]+)% packet loss", text)
    rtt = re.search(r"(?:rtt|round-trip).*?=\s*[\d.]+/([\d.]+)/[\d.]+/([\d.]+)\s*ms", text)
    if not loss or not 0 <= float(loss[1]) <= 100:
        return {}
    return dict(loss_percent=float(loss[1]), wan_available=float(loss[1]) < 100,
                latency_ms=float(rtt[1]) if rtt else None,
                jitter_ms=float(rtt[2]) if rtt else None)
