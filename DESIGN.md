---
name: VyOS GUI
description: Cabling-schedule operations console for a single VyOS router
colors:
  pair-blue: "hsl(211 64% 40%)"
  pair-orange: "hsl(20 71% 46%)"
  state-live: "hsl(154 46% 34%)"
  state-degraded: "hsl(38 76% 40%)"
  state-down: "hsl(4 59% 48%)"
  state-off: "hsl(191 10% 60%)"
  cabling-ground: "hsl(150 15% 95%)"
  label-white: "hsl(0 0% 100%)"
  ink: "hsl(206 37% 12%)"
  muted-ink: "hsl(196 11% 41%)"
  muted-surface: "hsl(160 14% 91%)"
  panel-border: "hsl(162 14% 85%)"
  input-border: "hsl(162 14% 80%)"
  navy-rail: "hsl(203 47% 15%)"
  navy-active: "hsl(201 41% 22%)"
  rail-ink: "hsl(187 17% 87%)"
  rail-muted: "hsl(192 18% 63%)"
  orange-tint: "hsl(27 60% 92%)"
  orange-ink: "hsl(19 68% 34%)"
typography:
  display:
    fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, sans-serif"
    fontSize: "1.85rem"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  label:
    fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0em"
  data:
    fontFamily: "IBM Plex Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1.375
    letterSpacing: "0em"
  measurement:
    fontFamily: "IBM Plex Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "1.4rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0em"
rounded:
  mark: "1px"
  sm: "2px"
  control: "4px"
  md: "6px"
  panel: "8px"
  pill: "999px"
spacing:
  hairline: "2px"
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  page: "24px"
components:
  button-primary:
    backgroundColor: "{colors.pair-blue}"
    textColor: "{colors.label-white}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
    height: "32px"
  button-outline:
    backgroundColor: "{colors.label-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
    height: "32px"
  button-outline-hover:
    backgroundColor: "{colors.muted-surface}"
    textColor: "{colors.ink}"
  panel:
    backgroundColor: "{colors.label-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
  input:
    backgroundColor: "{colors.label-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "6px 10px"
    height: "32px"
  chip:
    backgroundColor: "{colors.label-white}"
    textColor: "{colors.muted-ink}"
    rounded: "{rounded.control}"
    padding: "2px 6px"
  chip-pending:
    backgroundColor: "{colors.orange-tint}"
    textColor: "{colors.orange-ink}"
    rounded: "{rounded.control}"
    padding: "2px 6px"
  nav-active:
    backgroundColor: "{colors.navy-active}"
    textColor: "{colors.label-white}"
    rounded: "{rounded.control}"
    padding: "6px 8px"
---

# Design System: VyOS GUI

## Overview

**Creative North Star: "The Patch-Schedule Launchpad"**

A network closet's patch schedule turned into a working management launchpad. The dashboard stops treating the router as a pile of equal KPI cards and instead lays every management area out as an attached port bank: a single sweep shows what the router is, what is up, what is down, and where to go next. The daily health check sits beneath that launchpad rather than replacing it.

The world is built from material that already belongs in a rack: cool-white label stock, a deep navy rail, pair-colour blue and orange data inks, 1px panel seams, and enamel-like shape-coded state marks. Archivo carries the operational voice; IBM Plex Mono carries measurements, addresses, timestamps, and counts. Controls stay familiar and quiet, and depth comes from seams and tonal steps rather than shadows, glass, or decorative gradients.

At every size the system prefers attached, legible information over ornament: port banks stack into two columns on narrow screens, tables scroll inside their panels instead of pushing the page sideways, and dark mode remaps the same semantic roles onto a deep slate ground. Redesigns of other pages inherit this world rather than introducing a parallel one.

**Key Characteristics:**
- Management areas as attached port banks with 1px seams and live context, not floating cards
- Cool-white ground with a deep navy navigation rail and pair-colour data inks
- Shape-coded states: solid square live, diamond degraded, slashed square down, hollow square off
- Archivo for interface copy; IBM Plex Mono for measurements, identifiers, and timestamps
- Flat elevation from borders and tonal steps; no shadows, gradients, or glass

## Colors

Cool-white labels and a deep navy rail carry operational ink, while pair-colour blue and orange organise data and four semantic state colours mark condition.

### Primary

- **Pair Blue** (`pair-blue`): Primary actions, links, active selections, focus rings, and the download trace. It is the one action colour in the interface.

### Secondary

- **Pair Orange** (`pair-orange`): Upload traces, the active rail port square, and the pending family. It is always paired with the deeper orange ink and pale orange tint below rather than used as a second primary button colour.
- **Deep Orange Ink** (`orange-ink`) and **Pale Orange Tint** (`orange-tint`): Pending chips, unread markers, and staged-change callouts that need emphasis without the urgency of a fault.

