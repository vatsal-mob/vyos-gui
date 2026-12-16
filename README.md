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
| **Dashboard** | Live WAN and interface rates, system history, router response time, uptime |
| **Devices** | Search, sort and filter active leases and static reservations by MAC |
| **Homepage** | Anonymous resource, WAN, interface and DHCP totals |
| **Interfaces** | List all interfaces, view/edit IPs, enable/disable, link state |
| **Routing** | Static routes CRUD, full routing table (RIB) viewer |
| **Firewall** | Rules per chain (input/forward/output + named), firewall groups |
| **NAT** | Source & destination NAT rules, add/delete |
| **DHCP** | Pools, active leases with MAC/hostname/expiry |
| **DNS** | Forwarding nameservers, listen addresses, domain overrides |
| **VPN** | WireGuard interface config, peer management, live status |
| **Diagnostics** | Ping, traceroute (from router), ARP table |
| **System** | Hostname, NTP, login users, config viewer, reboot/poweroff |

## Quick Start

### Prerequisites

- Docker & Docker Compose v2
- VyOS rolling release router (tested on VyOS 1.4 / 2025.x)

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

## Architecture

```
Browser → React (port 3000) → FastAPI backend (port 8000) → VyOS HTTP API / SSH
```

- **Backend**: Python 3.12 + FastAPI. Tries the VyOS HTTP REST API first; falls back to Paramiko SSH if the API key is not set or unreachable.
- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS + shadcn/ui + Recharts.
- **Auth**: JWT session cookie; VyOS credentials are AES-encrypted inside the session token and never stored on disk.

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
| `SECRET_KEY` | 32-byte hex key for JWT signing + password hashing | — |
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
| `HISTORY_ENABLED` | Sample the configured router every minute, even with no browser open | false in code, true in example |
| `HISTORY_PATH` | SQLite file relative to backend working directory | `data/metrics.sqlite3` |
| `METRICS_ENABLED` | Allow anonymous Homepage metrics | `true` |
| `CORS_ORIGINS` | JSON array of allowed CORS origins | `["http://localhost:3000"]` |

## Monitoring and history

The dashboard reads authenticated `/api/metrics/live` every five seconds and
`/api/dhcp/devices` every 30 seconds while visible. Devices lists unique MACs
with their active leases and reservations. These records do not prove a
device is online. Use the DHCP page to manage reservations.

Run one backend worker for the history collector. The SQLite database keeps
seven days of aggregates for the configured router, without device identities.
Mount the data directory on persistent storage. Login overrides for a different
router get live data only. The authenticated `/api/metrics/history?hours=24`
endpoint accepts 1, 6, 24 or 168 hours. Timestamps are Unix seconds. Missing
samples represent gaps. Collection operates independently of the public endpoint.

## Homepage widget

**Anonymous access is enabled by default.** Anyone who can reach the GUI or
backend can read `GET /api/metrics/glances`. Restrict access to trusted networks
or set `METRICS_ENABLED=false` and recreate the backend to return HTTP 404.

The endpoint uses the backend's configured VyOS SSH connection, even before
GUI login. It reuses samples for up to 15 seconds per worker. DHCP totals refresh every 30 seconds. Collection failures return HTTP 503. Memory totals and usage are in bytes.
Load averages cover 1, 5 and 15 minutes.

`connected_devices` counts unique MAC addresses across active DHCPv4 leases
and static DHCP reservations in all pools. A reserved device counts even when
offline. A device with both a reservation and a lease counts once. The endpoint
returns only the count, or `null` if either DHCP command fails.

Add this [Custom API widget](https://gethomepage.dev/widgets/services/customapi/)
to Homepage's `services.yaml`. Replace `vyos-gui` with a hostname reachable
from Homepage for `url` and from your browser for `href`. No Glances server is required.

```yaml
- Network:
    - VyOS:
        icon: vyos.png
        href: http://vyos-gui:3000
        widget:
          type: customapi
          url: http://vyos-gui:3000/api/metrics/glances
          refreshInterval: 15000
          mappings:
            - field: cpu_percent
              label: CPU
              format: float
              suffix: "%"
            - field: memory_percent
              label: RAM
              format: float
              suffix: "%"
            - field: uptime
              label: Uptime
              format: text
            - field: connected_devices
              label: DHCP Devices
              format: number
            - field: load_1m
              label: Load
              format: float
```

For a second Homepage card use the same widget URL and these mappings.

```yaml
mappings:
  - { field: download_mbps, label: Download, format: float, suffix: " Mbps" }
  - { field: upload_mbps, label: Upload, format: float, suffix: " Mbps" }
  - { field: active_leases, label: Leases, format: number }
  - { field: static_reservations, label: Reserved, format: number }
```

Other fields include `interfaces_up`, `interfaces_down`, `reachable` and
`router_latency_ms` (SSH response time). Rates need two valid samples.
They return `null` when counters reset or the WAN interface is unavailable.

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
