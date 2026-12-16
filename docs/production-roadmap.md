# VyOS GUI improvement and production roadmap

## Resume after restart

Phase 1 reached main in `c5684a3` and hosted CI passed. Phase 2 is complete for the mock-only scope, including staged configuration review and encrypted backup management. Timed commits and automatic rollback are implemented and tested with a simulated VyOS router. Live activation is disabled. Portainer deploys the published `latest` pair by default; set `VYOS_GUI_VERSION` to a release tag or full commit SHA when pinning. The `v1.6.0` release tag is not yet published. See README.md for backup, release and rollback steps.

Phase 1 verification covered 47 backend tests, frontend lint, type checking, build, one Vitest test and 12 Chromium checks of Login and Audit at 375, 768 and 1440 pixels in both themes. Router failures and recovery were simulated. Both images built locally and passed the deployment smoke test. A SQLite snapshot restored into a clean directory matched the source snapshot byte for byte. No load test was performed.

Phase 3 is implemented and verified with simulated router data. WAN probes are opt-in. The 30-day comparisons accumulate as the collector records hourly summaries. See [Monitoring and history](../README.md#monitoring-and-history) for setup and interpretation.

Phase 3 verification covered 90 backend tests, frontend lint, type checking, a production build, four Vitest tests and 30 Chromium checks across both themes at 375, 768 and 1440 pixels. Both Compose configurations validated and the two locally built images passed the deployment smoke test. Live sensor support, WAN probes and timed rollback remain unverified.

Phase 4 device inventory and reservation review are implemented with simulated router verification. Device history and flow sampling are opt-in. The collector can observe overlapping flow snapshots, so reliable daily byte totals remain open. See [Device inventory](../README.md#device-inventory) for setup and retention.

Phase 4 verification covered 95 backend tests, frontend lint and type checking, a production build, six Vitest tests and 36 Chromium checks at 375, 768 and 1440 pixels in both themes. Both Compose configurations validated. The container smoke test and offline registry check passed. No live router changes were made.

Phase 6 was implemented ahead of Phase 5, including the app-wide Cabling Schedule redesign. Administration is the next feature phase. Live telemetry and rollback validation remain separate.

Preserve unrelated work and start new feature branches from current main. Use mocks for router interactions. Obtain explicit approval before changing router configuration.

## Priority order by impact

1. Configuration review and automatic rollback
2. Persistent audit logs
3. Automated configuration backups and restoration
4. Automated testing and versioned Docker releases
5. Meaningful health checks and graceful offline handling
6. User roles and multi-factor authentication
7. WAN health monitoring and notifications
8. Device profiles and per-device bandwidth
9. Dashboard customization and historical reporting
10. Multi-router management

## Suggested delivery sequence

Start with release and recovery infrastructure to support higher-impact configuration work. Estimates assume one developer and depend on VyOS compatibility and testing.

| Phase | Scope | Rough effort |
| --- | --- | --- |
| 1 | Persistent audit logs, health checks, CI and release versioning | 3–5 days |
| 2 | Configuration diff, snapshots, recovery and commit feedback | 5–8 days |
| 3 | Dashboard, WAN health and alerts | 4–6 days |
| 4 | Device profiles, aliases, history and bandwidth | 5–8 days |
| 5 | Users, roles, MFA and identity integration | 5–10 days |
| 6 | Performance, broader automation and deployment documentation | 4–7 days |
| 7 | Multi-router management and advanced integrations | Future |

## Phase 1 — Production foundations

- [x] Replace the 500-event in-memory buffer in backend/core/audit.py with persistent records, retention and export. Verify records survive a restart.
- [x] Keep process liveness separate from application readiness and router connectivity. The current /healthz in backend/main.py returns a static OK. Test router downtime and recovery.
- [x] Ensure only one history collector runs per deployment. FastAPI lifespan currently starts the recorder per enabled application process. Keep one-minute sampling.
- [x] Back up persistent application data and test restoration into a clean installation.
- [x] Configure the missing local ESLint dependency and configuration. Add Vitest, React Testing Library and Playwright.
- [x] Gate .github/workflows/docker-publish.yml on backend pytest, API integration tests, frontend type checking and build, lint, unit tests, browser tests and Docker builds.
- [x] Configure matching frontend and backend release tags, retain commit tags, pin Portainer releases, run local deployment smoke tests and document rollback.
- [ ] Publish both v1.6.0 images after release approval.

## Phase 2 — Configuration safety

Local verification covered 83 backend tests, lint, type checking, two frontend unit tests, a production build, 24 Chromium tests and a Docker smoke test. Configuration changes and recovery were simulated at 375, 768 and 1440 pixels in both themes. Scheduled backups are opt-in. Live restore and rollback validation require separate approval.

- [x] Show a masked before-and-after diff, individual removal, validation and optional change descriptions. Detect external edits before applying.
- [x] Capture a protected snapshot before applying changes or restoring.
- [x] Simulate native timed changes and restores, verify connectivity, then confirm and save. Verify cancellation, restart recovery, expiry without a browser, and configuration drift.
- [x] Keep the live build list empty. Require explicit reload behavior and a matching build before enabling the timer.
- [x] Preserve pending edits on failure, explain errors and distinguish applied changes from saved changes.
- [x] Record operator, timestamp and version history. Schedule protected backups and test restoration.
- [x] Test cancellation, rejected changes, lost connectivity, timeout and recovery with mocks.

**Deferred live validation** requires separate approval for an isolated router with console access. Verify the exact VyOS build, acknowledgement messages, rollback after lost connectivity, the saved configuration after confirmation, and restore behavior before considering activation.

## Phase 3 — Dashboard and operations

- [x] Show hostname, version, uptime, connection state, pending changes, health reasons and last successful update. Preserve both themes and stale-data indicators.
- [x] Lead with WAN download/upload, device and connection counts. Follow with traffic charts, internet and system health, top consumers, interface status, recent events and active alerts.
- [x] Track WAN availability, latency, jitter and loss. Add interface utilization, errors and drops, per-core CPU, disk and temperature where available.
- [x] Add 1h, 6h, 24h and 7d views plus 30-day comparisons using aggregates. Support synchronized ranges, zoom, export and later widget reordering, resizing and hiding.
- [x] Add configurable thresholds, notification history and unread counts. Include interface changes, configuration events and VPN peer status.

## Phase 4 — Devices

- [x] Persist aliases, icons, groups, first and last observation, connection history and offline MAC vendor lookup.
- [x] Separate observed connectivity from DHCP lease status. Deduplicate leases and reservations by MAC.
- [x] Show addresses, DHCP, VLAN, observation history and outbound flow snapshots by UTC day in the detail drawer.
- [ ] Verify complete, non-overlapping traffic accounting in both directions before displaying daily per-device usage totals.
- [x] Add new-device alerts, saved filters, CSV export and a reviewed DHCP reservation workflow.

## Phase 5 — Administration

- [ ] Plan HTTPS, managed certificates, production credential configuration, protected credentials and backups, individual accounts, MFA, session expiration and optional OIDC.
- [ ] Enforce permissions in the API and reflect them in the UI. Test login, logout, expiration and each role.

| Capability | Viewer | Operator | Administrator |
| --- | --- | --- | --- |
| Dashboard and devices | Yes | Yes | Yes |
| Approved diagnostics and DHCP management | No | Yes | Yes |
| Apply configuration | No | Limited | Yes |
| Manage users and restore backups | No | No | Yes |

## Phase 6 — Reliability, UX and deployment

Verification covered 99 backend tests, frontend lint and type checking, six frontend unit tests, 42 Chromium checks, all three Compose configurations, and a Docker smoke test. The simulated preview exercised 20 pages and 5,000 connection rows. After the Cabling Schedule redesign, the production build measured 149.0 / 165 KiB gzip initial JavaScript and the Chromium checks passed at 375, 768 and 1440 pixels in both themes. Live router and production load validation remain open.

- [x] Add compatible API error responses, request IDs, JSON request logs, bounded transport work, SSH and REST connection reuse, log rotation and versioned SQLite migrations.
- [x] Share polling samples, back off on failures, retain last-known-good results and expose freshness. Dashboard and its top bar share the live query. Groups of 24 simultaneous simulated readers used three SSH calls per cold sample for both the configured router and a login override. Polling remains in use. Evaluate server-sent events if measured production load warrants a transport change.
- [x] Add sidebar favorites, collapsible groups, recent pages and keyboard command actions. Persist connection sorting, window large connection tables, and check gzip JavaScript budgets in the production build.
- [x] Add page loading skeletons, page error boundaries, retry states, responsive tables, form help and unsaved-form warnings for Routing and System. Test keyboard interactions and visible focus at 375, 768 and 1440 pixels in both themes.
- [x] Replace the app-wide visual system with the Cabling Schedule management launchpad, documented in [DESIGN.md](../DESIGN.md) and [PRODUCT.md](../PRODUCT.md).
- [x] Verify legacy SQLite migration and restoration, retention, DHCP deduplication, and tabular and key-value conntrack formats using test data. Verify deployment with local containers and a simulated router.
- [x] Document [Compose, Portainer, HTTPS and single-router deployment](deployment.md), persistent storage, log rotation, and recovery.

### Proposed retention

Keep SQLite for single-router installs. Consider PostgreSQL if concurrency or multi-router requirements justify it.

| Data | Retention |
| --- | --- |
| Raw samples | 7 days |
| Hourly aggregates | 90 days |
| Daily aggregates | 1 year |
| Audit events | 180–365 days |
| Configuration snapshots | Last 30 versions plus scheduled backups |
| Device history | Opt-in, seven days of changes and flow snapshots. Profiles and first and last observations persist. |

## Phase 7 — Extensions

- [ ] Multi-router management, topology, monthly consumption, VLAN traffic, VPN history and DNS performance.
- [ ] Prometheus, Grafana, Telegram, Discord, email reports, webhooks and Home Assistant.
- [ ] Extend Homepage while keeping anonymous /api/metrics/glances aggregate-only. Require authentication for live details, history and inventory. Synchronize README.md, docs/homepage.md and docs/homepage-services.yaml when metrics change.