### Tertiary

- **Live Green** (`state-live`): Healthy links, live probes, active services, and positive state marks.
- **Degraded Amber** (`state-degraded`): Degraded interfaces, thresholds under pressure, warning marks, and pending/degraded chips.
- **Down Red** (`state-down`): Down links, failed probes, blocked actions, destructive controls, and active faults.
- **Off Gray** (`state-off`): Hollow state marks for disabled, unknown, off, and no-reading conditions; off text uses a darker neutral ink for contrast.

### Neutral

- **Cabling Ground** (`cabling-ground`): The application canvas behind panels and the scroll area.
- **Label White** (`label-white`): Panels, controls, port cells, topbar, and the reading surface of tables.
- **Operational Ink** (`ink`): Primary text, headings, table values, and icon strokes.
- **Muted Ink** (`muted-ink`): Secondary copy, table headers, metadata, and placeholder text.
- **Muted Surface** (`muted-surface`): Hover fills, section bands, form wells, and neutral zebra strips.
- **Panel Border** (`panel-border`): The 1px seam around panels, between header and body, and between attached cells.
- **Input Border** (`input-border`): Field outlines and control boundaries that need slightly more edge than a panel seam.
- **Navy Rail** (`navy-rail`): The fixed navigation ground on desktop and the login brand panel.
- **Navy Active** (`navy-active`): The selected navigation row, with white text and a solid orange port square.
- **Rail Ink** (`rail-ink`): Navigation labels, group names, and the brand title's supporting copy.
- **Rail Muted** (`rail-muted`): Inactive group metadata, rail counts, subtitles, and secondary rail labels.

### Named Rules

**The Pair-Colour Rule.** Blue carries primary action and download; orange carries upload and pending. Never use either for healthy or down state status.

**The Shape-Before-Shade Rule.** Every state mark pairs colour with form—solid square live, diamond degraded, slashed square down, hollow square off—so state survives grayscale and colour-vision differences.

## Typography

**Display / Body Fonts:** Archivo (variable weight 100–900, self-hosted WOFF2 in latin and latin-ext), with `ui-sans-serif` and `system-ui` fallbacks. **Label-Mono Font:** IBM Plex Mono (400, 500, 600, self-hosted WOFF2), with `ui-monospace` fallbacks. The pairing reads like a label printer's plain sans beside instrument readouts: Archivo stays compact and unornamented, while Plex Mono gives measurements fixed width and tabular numerals.

### Hierarchy

- **Display — page title** (`display`, 1.85rem, 700, 1.08 line-height, -0.025em tracking): Page headings such as "Manage edge-lab" and "Suricata IDS". Mobile steps down to 1.65rem; long hostnames wrap instead of truncating.
- **Title — panel heading** (`title`, 0.8125rem, 600, 1.25 line-height, -0.015em tracking): Panel and sub-section headings, paired with mono metadata at the far edge of the header.
- **Body — interface copy** (`body`, 0.8125rem, 400, 1.45 line-height): Descriptions, empty states, table data, and form copy. Readable line lengths stay under 75 characters inside panels.
- **Label — controls and table headings** (`label`, 0.75rem, 600, 1 line-height): Buttons, field labels, section labels, and navigation labels. Sentence case only, with no added tracking.
- **Data — metadata and table readings** (`data`, 0.6875rem, 500, 1.375 line-height): Timestamps, addresses, counts, chips, panel metadata, and numeric table columns, always tabular.
- **Measurement — headline counts** (`measurement`, 1.4rem, 600, 1 line-height): Top-line stat values such as IDS totals and daily health readings; compact readings inside a narrow port cell step down to 10.5–11px sans.

### Named Rules

**The Instrument-Not-Costume Rule.** IBM Plex Mono is reserved for measurements, identifiers, timestamps, counts, and code; prose, labels, and headings stay in Archivo.

**The Plain-Label Rule.** Labels remain sentence case with zero added tracking; hierarchy comes from weight and size, never uppercase eyebrows.

## Layout

The shell is a full-height, non-scrolling frame (`h-dvh`) with a 232px navy rail at 1024px and wider, a 56px white topbar, and an internally scrolling `<main>` that keeps document-level horizontal overflow at zero. Below 1024px the rail moves into an off-canvas navigation drawer opened from the topbar; at 375px the page header actions wrap below the title, and the port banks stack into two equal columns.

