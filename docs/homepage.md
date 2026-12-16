# VyOS GUI metrics for Homepage

Use Homepage’s [Custom API widget](https://gethomepage.dev/widgets/services/customapi/)
to display router health, WAN traffic and DHCP counts. The widget reads JSON
from VyOS GUI. No separate Glances installation or GUI session is required.

## Connect Homepage

1. Configure the backend’s `VYOS_HOST`, `VYOS_PORT`, `VYOS_SSH_USER` and
   `VYOS_SSH_PASSWORD`. The widget always uses this router, even if a user
   selects another router at login. Keep credentials out of Homepage YAML.
2. From the Homepage host or container, test the GUI address with
   `curl -fsS http://vyos-gui:3000/api/metrics/glances`. Replace `vyos-gui`
   with a reachable hostname or LAN IP. Inside a container, `localhost`
   usually points to that container.
3. Copy [the three-card example](homepage-services.yaml) into Homepage’s
   `services.yaml`. If you already have a `Network` group, append its child
   entries only. Keep whichever cards you want.
4. Set each `widget.url` to the endpoint reachable from Homepage. Set each
   `href` to the GUI page reachable from your browser. Reload Homepage and
   compare the cards with the JSON response.

**Anonymous reads are enabled by default.** Restrict access to trusted networks.
Set `METRICS_ENABLED=false` and recreate the backend to disable this route.
Authenticated dashboard and history collection operate independently.
Homepage requests never trigger WAN probes. The dashboard keeps probe results,
per-core CPU, thermal sensors, interface counters, WireGuard status, connection
counts, comparisons and notifications private. The anonymous mappings below
remain unchanged.

## Metric reference

The endpoint returns a flat JSON object. Use the exact field names below in
`mappings`. The example polls at 15 seconds for router and WAN data and
30 seconds for DHCP. Homepage expresses `refreshInterval` in milliseconds.

| Field | Meaning |
|---|---|
| `cpu_percent` | CPU utilization, 0–100 |
| `memory_percent` | Memory utilization, 0–100 |
| `memory_total` | Total RAM in bytes |
| `memory_used` | Used RAM in bytes |
| `uptime` | Human-readable router uptime |
| `load_1m` | One-minute load average |
| `load_5m` | Five-minute load average |
| `load_15m` | Fifteen-minute load average |
| `connected_devices` | Unique MACs across active DHCPv4 leases and reservations |
| `active_leases` | Unique MACs with an active DHCPv4 lease |
| `static_reservations` | Unique reserved MACs, including offline devices |
| `download_mbps` | WAN receive rate in megabits per second |
| `upload_mbps` | WAN transmit rate in megabits per second |
| `interfaces_up` | Non-loopback interfaces with the LOWER_UP flag |
| `interfaces_down` | Non-loopback interfaces without the LOWER_UP flag |
| `router_latency_ms` | SSH command response time in milliseconds, including connection setup when needed |
| `reachable` | True on a successful collection. Check HTTP status for collection failures. |

A device with both a lease and a reservation counts once in the total. For
example, 16 active leases and 6 reservations with 4 shared MACs give 18
devices. These counts describe DHCP records and cannot confirm current presence.
The Devices page can also include saved profiles and observed neighbours without
leases. Profiles, MACs, addresses, observation times and per-device traffic stay
behind authentication. The Homepage total excludes those additional records.

## Troubleshooting

| Symptom | What to check |
|---|---|
| HTTP 404 | Verify the path and `METRICS_ENABLED` on the running backend. |
| HTTP 503 | Check backend SSH connectivity and router settings. Retry after the 15-second cache interval. |
| HTML instead of JSON | Verify the GUI URL and that the reverse proxy forwards `/api/` to the backend. |
| WAN rates are `null` | Wait for two valid samples. Rates reset after counter resets or long gaps. The backend uses the lowest-metric IPv4 default route. Set `WAN_INTERFACE=pppoe0` if that is your actual WAN, then recreate the backend. |
| DHCP counts are `null` | Check that the backend can read both leases and static mappings. A successful empty inventory returns zero. |
| Interface counts are `null` | Check that the router reports non-loopback links. |

See [monitoring and history](../README.md#monitoring-and-history) for the
authenticated dashboard endpoints and storage settings.
