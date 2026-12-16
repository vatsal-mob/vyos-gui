# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are homelab operators running a single VyOS Community Edition router. They work from a browser on a LAN or home network to inspect router state, diagnose connectivity, and make configuration changes without memorising VyOS CLI syntax. They are comfortable with self-hosted services, but not necessarily with VyOS internals or command syntax.

## Product Purpose

VyOS GUI is a self-hosted web interface for managing a VyOS Community Edition router. It makes router health, device activity, and configuration workflows visible in one place while keeping potentially disruptive changes reviewable and recoverable. The application works as a management launchpad first and a daily health-check surface second.

## Positioning

A single-router, self-hosted control surface that pairs VyOS REST and SSH access with reviewable staged changes, masked diffs, encrypted pre-change snapshots, audit history, and explicit uncertainty when readings are stale or unavailable. It is not a multi-router NOC platform or a generic cloud dashboard.

## Operating Context

Operators deploy one backend and one frontend with Docker Compose or Portainer, usually with persistent SQLite storage and an optional HTTPS reverse proxy. They use the interface on desktop and mobile, in both light and dark settings. Monitoring is frequent and low-friction; configuration changes are occasional and high-stakes. Router access prefers the VyOS HTTP API and falls back to SSH, while snapshots and restores require SSH and SFTP. A Homepage custom API widget can read anonymous aggregate metrics without a GUI session.

## Capabilities and Constraints

- The interface covers dashboard monitoring, devices, interfaces, routing, firewall, NAT, DHCP, DNS, VPN, diagnostics, services, IDS, flow, logs, backups, audit, system, and optional AdGuard Home views.
- The dashboard leads with the management port bank, then the daily health check with live readings, 1h/6h/24h/7d/30d history, 30-day comparisons, chart zoom and CSV export, configurable operations widgets, alerts, and explicit stale, offline, loading, and error states.
- Configuration forms stage changes for masked review before applying. Writes verify the reviewed revision, take a pre-change snapshot, and block when recovery state is unavailable.
- Timed confirmation and automatic rollback are simulation-only until a VyOS build is verified. Live activation remains disabled and must not be implied.
- Authentication currently uses one configured GUI user; VyOS credentials are encrypted inside the session token and never stored on disk. Multi-user roles and MFA are planned, not available.
- One backend replica and one history collector are supported per router. SQLite is the application store. History, device history, flow sampling, scheduled backups, and WAN probes are opt-in.
- Anonymous Homepage metrics are aggregate-only. Live details, history, alerts, and inventory require authentication.
- The app must remain usable at 375, 768, and 1440 pixel widths in both light and dark themes.
- Visual system: **Cabling Schedule**, applied across the whole app. Management launchpad first, daily health check second. The continuous management-port grid, navy rail, cool-white surfaces, pair-colour data inks and shape-coded states define the interface; standard web controls, safety workflows and product behavior stay intact. AdGuard Home appears as an add-on only when configured.

## Brand Commitments

The product name is VyOS GUI. Its voice is plain, operational, and safety-conscious: state what is known, make uncertainty visible, and never overstate router reachability or saved state. The visual system is documented in `DESIGN.md`; no external brand assets or identity program are established beyond the name and VyOS compatibility.

## Evidence on Hand

Repository documentation in `README.md`, `CONTRIBUTING.md`, `docs/deployment.md`, `docs/homepage.md`, and `docs/production-roadmap.md` defines the current product and operational constraints. Existing UI implementation lives in `frontend/src/`. Tracked screenshots are `docs/screenshot.png` and `docs/vyos-dashboard.png`; they predate the Cabling Schedule redesign. Simulated router data lives in `frontend/tests/browser/operations.ts` and backend tests. There are no real production telemetry captures, customer testimonials, or marketing assets; do not fabricate them.

## Product Principles

1. **Management launchpad first.** Get an operator from sign-in to the right monitoring or configuration task quickly; health scanning supports that job rather than replacing it.
2. **Safety before speed.** Never hide uncertainty or bypass review, snapshots, revision checks, or confirmation boundaries to make an action feel faster.
3. **Honest state.** Stale, unreachable, unknown, disabled, simulated, and partial data must always read differently from healthy live data.
4. **Earned familiarity.** Controls should behave like standard web UI. A distinct visual identity must never make charts, tables, forms, or navigation harder to recognise.
5. **Self-hosted simplicity.** Core operation should stay predictable and local, with explicit opt-ins for storage-heavy collection and external integrations.

## Accessibility & Inclusion

No formal accessibility standard has been confirmed. Repository constraints require keyboard interactions, visible focus, reduced-motion safety, responsive layouts at 375, 768, and 1440 pixels, and no horizontal overflow in either theme.
