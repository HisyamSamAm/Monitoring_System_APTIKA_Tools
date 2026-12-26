# CodeXr UI Dual-Mode Redesign — Design Specification

> **Date:** 2026-12-26  
> **Status:** Approved Visual Direction (via FigCraft preview `ui-concept-dual-mode-preview.md`)  
> **Visual Source of Truth:** [aptika-noc-ui-concept.figcraft](file:///d:/Monitoring_System_APTIKA_Tools/figcraft/aptika-noc-ui-concept.figcraft) (4 pages, WCAG audit `100/100`) & [audit-ui-reference.md](file:///d:/Monitoring_System_APTIKA_Tools/figcraft/reference/audit-ui-reference.md)

---

## 1. Objective & Scope

Redesign the frontend UI of **Monitoring System APTIKA (Diskominfo Provinsi Jawa Barat)** from a flat generic admin template into a high-craft **Dual-Mode (Light & Dark) Soft Tactile Observability** interface inspired by CodeXr UI (`advanced-dashboard`, `dashboard-v14`, `dashboard-v21`) — **explicitly excluding any 3D map** — while preserving 100% of existing backend API contracts, RBAC permissions, WIB (`Asia/Jakarta`) date formatting, clean architecture boundaries (`shared/` never imports `features/`), and Indonesian status terminology (zero user-visible `"Insiden"`, zero `"Total Downtime"`).

---

## 2. Design System Specification

### 2.1 Dual-Mode Color Tokens (`:root` & `.dark`)
All surfaces use soft neutral elevation without harsh wireframe borders. Semantic colors are reserved strictly for status dots, anomaly metrics, chart encodings, and at most **1 compact status pill per table row**.

| CSS Variable | Tailwind Token | Light Mode (`:root` — Soft Stone) | Dark Mode (`.dark` — Obsidian NOC) |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `bg-canvas` | `#F3F4F6` | `#0A0B0E` |
| `--bg-surface` | `bg-surface` | `#FFFFFF` | `#13151B` |
| `--bg-surface-muted` | `bg-surface-muted` | `#F8F9FA` | `#1A1D26` |
| `--bg-surface-subtle` | `bg-surface-subtle` | `#F3F4F6` | `#0E1015` |
| `--border-subtle` | `border-subtle` | `#E5E7EB` | `#232632` |
| `--border-hairline` | `border-hairline` | `#F1F5F9` | `#1F222C` |
| `--text-primary` | `text-ink` | `#111318` | `#FAFAFA` |
| `--text-secondary` | `text-ink-secondary` | `#374151` | `#A1A1AA` |
| `--text-muted` | `text-ink-muted` | `#525866` | `#8C92A4` |
| `--brand-primary` | `bg-brand` / `text-brand` | `#2563EB` | `#2563EB` (text `#60A5FA`) |
| `--status-online` | `status-online` | `#16A34A` (text `#15803D`, pill `#ECFDF5`) | `#22C55E` (text `#4ADE80`, pill `#0F261F`) |
| `--status-warning` | `status-warning` | `#D97706` (text `#92400E`, pill `#FFFBEB`) | `#F59E0B` (text `#FCD34D`, pill `#291E0E`) |
| `--status-offline` | `status-offline` | `#DC2626` (text `#B91C1C`, pill `#FEF2F2`) | `#EF4444` (text `#FCA5A5`, pill `#2A1418`) |
| `--focal-bg` | `bg-focal` | `#0E1117` (radial glow `#2563EB`) | `#101526` (radial glow `#2563EB`, border `#2563EB55`) |

### 2.2 Geometry & Elevation
- **Primary Cards:** `rounded-[24px]` (`rounded-card`), soft diffuse elevation `0 4px 18px rgba(15, 23, 42, 0.05)` in Light Mode, `0 4px 18px rgba(0, 0, 0, 0.28)` + `1px` rim-light `#232632` in Dark Mode.
- **Inner Wells / Sheets:** `rounded-[16px]`–`rounded-[18px]`.
- **Navigation, Filters, Toggles, Badges, Buttons:** Full capsule `rounded-full` (`9999px`).
- **Focal Spotlight Limit:** Maximum **1** Obsidian Cobalt-Glow spotlight card per screen (`Kesehatan Global` on `/`).

### 2.3 Typography Discipline (`next/font/google`)
- **UI Sans (`--font-sans`):** `Inter` (weights `400`, `500`, `600`, `700`) — used for 100% of navigation, headings, labels, service names, OPD names, domains, buttons, and body copy. Display KPI numbers use `Inter Bold` (`32–34px`, tracking `-0.03em`, `tabular-nums`).
- **Telemetry Mono (`--font-mono`):** `JetBrains Mono` (weights `400`, `500`, `600`, `700`) — strictly restricted to latency (`342 ms`, `10.420 ms`), timestamps (`23:08:14 WIB`), HTTP/status codes (`HTTP 500`, `CF 521`), keyboard hints (`⌘K`, `Esc`), and ratios (`278/329`).

---

## 3. Screen & Component Architecture

### 3.1 Floating Navigation Shell (`shared/components/layout/`)
- **Floating Pill Top Bar (`MonitoringHeader.tsx`):**
  - Left: `APTIKA` brand capsule + `● LIVE HH:mm:ss WIB` ticker pill (`formatWibClock`).
  - Center: Floating pill container with 5 primary routes (`Overview /`, `Layanan /applications`, `Non-Aktif /status`, `Perangkat Daerah /opd`, `Laporan SLA /reports/uptime`) with Framer Motion `layoutId` active pill transition.
  - Right: `Cari layanan... ⌘K` button (opens `CommandSearchDialog`), `Auto-cek` Radix Switch (toggles 15s live polling in `useMonitoringData`), Notification circular bell dropdown (hiding mark-read actions for `isExecutive`), and Profile capsule dropdown.
- **Floating 3-Capsule Left Icon Rail (`MonitoringSidebar.tsx`):**
  - Preserves ALL **14 clean Next.js routes** (`Link` + `usePathname`) and `isSuperAdmin` RBAC visibility.
  - Desktop (`lg+`): 3 vertically floating capsules (`52px` wide):
    1. **Theme Capsule:** Sun / Moon toggle wired to `next-themes` (`useTheme()`).
    2. **Primary Nav Capsule:** 6 core icon buttons (Overview, Layanan, Non-Aktif with live `inactiveServiceCount` badge, OPD, Laporan SLA, and More/Admin menu popover listing SSL, Response Time, Disruption/Export Reports, Notifications, plus SuperAdmin routes Users, Integrations, Audit Trail, Settings).
    3. **Utility Capsule:** Focus Mode toggle (`default | compact | focus`, fading/collapsing the rail) + Settings/Help shortcut.
  - Mobile (`< lg`): Clean slide-over drawer displaying all grouped routes.
- **Global Command Palette (`CommandSearchDialog.tsx`):**
  - Powered by `cmdk` + `@radix-ui/react-dialog`, triggered by `Ctrl+K` / `⌘K` or search pill. Searches all `applications` and `departments` from `useMonitoringData()` plus quick routes (filtering admin routes via `isSuperAdmin`). Zero imports from `features/`.

### 3.2 NOC Overview (`/`, `features/dashboard/DashboardOverview.tsx`)
- **Editorial Greeting Row:** Time-of-day WIB greeting (`Selamat Pagi/Siang/Sore/Malam, <User>`) + live inline summary (`278 aktif · 46 non-aktif · 5 lambat`) + timeframe capsule (`24J | 7H | 30H`) + `Ekspor` link pill + `+ Cek Semua` (`refreshAll`) Cobalt CTA pill.
- **Row 1 — 4 Wave Sparkline KPI Cards (`SparklineKpiGrid.tsx`):**
  1. **Kesehatan Global** (Obsidian `#0E1117` + radial Cobalt glow spotlight, uptime `%`, `online/total aktif`, luminous smooth wave sparkline).
  2. **Layanan Non-Aktif** (Neutral surface, red count + `%`, server vs warning/WAF split, coral wave sparkline).
  3. **Rata-rata Latensi** (Neutral surface, avg `ms`, P95 pill, slow services count, cobalt wave sparkline).
  4. **Kepatuhan SLA & SSL** (Neutral surface, SLA `%`, expiring SSL count `< 30 hari`, emerald wave sparkline).
- **Row 2 — Asymmetric Bespoke Chart Trio (No 3D Map, No Redundant Donut):**
  1. **Ketersediaan 7/30 Hari (`StatusTrendChart.tsx`):** Diagonal-striped thick rounded pill bars (`SVG <defs><pattern>`) with floating value pill chips on top, Electric Cobalt highlight on peak day, range switcher (`7H` / `30H`), fed by real `fetchStatusTrend`.
  2. **Stabilitas Klaster OPD (`OpdStabilityHeatmap.tsx`):** `4 × 7` circular dot-matrix heatmap for top 4 OPDs across the last 7 WIB days (solid Cobalt, diagonal-striped Cobalt, Amber degraded, Red disruption, neutral empty) with accessible tooltips.
  3. **Indeks Kesehatan SLA (`SlaRadialGaugeCard.tsx`):** `19-tick` semi-circle radial pill gauge (`180°` arch with Cobalt gradient) + centered global uptime `%` + `Tercepat` and `Terlambat` active service readout.
- **Row 3 — Flat Operational Table (`StatusEventTable.tsx`):**
  - Integrated capsule filter tabs (`Semua`, `Non-Aktif`, `Peringatan`), inline pill search, flat `divide-y` rows with pastel circular OPD monogram avatars, **max 1 soft status pill with dot per row**, monospace latency & WIB time, and row click / `•••` opening `StatusDetailModal`.

### 3.3 Master-Detail & Screenshot Inspector (`/status`, `features/status-events/`)
- **Shared Inspector Component (`StatusInspectorPanel.tsx`):**
  - Header with circular OPD monogram, service name, domain, OPD name, and status code.
  - Dark browser chrome frame wrapping `ScreenshotPreview` (preserving automatic reset on `src` change).
  - **Diagonal-Hatched SLA Progress Track** (`SVG/CSS` diagonal hatched track + Cobalt fill).
  - Flat `divide-y` chronology table (`WAKTU WIB`, `STATUS`, `CATATAN`).
  - Operator note form & bottom tactile pill action bar (`✓ Tandai Aktif Pulih`, `↻ Cek Ulang`, `↗ Buka URL`) strictly respecting `canEditIncidents`.
- **`StatusDetailModal.tsx`:** Renders `StatusInspectorPanel` inside an accessible Radix Dialog (`Esc`, focus trap, backdrop scrim).
- **`StatusManagementView.tsx`:**
  - 3 soft summary cards (`Total Layanan Non-Aktif`, `Non-Aktif Berlangsung`, `Pemeliharaan / Pulih`).
  - Desktop (`lg:grid-cols-12`): Left 6 columns selectable list with capsule filter tabs, pastel OPD avatars, single status pill, and crisp active selection border; Right 6 columns live `StatusInspectorPanel` synced to selected row.
  - Mobile (`< lg`): Clicking a row opens `StatusDetailModal`.

### 3.4 Secondary Route Harmonization
All remaining dashboard views (`applications`, `opd`, `ssl`, `response-time`, `reports/*`, `notifications`, `users`, `integrations`, `audit-trail`, `settings`, `LoginModal`, `PageHeader`, `EmptyState`) migrate from hardcoded light-only `bg-white` / `border-slate-200` / `text-slate-900` utilities to the semantic Dual-Mode tokens so Light and Dark mode remain visually cohesive across all 14 routes.

---

## 4. Non-Negotiable Constraints
1. **Zero 3D Map & Zero Redundant Donut Chart** on `/`.
2. **Zero Card-in-Card** inside operational tables; **max 1 status pill per row**.
3. **Zero user-visible `"Insiden"` or `"Total Downtime"` copy**; all timestamps strictly WIB (`Asia/Jakarta`).
4. **Architecture Boundaries:** `shared/` never imports `features/`; `app/(dashboard)/**/page.tsx` stay `<= 25` lines; all 14 routes remain in `MonitoringSidebar.tsx`; `StatusEventTable` & `StatusManagementView` share `mapRawStatusEvent` and `StatusDetailModal`.
5. **Accessibility & Motion:** WCAG AA >= 4.5:1 in both Light and Dark mode, `suppressHydrationWarning` on `<html>`, `MotionConfig reducedMotion="user"`, visible `:focus-visible` ring on all controls.