The breakpoints follow Tailwind's defaults: 640px (`sm`), 768px (`md`), 1024px (`lg`), and 1280px (`xl`). The dashboard order is fixed: page header and actions, the two-bank management port panel, a 1.55fr / 1fr split between link status and the review/alerts rail at `xl`, then the daily health check with a four-cell reading grid at `lg` (two columns on mobile) and a two-up chart grid at `xl`. Wide screens stay fluid rather than capped, while 375, 768, and 1440 are treated as first-class review widths.

Spacing runs on a 4 / 8 / 12 / 16 / 20 / 24px rhythm: 16px between panels, 12px inside compact cells, 16px inside desktop panel bodies, 20–24px page padding, and at least 40px touch height for navigation and buttons under 768px. Panel headers hold a 42px minimum height, tables use 12px horizontal and 10px vertical cell padding, and management-port cells hold a 74px minimum height so the bank keeps its schedule-like proportion without crowding.

## Elevation & Depth

This system is deliberately flat. There are no `box-shadow` declarations in the app: panels sit on the cabling ground with a 1px border, drawers and dialogs use the same border against a flat alpha scrim, and hierarchy comes from tonal steps (`cabling-ground` → `label-white` → `muted-surface` → `navy-rail`). The command palette and notification tray are clipped panels, never floating glass. Focus is a 2px outline ring rather than a glow, and `prefers-reduced-motion` collapses transitions and animations to 0.01ms.

### Shadow Vocabulary

None. Panels, drawers, dialogs, menus, and tooltips use 1px borders and tonal contrast rather than `box-shadow`; modal and mobile-navigation scrims are flat overlays with no blur.

### Named Rules

**The Seam-Not-Shadow Rule.** Elevation is declared with a 1px border and tonal step, never a soft shadow or glass blur; the continuous seam between attached cells stays 1px.

## Shapes

Corner radii stay tight and functional: 1px for state marks and micro-indicators, 2px for tiny bars and dialog accents, 3px for time-range buttons and the switch track, 4px for buttons, inputs, selects, chips, navigation rows, and segmented controls, 6px for nested menu rows and form wells, 8px for panels, drawers, dialogs, and the command palette, and 999px only for avatars, unread count badges, and scrollbars. Primary controls are never pill-shaped.

All surface boundaries are 1px lines. Attached cells share a single seam by placing a `gap-px` grid over the border colour, so a management bank reads as one labelled panel rather than a collection of cards. The state vocabulary is geometric too: solid 8px square live, 8px diamond degraded, 8px slashed square down, hollow 8px square off. Chart lines are thin and straight (1.8–2px) with flat translucent fills (0.09–0.12 opacity), no gradients and no rounded bar caps beyond 1px. Icons come from Lucide at 13–15px with consistent stroke weight; glyphs and emoji are never used as icons.

## Components

### Buttons

Character line: standard web controls with a slight label-printer crispness. Buttons are 32px high by default (`h-8`), 28px small (`h-7`), and 36px large (`h-9`), with a 4px radius, 1.5px icon gap, and 12px Archivo semibold text. Primary buttons fill with pair blue and white text, hover with `bg-primary/90`, and disable at 50% opacity. Outline buttons use a white ground and input-border, hovering to muted-surface with a stronger border; ghost buttons stay transparent until a muted-surface hover; destructive buttons use down red. Focus-visible is a 2px ring at 45% pair blue with 2px offset; active states darken the fill slightly. Mobile ensures a 40px minimum touch height for buttons and navigation links.

### Inputs and Selects

Character line: quiet fields that sit flush inside forms and review panels. Inputs are 32px high, 4px radius, white with an input-border, 10px horizontal padding, and 12px text; placeholders use muted ink. Selects share the 4px radius and 32px minimum height, and textareas use the same border and 8px/10px padding. Hover strengthens the border to 65% muted ink; focus-visible switches the border to pair blue and adds a 2px ring at 35% pair blue; disabled controls use 50% opacity and a not-allowed cursor. Error copy is rendered adjacent in down red rather than by recolouring the whole form.

### Chips and State Badges

Character line: small enamel label tokens for counts, severity, and state. Chips are inline-flex, 4px radius, 1px border, 2px/6px padding, and 11px IBM Plex Mono medium text. The default chip is white with a panel-border and muted ink; pending chips use orange tint, 70% orange line, and deep orange ink; fault chips use a red tint and down red; ok chips use a green tint and live green. State badges pair an 8px shape mark with a 12px medium label—solid square live, diamond degraded, slashed square down, hollow square off—so the meaning never depends on hue alone.

### Panels

