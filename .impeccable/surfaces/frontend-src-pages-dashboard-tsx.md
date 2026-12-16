---
version: 1
slug: "frontend-src-pages-dashboard-tsx"
primary_target: "frontend/src/pages/Dashboard.tsx"
related_targets: []
---

# VyOS GUI redesign surface brief

- **Scope:** Whole app, beginning with the Dashboard and shell. Management launchpad first, daily health check second.
- **Mode:** Operate.
- **Audience:** Homelab operators running one VyOS Community Edition router from desktop or mobile, in light or dark settings.
- **Job:** Reach any management area in one sweep, read its current condition, see link, staged-change and alert state without changing pages, then inspect health and history.
- **Proof:** Live metrics, history samples, comparison counts, notifications, pending tokens and real error/stale states already exposed by the product. No invented readings or capabilities.
- **Constraints:** Preserve routes, safety and review workflows, tested accessible labels, standard web controls, 375/768/1440 layouts, light/dark themes and no horizontal overflow in `main`. Keep AdGuard optional.
- **Direction:** Cabling schedule — structured cabling schedules and patch-panel label systems used as an operational UI language, not a hardware costume.
- **Open decisions:** None. AdGuard Home is shown only when configured.

## Direction contract

**THESIS:** A network closet's patch schedule turned into a management launchpad. It refuses both the SaaS KPI-card grid and the extra-minimal status page; the attached port bank is the router's map of work.

**OWN-WORLD:** Cool-white labels (`#F0F4F2` ground, `#FFFFFF` surface) over a deep navy rail (`#142A38`), ink `#14212B`, pair-colour blue `#2463A6` and orange `#C85A22`, with green `#2E7D5B`, amber `#B27918`, red `#C13B32` and off `#8FA0A4`. Archivo carries UI type; IBM Plex Mono carries measurements and data. Continuous 1px seams, attached cells, small radii and shape-coded state marks: solid square live, diamond degraded, slashed square down, hollow square off. Controls remain standard web controls.

**STORY:** The operator opens the router, reads every management area and its condition in one sweep, sees link state, staged changes and alerts together, opens the right area, then moves into a shared-range health check when they need history.

**FIRST VIEWPORT:** At 1440, the navy rail and white top bar frame `Manage <hostname>`, with `Run diagnostics` and `Review N staged changes` actions, then two attached patch banks: 8 overview/network ports and 9 security/visibility/system ports. Each port carries a state shape, area name and real reading or context. Below, link status sits beside staged changes and alerts.

**FORM:** Cabling schedule, selected pick card (option 2 in round 2); seed:4f055ab85b80c54f.

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
