# VyOS GUI

[![Build & Publish](https://github.com/vatsal-mob/vyos-gui/actions/workflows/docker-publish.yml/badge.svg)](https://github.com/vatsal-mob/vyos-gui/actions/workflows/docker-publish.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Docker](https://img.shields.io/badge/ghcr.io-vatsal--mob%2Fvyos--gui-blue?logo=docker)](https://github.com/vatsal-mob/vyos-gui/pkgs/container/vyos-gui-backend)

A self-hosted web interface for [VyOS](https://vyos.io/) Community Edition. Manage your homelab router without memorising CLI syntax.

![VyOS GUI Login](docs/screenshot.png)

![VyOS GUI Dashboard](docs/vyos-dashboard.png)

## Features

| Section | Capabilities |
|---|---|
| **Dashboard** | Management launchpad for every router area, followed by WAN and system health, interface counters, synchronized charts, CSV export, 30-day comparisons and alerts |
| **Devices** | Device profiles, observed connectivity, lease and VLAN details, saved filters, CSV and reservation review |
| **Homepage** | Anonymous resource, WAN, interface and DHCP totals |
| **Interfaces** | List all interfaces, view/edit IPs, enable/disable, link state |
| **Routing** | Static routes CRUD, full routing table (RIB) viewer |
| **Firewall** | Rules per chain (input/forward/output + named), firewall groups |
| **NAT** | Source & destination NAT rules, add/delete |
| **DHCP** | Pools, active leases with MAC/hostname/expiry |
| **DNS** | Forwarding nameservers, listen addresses, domain overrides |
| **VPN** | WireGuard interface config, peer management, live status |
| **Diagnostics** | Ping, traceroute (from router), ARP table |
| **[Review changes](#review-and-recovery)** | Masked differences, individual removal, change notes and detection of external edits |
| **[Timed confirmation](#timed-confirmation-in-simulation)** | Simulation only. Three-minute countdown, connectivity checks and rollback verification |
| **[Backups](#configuration-backups)** | Encrypted snapshots, daily scheduling, comparison, download and restore |
| **Audit Log** | Persistent event history and authenticated NDJSON export |
| **System** | Hostname, NTP, login users, config viewer, reboot/poweroff |

## Quick Start

### Prerequisites

- Docker & Docker Compose v2
- VyOS rolling release router (tested on VyOS 1.4 / 2025.x)
- SSH access for configuration review and snapshots, plus SFTP for restores. Point SSH and REST at the same router.

### 1. Enable the VyOS HTTP API (optional but recommended)

On your VyOS router:

```
configure
set service https api keys id gui key YOUR-SECRET-KEY
set service https api allow-client address 0.0.0.0/0
commit
save
```

Without an API key the GUI falls back to SSH for all operations.

### 2. Deploy

```bash
git clone https://github.com/vatsal-mob/vyos-gui.git
cd vyos-gui
cp .env.example .env
```

Edit `.env`:

```bash
# Generate a strong secret key:
#   python3 -c "import secrets; print(secrets.token_hex(32))"
SECRET_KEY=your-32-byte-hex-secret

GUI_USERNAME=admin
# Generate a password hash:
#   python3 -c "
#   import hashlib, hmac
#   secret = 'your-32-byte-hex-secret'
#   plain = 'your-gui-password'
#   print(hashlib.pbkdf2_hmac('sha256', plain.encode(), secret.encode()[:16], 260000).hex())
#   "
GUI_PASSWORD_HASH=your-pbkdf2-hex-hash

VYOS_HOST=10.10.10.1
VYOS_SSH_USER=vyos
VYOS_SSH_PASSWORD=vyos
VYOS_API_KEY=YOUR-SECRET-KEY        # from step 1; leave blank to force SSH-only
VYOS_API_URL=https://10.10.10.1
VYOS_TLS_VERIFY=false               # VyOS uses a self-signed cert by default
```

```bash
docker compose up -d
```

Open **http://localhost:3000** and log in.

## Production deployment

Use a single backend and persistent storage for a single router. See the [deployment guide](docs/deployment.md) for Docker Compose, Portainer Git settings, HTTPS, log rotation, and recovery.

## Architecture

```
Browser → React (port 3000) → FastAPI backend (port 8000) → VyOS HTTP API / SSH
```

- **Backend**: Python 3.12 + FastAPI. Tries the VyOS HTTP REST API first; falls back to Paramiko SSH if the API key is not set or unreachable.
- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS + shadcn/ui + Recharts. Uses the Cabling Schedule design system with self-hosted Archivo and IBM Plex Mono fonts; see [DESIGN.md](DESIGN.md).
- **Auth**: JWT session cookie; VyOS credentials are AES-encrypted inside the session token and never stored on disk.

### Interface design

The app uses the **Cabling Schedule** system: a navy management rail, attached port banks with 1px seams, pair-colour blue and orange data inks, shape-coded states, and flat elevation in light and dark themes. The dashboard leads with the management port bank and places the daily health check below it. Standard web controls, review flows and responsive layouts at 375, 768 and 1440 pixels stay intact. [DESIGN.md](DESIGN.md) documents the tokens and components; [PRODUCT.md](PRODUCT.md) records product truth and constraints. Fonts are bundled with the frontend, so the UI makes no external font requests.

## Development

### Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev   # http://localhost:5173
```

### Tests

```bash
cd backend
pytest tests/
```

## Environment Variables

| Variable | Description | Default |
|---|---|---|
| `SECRET_KEY` | Key for JWT signing, password hashing and snapshot encryption | — |
| `GUI_USERNAME` | GUI login username | `admin` |
| `GUI_PASSWORD_HASH` | PBKDF2-SHA256 hex of the GUI password | — |
| `VYOS_HOST` | Router IP or hostname | `10.10.10.1` |
| `VYOS_PORT` | SSH port | `22` |
| `VYOS_SSH_USER` | SSH username | `vyos` |
| `VYOS_SSH_PASSWORD` | SSH password | — |
| `VYOS_API_KEY` | VyOS HTTP API key (enables REST mode) | — |
| `VYOS_API_URL` | VyOS HTTPS base URL | `https://10.10.10.1` |
| `VYOS_TLS_VERIFY` | Verify TLS cert | `false` |
| `WAN_INTERFACE` | Override the lowest-metric IPv4 default route interface | automatic |
| `WAN_PROBE_TARGET` | Optional IPv4 address for the history collector to ping from VyOS | blank (disabled) |
| `HISTORY_ENABLED` | Sample the configured router every minute, even with no browser open | false in code, true in example |
| `TIMED_COMMIT_BUILD` | Reserved for verified VyOS builds. Leave empty. No live builds are approved. | empty |
| `SCHEDULED_BACKUPS` | Capture the default router daily and retain 30 scheduled snapshots | `false` |
| `AUDIT_RETENTION_DAYS` | Days to retain audit events | `180` |
| `DEVICE_HISTORY_ENABLED` | Record reachable IPv4 neighbours and alert on new MACs when history is enabled | false |
| `DEVICE_FLOW_ENABLED` | Collect matching outbound flow snapshots with device history | false |
| `HISTORY_PATH` | SQLite file for history, device profiles, notifications, audit events and encrypted snapshots, relative to the backend working directory | `data/metrics.sqlite3` |
| `METRICS_ENABLED` | Allow anonymous Homepage metrics | `true` |
| `CORS_ORIGINS` | JSON array of allowed CORS origins | `["http://localhost:3000"]` |

## Monitoring and history

The dashboard reads authenticated `/api/metrics/live` every five seconds and
`/api/dhcp/devices` every 30 seconds while visible. The dashboard and Homepage
count distinct MACs across leases and reservations. The authenticated Devices
page uses `/api/dhcp/inventory` and also includes saved profiles and observed
devices without DHCP records. Its total can be higher.

### Device inventory

Deploy the frontend and backend from the same commit. Existing installations
can use profiles and reservation review without enabling device history.

Select a device to edit its alias, group or icon. These profiles persist in
SQLite per router and MAC address. Editing a profile leaves router configuration
unchanged. **Save filter** stores the current search, status and sorting in this
browser under the signed-in username. **CSV** exports just the matching rows.

For an active lease, choose **Stage reservation** in the drawer and inspect the
IP and MAC under **Review changes**. The API checks for one matching subnet and
rejects conflicting reservations within that subnet. Discard unwanted edits or
use the existing reviewed apply workflow.

- **Observed** means VyOS reported a reachable IPv4 neighbour in the last
  successful sample, at most 125 seconds old. A lease, static mapping or missing
  neighbour cannot establish whether a device is currently online. The drawer
  shows VLAN IDs only when reported by the router.
- Set `HISTORY_ENABLED=true` and `DEVICE_HISTORY_ENABLED=true` and recreate the
  backend to enable minute observations for the configured router. The first
  successful sample establishes a baseline. Later first sightings create inbox
  notifications. Rotating MACs can appear as new devices.
- Set `DEVICE_FLOW_ENABLED=true` as well to sample an existing VyOS flow table.
  The collector matches outbound rows by source MAC, IP and ingress interface.
  The drawer groups samples by UTC day and shows the largest snapshot and sample
  count. Overlapping flows, missing devices and incomplete direction coverage
  prevent reliable daily totals. The GUI never enables router flow accounting.
- The collector prunes observation changes and flow snapshots after seven days.
  The drawer lists the most recent 100 changes. Profiles, first and last sightings
  and last observed addresses persist in the database. Disabling collection
  stops new observations and pruning. Protect the SQLite file, its backups and
  CSV exports because they can contain device identifiers.

MAC vendor lookup runs offline against the bundled IEEE prefix index. Locally
administered MACs have no vendor attribution. To refresh the index from a local
Debian `ieee-data` installation, run `python3 scripts/update-device-vendors.py`
from the repository root and rebuild the backend.

### Reading the dashboard

The header shows the last successful reading. A failed refresh or a reading older
than 20 seconds marks cached data stale. Missing values appear as dashes or gaps.
The first rate and per-core CPU readings need two samples. Interface utilization
uses the busier direction divided by the reported link speed. Error and drop
counters combine both directions since the router last reset the counters.
Disk usage covers the root filesystem. Temperature shows the hottest available
thermal zone. WireGuard counts peers with a handshake in the last three minutes.
An idle peer can go longer between handshakes.

Top consumers ranks source IPs by active connection count or by original-direction
bytes reported for those connections. Some VyOS tables omit byte counters.
Use **Customize** to move, hide or widen operations widgets in the current browser.

### History and comparisons

Enable `HISTORY_ENABLED` and mount the data directory on persistent storage.
One collector samples the configured router every minute. Login overrides for
a different router get live data only. The authenticated endpoint
`/api/metrics/history?hours=24` accepts 1, 6, 24 and 168 hours of minute readings,
or 720 hours of completed hourly averages. SQLite retains minute samples for
seven days, hourly summaries for 90 days and daily summaries for 365 days.
Summaries accumulate after upgrade. Each metric is weighted by its available
readings. Missing observations contribute no weight.

Choose a range, then drag on either chart to zoom both charts or use **Zoom in**.
**CSV** exports the selected window with UTC timestamps. Short ranges include
recent browser readings since the latest stored sample. The 30-day view also
compares two consecutive 30-day periods ending at the last complete UTC hour
via `/api/metrics/comparison`. Sample counts help identify partial periods.

### WAN checks and notifications

To enable WAN checks, set `WAN_PROBE_TARGET` to one IPv4 address you have
permission to monitor and restart the backend with history enabled. Each minute
the collector asks VyOS to send five ICMP echoes using its routing table.
`WAN_INTERFACE` selects traffic counters. It does not bind the probe to a link.
Availability measures the fraction of observed checks with at least one reply.
Latency is mean round-trip time and jitter is the reported round-trip deviation.
A blocked target can produce complete loss even when other destinations work.
Leave the target blank to disable probes. SSH response time is measured separately.

Open the bell to filter events, mark notifications read or change thresholds.
Limits and read status are shared per router. Each minute the collector evaluates
CPU, memory, disk, temperature, latency, jitter and packet loss. The inbox records
alert transitions, recoveries, interface changes, changes to WireGuard handshake
counts and configuration outcomes. It displays the latest 100 events and retains
500 per router. Configuration events can still arrive when sampling is disabled.
Detailed readings, notifications, limits and history require authentication.

## Homepage widget

Use the [Custom API widget](https://gethomepage.dev/widgets/services/customapi/)
to display VyOS statistics in Homepage. No Glances server or GUI login is required.

**Anonymous access is enabled by default.** Anyone who can reach the GUI or
backend can read `GET /api/metrics/glances`. Restrict access to trusted networks
or set `METRICS_ENABLED=false` and recreate the backend to disable the route.

Add this card to Homepage’s `services.yaml`. Replace `vyos-gui:3000` with the
GUI address reachable from Homepage for `url` and from your browser for `href`.

```yaml
- Network:
    - VyOS Router:
        icon: vyos.png
        href: http://vyos-gui:3000/dashboard
        widget:
          type: customapi
          url: http://vyos-gui:3000/api/metrics/glances
          refreshInterval: 15000
          mappings:
            - { field: cpu_percent, label: CPU, format: float, suffix: "%" }
            - { field: memory_percent, label: RAM, format: float, suffix: "%" }
            - { field: connected_devices, label: DHCP Devices, format: number }
            - { field: uptime, label: Uptime, format: text }
```

[Copy all three cards](docs/homepage-services.yaml) for router, WAN and DHCP
statistics. The [Homepage integration guide](docs/homepage.md) covers setup,
all 17 fields, how devices are counted and troubleshooting.

## Security Notes

- GUI authentication uses PBKDF2-SHA256 (260 000 iterations) — not bcrypt, to avoid issues with Docker Compose variable substitution on bcrypt hashes.
- GUI sessions store VyOS credentials in an encrypted cookie. Protect the backend SSH credentials in your environment and keep `.env` out of Git.
- All config paths are validated server-side with strict regex to prevent injection.
- Destructive operations (reboot, poweroff, firewall rule delete) require a 60-second confirmation token.

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup, code style guidelines, and the pull request process.

To report a security vulnerability, follow the instructions in [SECURITY.md](.github/SECURITY.md) — please do not open a public issue.

## License

MIT — see [LICENSE](LICENSE).

## Production operations

- `GET /healthz` reports process liveness. `GET /readyz` checks writable SQLite storage and returns 503 if unavailable. Compose uses readiness.
- Signed-in users can check SSH connectivity to their selected router at `GET /api/health/router`. An unavailable router returns 503 independently of application readiness.
- Audit Log shows the latest 200 events. **Export all (NDJSON)** downloads retained events oldest first from authenticated `GET /api/audit/export`. `AUDIT_RETENTION_DAYS` defaults to 180. Expired events are removed during audit access and readiness checks.
- Audit and seven-day history share `HISTORY_PATH` (default `data/metrics.sqlite3`). Audit stays enabled when history is disabled. With history enabled, one process holds a Linux file lock beside the database and samples every minute. Run all workers against the same local volume with working file locks. Standby workers retry every five seconds.

### Back up and restore

From the checkout with the backend virtual environment active, run the following against the default Compose bind mount. Choose a fresh filename for each backup.

```sh
cd backend
python -m core.backup ../data/metrics.sqlite3 ../data/backups/pre-upgrade.sqlite3
```

The SQLite backup API supports online snapshots. The command checks integrity, creates a private file and refuses to replace an existing destination. Keep a protected copy off-host and back up deployment settings separately. For a named volume, run the same module inside the backend container with paths under `/app/data`, then copy the backup out of the volume.

Restore with all backend workers stopped. In a clean checkout with the same environment settings and an empty data directory, run from `backend/` using the path to your saved file.

```sh
python -m core.backup /path/to/pre-upgrade.sqlite3 ../data/metrics.sqlite3
cd ..
docker compose up -d --wait
curl -fsS http://localhost:8000/readyz
```

Sign in and check history and audit events. For Portainer, restore into a fresh volume using a one-off backend container before starting the stack. Preserve the original volume until verification succeeds.

### Release and rollback

Pull requests run backend unit and API integration tests, frontend checks and Chromium tests, then build both images and smoke-test them together. To run the deployment check locally, build both Dockerfiles and pass the two local image names to `bash scripts/smoke.sh BACKEND_IMAGE FRONTEND_IMAGE`. It uses disposable containers with history disabled and loopback-only ports.

Pushes to main publish the tested images with the full commit SHA and `latest`. A matching release tag such as `v1.6.0` publishes the commit SHA and version tags. `docker-compose.portainer.yml` defaults both services to `latest`, so no `VYOS_GUI_VERSION` is required; set it to a published release tag or full commit SHA when you need a reproducible pin. Update the frontend package and lockfile, app version and FastAPI version together for a release, and verify the chosen image tag exists in GHCR before deploying. For a local checkout, build with Docker Compose.

Before upgrading, record the current image pair and take a snapshot. SQLite schema migrations run transactionally when the backend first opens the database. To roll back, set `VYOS_GUI_VERSION` to the previous release or commit SHA and redeploy both services together. If that release needs an older database, restore its snapshot into a new volume first. Verify readiness, login, history and audit access where supported. Keep newer data available for recovery.

## Review and recovery

Deploy the frontend and backend together. Configuration forms use dedicated `/api/stage/…` paths. Direct calls to the original feature write endpoints still apply changes immediately with a pre-change snapshot. Reboots and shutdowns still use separate confirmation flows.

1. Edit configuration in a form, then open **Review changes**. Staged commands live in the current tab and expire after eight hours. Refreshing or signing out clears them.
2. Check the masked before and after values. Remove unwanted commands and review related commands together, particularly when a form replaces a list. Validation checks command structure and transport restrictions. The diff estimates the effect using the running configuration. VyOS performs final schema validation.
3. Optionally describe the change without secrets. **Apply and save** checks the reviewed configuration and command list against a new read. A mismatch requires another review. An unreadable configuration or failed recovery snapshot blocks the write.
4. Check **Backups** for the operator, timestamp, note, snapshot ID and outcome. The audit log references the same snapshot ID. A saved result indicates a save acknowledgement. Applied means saving was unconfirmed. For an unknown or interrupted operation, inspect the router before attempting another write. Failed changes remain pending in the current tab.

**Live automatic rollback is disabled.** Applying a configuration or restoring a backup can interrupt access. Have a separate recovery path before making connectivity changes. The local file lock coordinates app workers sharing one data volume. It cannot exclude external edits after the final read.

### Timed confirmation in simulation

The production build list is empty. Leave `TIMED_COMMIT_BUILD` unset. Setting an unverified build blocks timed writes for the configured host. The ordinary **Apply and save** and **Restore and save** actions have no rollback timer.

The simulated workflow uses VyOS [commit-confirm](https://docs.vyos.io/en/rolling/automation/vyos-api.html#commit-confirm). VyOS owns the timer, so closing the browser does not cancel it. The [CLI guide](https://docs.vyos.io/en/rolling/cli.html#commit-confirm) explains why the GUI requires an explicit reload policy. VyOS can otherwise reboot on expiry.

1. **Apply temporarily** or **Restore temporarily** creates a recovery snapshot and requests a three-minute confirmation period. The GUI records the pending operation in SQLite before sending the request. Other configuration writes and saves are blocked until resolution.
2. **Confirm and save** requires the original operator, working SSH and HTTP API access, the expected build and reload policy, and an unchanged post-apply configuration. The GUI stops accepting confirmations 15 seconds before the deadline. It saves only after a positive confirmation and a final configuration check.
3. **Let it roll back** prevents confirmation and waits for the native timer. It does not immediately restore a file. The GUI reports verified rollback only after a new read matches the original snapshot. Staged edits stay available for review in the same tab after rollback.
4. Reopen the GUI after interruption to check status. If the result remains uncertain, check the device through independent console access. An ambiguous confirmation never triggers an automatic save or retry. A confirmed but unsaved change may still be running. Check the running and saved configurations separately before further action.

The authenticated status endpoint is `GET /api/vyos/confirmation`. Decision requests use `POST /api/vyos/confirmation/{snapshot}/confirm` or `POST /api/vyos/confirmation/{snapshot}/cancel`. The browser does not need to stay open for expiry, but status reconciliation requires a subsequent check.

### Configuration backups

The server reads hierarchical configuration over SSH. Configure SSH and REST for the same device. SSH is required even for REST writes. Restore also requires SFTP. The GUI takes a pre-change snapshot before each commit or restore. It retains 30 such versions per router and keeps manual backups separately without automatic expiry.

- **Create backup** captures the running configuration without modifying the router.
- **Compare** uses the running configuration or another snapshot as its starting point. **Review file** accepts UTF-8 configuration files up to 8 MiB. Only comparisons against the running configuration offer restore. Review and explicitly confirm replacement. A changed source or target requires a fresh comparison.
- **Download** exports a complete plaintext configuration, including sensitive fields. Use HTTPS and protect exported files. Masking in previews is based on known field names. Keep secrets out of descriptions and comments.
- Set `SCHEDULED_BACKUPS=true` and restart the API to capture the default router daily. The scheduler checks at startup and every five minutes, retaining 30 scheduled copies. It is disabled by default.
- Encrypted configuration text and notes reside in the application SQLite database. Preserve the original `SECRET_KEY` separately when backing up or migrating. Losing or changing it makes old snapshots unreadable. The application database backup procedure above includes these snapshots.

For batch API clients, submit `commands` to `POST /api/vyos/configure/review`, inspect the response, then send the identical commands and returned `revision` to `POST /api/vyos/configure`. Uploaded restores also require two requests. Send the file first to `POST /api/vyos/config/restore`, then send the same file with the returned `revision` field after confirmation.