Character line: attached instrument panels, never floating cards. Panels are white with an 8px radius, a 1px panel-border, and clipped corners (`overflow-hidden`). A panel header is at least 42px high, flex-aligned with 12px/16px padding, a 13px semibold title on the left, and mono metadata on the right; the body uses 12px padding on mobile and 16px at `sm` and up. Related readings and filters are laid out as `gap-px` grids over the border colour so they read as attached cells. Panels never nest another rounded panel and never add a shadow.

### Navigation

Character line: a labelled patch panel for the whole application. The desktop rail is 232px wide on navy ground with a 62px brand header, group headings at 11px rail-muted with a mono count and chevron, and links at 11.5px with a 14px Lucide icon and a leading 6px rail-port square. The active link uses the navy-active fill, white text, and an orange-filled port square; hover uses a lighter navy row and white text. The topbar is 56px white with a breadcrumb ("Router console / Page"), a command-palette search, a shape-marked Connected/Unreachable pill, favorite star, notifications bell with count, theme toggle, and avatar. Below 1024px, navigation becomes a 232px off-canvas drawer with a flat scrim and a 32px close target.

### Management Port Bank

Character line: the signature surface—a patch schedule you can operate. Two banks live in one panel: "Overview and network" with eight ports (Devices, Connections, Interfaces, Routing, NAT, DHCP, DNS, VPN) and "Security, visibility and system" with nine ports (Firewall, IDS Alerts, Flow, Logs, Diagnostics, Audit Log, Services, Backups, System). Group headers use a small blue or orange key square, a 12px semibold label, and mono port count. Port cells sit on a 1px seam grid, hold a 74px minimum height, and pair an 8px state mark with a 12px semibold area name, a chevron, and a 10.5–11px reading or context line. Hover fills the cell with muted surface and nudges the chevron 2px; active shortens the travel; focus-visible keeps a full inset outline. Every port is a real link with its live reading, so the bank works as navigation, status, and inventory at once.

### Daily Health Check and Charts

Character line: a shared-range instrument strip below the launchpad. A panel header holds the title, a mono "Read Ns ago" timestamp, and one segmented 1h / 6h / 24h / 7d / 30d control with 3px-radius buttons and a white active state. Four health readings—WAN throughput, DHCP devices, CPU/memory, Connections—share a seam grid, each pairing a mono measurement with a shape-coded status line. The footer carries the window note and outline Zoom in and CSV actions. Charts use straight 1.8–2px lines, flat 0.09–0.12 fills, mono axes, and no entrance animation; WAN pairs download blue with upload orange, while system utilization pairs CPU green with memory amber. Day ranges then show a 30-day averages seam grid and the configurable operations panels (Internet health, System health, Top consumers, Alerts, Interfaces, Recent events, Firewall).

### Dialogs and Drawers

Character line: safety boundaries without spectacle. Dialogs are white, 8px radius, 1px panel-border, and 20–24px padding over a flat 68% overlay with no blur. Titles are 16px semibold and descriptions 13px muted ink; footers stack in reverse on mobile and right-align at `sm`. The device drawer is a full-height right-hand sheet with a 1px left seam, its own internal scroll, and no shadow. Destructive actions use down red and require explicit confirmation copy naming the affected object or snapshot.

## Do's and Don'ts

### Do:

- **Do** use Archivo for all interface copy and reserve IBM Plex Mono for measurements, identifiers, timestamps, and counts.
- **Do** pair every status colour with its shape—solid square live, diamond degraded, slashed square down, hollow square off.
- **Do** separate sections with 1px `panel-border` seams and tonal steps, keeping controls at 4px radius and panels at 8px.
- **Do** keep the management port banks first on the dashboard and the daily health check below; preserve 375/768/1440 layouts and light/dark parity.
- **Do** keep router safety language, review states, snapshots, and rollback boundaries explicit and conventional.
- **Do** use leading 6px rail ports and full-row tints for navigation state, with 32px controls and 40px touch minimums on mobile.

### Don't:

- **Don't** use gradients, glass or blur, soft shadows, or hard offset shadows; depth comes from 1px borders and tonal layering only.
- **Don't** add one-sided accent stripes to cards, rounded panels, or table rows; use a full tint or a leading state mark.
- **Don't** turn the app into a SaaS KPI-card grid or an extra-minimal status page; data belongs in attached port banks, tables, and seams.
- **Don't** set labels in tracked uppercase, add eyebrow kickers above headings, or use glyphs or emoji as icons or state marks.
- **Don't** use pair blue or pair orange for live/down status, and don't use semantic state colours as decoration.
- **Don't** add entrance animations, glowing halos, or decorative chart gradients; transitions answer user actions only and respect `prefers-reduced-motion`.
