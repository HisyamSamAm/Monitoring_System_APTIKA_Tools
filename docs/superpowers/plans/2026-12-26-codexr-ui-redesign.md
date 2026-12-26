# CodeXr UI Dual-Mode Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the Monitoring System APTIKA frontend UI into the approved CodeXr-inspired Dual-Mode (Light & Dark) Soft Tactile Observability experience — with Floating 3-Capsule Rail, Floating Pill Top Bar, `⌘K` Command Search, 4 Wave Sparkline KPI Cards (with Obsidian Cobalt Spotlight), 3 Bespoke Charts (Diagonal-Striped Bars, OPD Dot-Matrix Heatmap, 19-Tick Radial SLA Gauge), Flat Operational Table, and Master-Detail Screenshot Inspector — with zero regressions across all 14 routes and 30+ automated tests.

**Architecture:** Introduce semantic `:root` / `.dark` CSS variables + `next-themes` + `next/font/google` (`Inter` + `JetBrains Mono`) at the root, refactor the layout shell inside `shared/components/layout/` without ever importing from `features/`, extract pure unit-testable telemetry helpers for dashboard calculations & SVG geometry, and compose a shared `StatusInspectorPanel` used by both `/status` Master-Detail and `StatusDetailModal`.

**Tech Stack:** Next.js 14 App Router, React 18, TypeScript 5.5, Tailwind CSS 3.4 (`darkMode: "class"`), `next-themes`, `framer-motion`, `cmdk`, `@radix-ui/react-dialog`, `@radix-ui/react-switch`, `@radix-ui/react-tooltip`, `lucide-react`, `recharts`, Node built-in test runner (`node --experimental-strip-types --test tests/*.test.mjs`).

**Spec:** [2026-12-26-codexr-ui-redesign-design.md](file:///d:/Monitoring_System_APTIKA_Tools/docs/superpowers/specs/2026-12-26-codexr-ui-redesign-design.md)

## Global Constraints

- **No 3D map** and **no redundant StatusDonutChart** on `/`.
- **Zero card-in-card** rows in tables; **max 1 status badge/pill per table row**.
- **Typography discipline:** `Inter` (`--font-sans`) for all UI/navigation/labels/domains; `JetBrains Mono` (`--font-mono`) strictly for metrics/latency/timestamps/HTTP codes/shortcuts.
- **Architecture guardrails:** `shared/` MUST NEVER import from `features/`; `app/(dashboard)/**/page.tsx` MUST stay `<= 25` lines; `tailwind.config.ts` MUST scan `./app`, `./features`, `./shared` only.
- **Navigation & RBAC guardrails:** `MonitoringSidebar.tsx` MUST use `next/link` + `usePathname` and expose all 14 clean routes (`isSuperAdmin` gated for admin routes); `MonitoringHeader.tsx` MUST use `formatWibClock`, respect `isExecutive`, and contain zero `animate-fade-in`.
- **Deduplication guardrails:** Both `StatusEventTable.tsx` and `StatusManagementView.tsx` MUST continue using `mapRawStatusEvent` and `StatusDetailModal` (never define `function StatusDetailDrawer` inside `StatusManagementView.tsx`).
- **Terminology & timezone:** Zero user-visible Indonesian `"Insiden"` copy; zero `"Total Downtime"` copy; all user-facing times explicitly WIB (`Asia/Jakarta`).
- **Baseline verification command:** `node --experimental-strip-types --test tests/*.test.mjs` + `npm run lint` + `npm run build`.

## Review Focus

1. **Empty / zero-data / NaN safety:** Fresh DB or empty `applications`/`statusEvents`/`trend` arrays must never produce `NaN` in SVG paths, `Infinity` latencies, division-by-zero percentages, or broken Master-Detail selection (pinned in Task 3 & Task 6 tests).
2. **SSR hydration & `prefers-reduced-motion` safety:** `next-themes` (`suppressHydrationWarning` on `<html>`, mounted checks for theme toggle and WIB clock) and `<MotionConfig reducedMotion="user">` must prevent hydration warnings and disable non-essential animation under reduced motion (pinned in Task 1 & Task 2 tests).
3. **RBAC & executive read-only enforcement:** `isExecutive` users must never see mark-read buttons or status-mutation controls in `MonitoringHeader`, `StatusInspectorPanel`, or `StatusDetailModal`; non-`SuperAdmin` users must not see admin routes in `MonitoringSidebar` or `CommandSearchDialog` (pinned in Task 2 & Task 5 tests).
4. **Long Indonesian names & compact badge overflow:** Long application names and OPD titles must use `min-w-0 truncate` while compact status pills enforce `whitespace-nowrap` without 2-line badge wrapping or horizontal layout breakage (pinned in Task 5 tests).
5. **Dual-Mode contrast & polling toggle integrity:** Toggling `Auto-cek` off in `MonitoringHeader` must genuinely pause background polling in `MonitoringDataProvider` without breaking manual `refreshAll()`, and switching `.dark` must update all primary and secondary page surfaces cleanly (pinned in Task 1 & Task 7 tests).

---

### Task 1: Dependencies, Fonts (`next/font/google`), Dual-Mode CSS Variables & Store Controls

**Files:**
- Modify: `package.json` (install `next-themes`, `framer-motion`, `cmdk`, `@radix-ui/react-dialog`, `@radix-ui/react-switch`, `@radix-ui/react-tooltip`)
- Create: `shared/components/layout/ThemeProvider.tsx`
- Modify: `tailwind.config.ts`
- Modify: `app/globals.css`
- Modify: `app/layout.tsx`
- Modify: `shared/lib/monitoring-helpers.ts`
- Modify: `shared/lib/monitoring-store.tsx`
- Test: `tests/theme-and-tokens.test.mjs`
- Modify Test: `tests/monitoring-store.test.mjs`

**Interfaces:**
- Consumes: `shouldPollNow` in `shared/lib/monitoring-helpers.ts`, `AuthProvider` / `AuthGuard` in `app/layout.tsx`.
- Produces:
  - `ThemeProvider({ children }: { children: React.ReactNode })` wrapping `NextThemesProvider` + `MotionConfig reducedMotion="user"` + `TooltipProvider`.
  - Semantic Tailwind utilities: `bg-canvas`, `bg-surface`, `bg-surface-muted`, `bg-surface-subtle`, `border-subtle`, `border-hairline`, `text-ink`, `text-ink-secondary`, `text-ink-muted`, `bg-focal`, `rounded-card` (`24px`), `shadow-soft`, `font-sans` (`var(--font-sans)`), `font-mono` (`var(--font-mono)`).
  - Updated `shouldPollNow(visibilityState: string, isAuthenticated: boolean, autoRefreshEnabled?: boolean): boolean`.
  - Updated `useMonitoringData()` adding `autoRefreshEnabled: boolean`, `setAutoRefreshEnabled: (enabled: boolean) => void`, `layoutMode: "default" | "compact" | "focus"`, `setLayoutMode: (mode: "default" | "compact" | "focus") => void`.

- [ ] **Step 1: Write failing tests for Dual-Mode tokens, font loading, and auto-refresh polling toggle**

Create `tests/theme-and-tokens.test.mjs`:
```js
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("globals.css defines :root and .dark semantic CSS variables for CodeXr Dual-Mode", () => {
  const css = fs.readFileSync("app/globals.css", "utf8");
  assert.match(css, /:root\s*\{/);
  assert.match(css, /\.dark\s*\{/);
  for (const token of [
    "--bg-canvas",
    "--bg-surface",
    "--bg-surface-muted",
    "--border-subtle",
    "--border-hairline",
    "--text-primary",
    "--text-muted",
  ]) {
    assert.equal(css.includes(token), true, `Missing CSS token ${token}`);
  }
});

test("tailwind.config.ts enables class darkMode and exposes rounded-card and surface tokens", () => {
  const cfg = fs.readFileSync("tailwind.config.ts", "utf8");
  assert.match(cfg, /darkMode:\s*["']class["']/);
  assert.match(cfg, /surface:/);
  assert.match(cfg, /card:\s*["']1\.5rem["']|card:\s*["']24px["']/);
});

test("app/layout.tsx loads Inter and JetBrains Mono via next/font/google, sets suppressHydrationWarning, and mounts ThemeProvider", () => {
  const src = fs.readFileSync("app/layout.tsx", "utf8");
  assert.match(src, /from\s+["']next\/font\/google["']/);
  assert.match(src, /Inter/);
  assert.match(src, /JetBrains_Mono/);
  assert.match(src, /suppressHydrationWarning/);
  assert.match(src, /ThemeProvider/);
});

test("ThemeProvider enables reducedMotion user preference via framer-motion", () => {
  const src = fs.readFileSync("shared/components/layout/ThemeProvider.tsx", "utf8");
  assert.match(src, /reducedMotion=["']user["']/);
  assert.match(src, /next-themes/);
});
```

Append to `tests/monitoring-store.test.mjs`:
```js
test("shouldPollNow pauses polling when autoRefreshEnabled is false", () => {
  assert.equal(shouldPollNow("visible", true, false), false);
  assert.equal(shouldPollNow("visible", true, true), true);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --experimental-strip-types --test tests/theme-and-tokens.test.mjs tests/monitoring-store.test.mjs`
Expected: FAIL (missing tokens, missing `ThemeProvider.tsx`, `shouldPollNow` ignores 3rd arg).

- [ ] **Step 3: Install UI craft dependencies**

Run: `npm install next-themes framer-motion cmdk @radix-ui/react-dialog @radix-ui/react-switch @radix-ui/react-tooltip`
Expected: Exit code 0 with `package.json` and `package-lock.json` updated cleanly (React 18 peer-compatible versions).

- [ ] **Step 4: Implement `ThemeProvider.tsx`, `app/globals.css`, `tailwind.config.ts`, `app/layout.tsx`, `monitoring-helpers.ts`, and `monitoring-store.tsx`**

- `shared/components/layout/ThemeProvider.tsx`: `"use client"` wrapper composing `NextThemesProvider` (`attribute="class"`, `defaultTheme="light"`, `enableSystem`, `disableTransitionOnChange`), `<MotionConfig reducedMotion="user">`, and `<TooltipProvider delayDuration={180}>`.
- `app/globals.css`: Define `:root` (Light Mode Soft Stone `#F3F4F6` / `#FFFFFF` / `#F8F9FA` / `#E5E7EB` / `#111318`) and `.dark` (Obsidian `#0A0B0E` / `#13151B` / `#1A1D26` / `#232632` / `#FAFAFA`) CSS variables matching the spec table verbatim, plus `.bg-hatched-pattern` utility class for diagonal stripe tracks and smooth theme-aware scrollbars. Keep `@media (prefers-reduced-motion: reduce)` rule intact.
- `tailwind.config.ts`: Add `darkMode: "class"`, map `canvas`, `surface`, `surface-muted`, `surface-subtle`, `subtle`, `hairline`, `ink`, `ink-secondary`, `ink-muted`, `brand`, `focal`, `status.*` to CSS variables, set `fontFamily.sans = ["var(--font-sans)", "Inter", "system-ui", "sans-serif"]` and `fontFamily.mono = ["var(--font-mono)", "JetBrains Mono", "monospace"]`, add `borderRadius.card = "1.5rem"` (`24px`) and `boxShadow.soft` / `boxShadow.soft-dark`. Keep `content` scanning `./app`, `./features`, `./shared` only.
- `app/layout.tsx`: Load `Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" })` and `JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" })`, attach `${inter.variable} ${jetbrainsMono.variable}` and `suppressHydrationWarning` to `<html>`, wrap children with `<ThemeProvider>`.
- `shared/lib/monitoring-helpers.ts`: Update `shouldPollNow(visibilityState, isAuthenticated, autoRefreshEnabled = true)` to return `false` when `!autoRefreshEnabled`.
- `shared/lib/monitoring-store.tsx`: Add `autoRefreshEnabled` state (default `true`, persisted in `localStorage` safely under `aptika.autoRefresh`), `layoutMode` state (`"default" | "compact" | "focus"`, persisted under `aptika.layoutMode`), and pass `autoRefreshEnabled` to `shouldPollNow` inside the 15s interval `tick` (while keeping manual `refreshAll()` always working).

- [ ] **Step 5: Run tests to verify pass**

Run: `node --experimental-strip-types --test tests/*.test.mjs`
Expected: PASS (all existing 30 tests + 5 new tests = 35 pass).

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json tailwind.config.ts app/globals.css app/layout.tsx shared/components/layout/ThemeProvider.tsx shared/lib/monitoring-helpers.ts shared/lib/monitoring-store.tsx tests/theme-and-tokens.test.mjs tests/monitoring-store.test.mjs
git commit -m "feat(ui): add CodeXr dual-mode design tokens, next/font typography, and live polling controls"
```

---

### Task 2: Floating Navigation Shell (`MonitoringSidebar`, `MonitoringHeader`, `DashboardShell`, `CommandSearchDialog`)

**Files:**
- Create: `shared/components/layout/CommandSearchDialog.tsx`
- Modify: `shared/components/layout/MonitoringSidebar.tsx`
- Modify: `shared/components/layout/MonitoringHeader.tsx`
- Modify: `shared/components/layout/DashboardShell.tsx`
- Modify Test: `tests/layout-navigation-and-rbac.test.mjs`

**Interfaces:**
- Consumes: `useTheme()` from `next-themes`, `useAuth()` from `shared/lib/auth-context.tsx`, `useMonitoringData()` from `shared/lib/monitoring-store.tsx`, `formatWibClock` from `shared/lib/date.ts`.
- Produces:
  - `CommandSearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void })` (handles `Ctrl+K` / `⌘K`, filters `applications`, `departments`, and routes respecting `isSuperAdmin`).
  - `MonitoringSidebar({ isOpen, onClose })` (Desktop Floating 3-Capsule Rail: Theme capsule, Primary Nav + More/Admin Popover exposing all 14 routes via `next/link` & `usePathname`, Utility Focus Mode capsule; Mobile full drawer).
  - `MonitoringHeader({ onOpenSidebar, onOpenCommand })` (Floating Pill Top Bar: `APTIKA` brand pill, `● LIVE HH:mm:ss WIB` ticker, centered 5-tab capsule nav with Framer Motion `layoutId="topNavActivePill"`, `⌘K` search pill, `Auto-cek` Radix Switch, Notification circular dropdown respecting `isExecutive`, Profile capsule dropdown).
  - `DashboardShell({ children })` managing `isSidebarOpen`, `isCommandOpen`, and Focus Mode rail fading/padding.

- [ ] **Step 1: Write failing tests for Floating Rail, Command Palette RBAC, and Top Bar controls**

Add to `tests/layout-navigation-and-rbac.test.mjs`:
```js
test("MonitoringSidebar implements floating 3-capsule theme toggle and focus mode without importing features/", () => {
  const src = fs.readFileSync("shared/components/layout/MonitoringSidebar.tsx", "utf8");
  assert.match(src, /useTheme/);
  assert.match(src, /setLayoutMode/);
  assert.doesNotMatch(src, /@\/features\//);
});

test("MonitoringHeader includes live WIB ticker, Auto-cek Switch, and Command Search trigger", () => {
  const src = fs.readFileSync("shared/components/layout/MonitoringHeader.tsx", "utf8");
  assert.match(src, /Auto-cek/);
  assert.match(src, /setAutoRefreshEnabled/);
  assert.match(src, /onOpenCommand/);
  assert.match(src, /layoutId/);
});

test("CommandSearchDialog uses cmdk, filters admin routes by isSuperAdmin, and stays inside shared/", () => {
  const src = fs.readFileSync("shared/components/layout/CommandSearchDialog.tsx", "utf8");
  assert.match(src, /from\s+["']cmdk["']/);
  assert.match(src, /isSuperAdmin/);
  assert.doesNotMatch(src, /@\/features\//);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --experimental-strip-types --test tests/layout-navigation-and-rbac.test.mjs`
Expected: FAIL on the 3 new assertions.

- [ ] **Step 3: Implement `CommandSearchDialog.tsx`, `MonitoringSidebar.tsx`, `MonitoringHeader.tsx`, and `DashboardShell.tsx`**

- `CommandSearchDialog.tsx`: Radix Dialog + `cmdk` Command modal triggered via `keydown` (`(e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k"`) or `open` prop. Displays groups: **Navigasi Cepat** (hiding `/users`, `/integrations`, `/audit-trail`, `/settings` unless `isSuperAdmin`), **Perangkat Daerah** (top matches navigating to `/opd/${code}`), and **Layanan Digital** (searching `applications` by name/url, navigating to `/applications?q=...` or `/status`). Clean `Esc` keycap hint and `focus-visible` ring.
- `MonitoringSidebar.tsx`:
  - Keep ALL 14 route strings (`"/"`, `"/applications"`, `"/status"`, `"/ssl"`, `"/response-time"`, `"/opd"`, `"/reports/uptime"`, `"/reports/disruptions"`, `"/reports/export"`, `"/notifications"`, `"/users"`, `"/integrations"`, `"/audit-trail"`, `"/settings"`) rendered with `next/link` and active checks via `usePathname`.
  - Desktop (`hidden lg:flex fixed left-5 top-[88px] bottom-6 z-40 w-[52px] flex-col justify-between items-center`):
    - Capsule 1: Sun / Moon buttons calling `setTheme("light")` / `setTheme("dark")` (with `mounted` guard to avoid SSR icon mismatch).
    - Capsule 2: 6 icon buttons (Overview, Aplikasi, Status Non-Aktif with live compact `inactiveServiceCount` badge, OPD, Laporan SLA, and "Menu Lainnya" button toggling a sleek floating secondary popover card showing SSL, Response Time, Disruption/Export Reports, Notifications, plus SuperAdmin-only Admin links!).
    - Capsule 3: Focus Mode toggle (`layoutMode === "focus" ? "default" : "focus"`) + Settings/Help button.
    - When `layoutMode === "focus"`, fade rail softly (`opacity-25 hover:opacity-100 transition-opacity`) matching `dashboard-v21-5.png`!
  - Mobile (`lg:hidden`): Clean rounded slide-over drawer showing all grouped links + theme toggle.
- `MonitoringHeader.tsx`:
  - Sticky floating top bar (`sticky top-0 z-30 bg-canvas/85 backdrop-blur-md px-4 lg:px-7 py-3.5`) containing:
    - Left: Mobile menu button + `APTIKA` floating brand pill (`bg-surface shadow-soft rounded-full`) + `● LIVE HH:mm:ss WIB` pill (`formatWibClock`, 1s ticking client-side after `mounted`).
    - Center (`hidden xl:flex`): Floating capsule (`bg-surface rounded-full p-1 shadow-soft`) for the 5 primary routes using `<motion.span layoutId="topNavActivePill" className="absolute inset-0 rounded-full bg-brand" />` behind the active label.
    - Right: `Cari layanan... ⌘K` pill (`onClick={onOpenCommand}`), `Auto-cek` capsule with `@radix-ui/react-switch` bound to `autoRefreshEnabled`/`setAutoRefreshEnabled`, circular Notification bell pill (`unreadCount` badge, dropdown hiding `Tandai Semua Dibaca` when `isExecutive`, zero `animate-fade-in`), and Profile capsule dropdown.
- `DashboardShell.tsx`: Wire `isCommandOpen` state, render `<CommandSearchDialog open={isCommandOpen} onOpenChange={setCommandOpen} />`, shift main content cleanly (`lg:pl-[88px]` when not compact/focus, centered `max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-7`), and style footer with semantic muted tokens.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --experimental-strip-types --test tests/layout-navigation-and-rbac.test.mjs tests/architecture-boundaries.test.mjs tests/status-terminology.test.mjs`
Expected: PASS across all tests.

- [ ] **Step 5: Commit**

```bash
git add shared/components/layout/CommandSearchDialog.tsx shared/components/layout/MonitoringSidebar.tsx shared/components/layout/MonitoringHeader.tsx shared/components/layout/DashboardShell.tsx tests/layout-navigation-and-rbac.test.mjs
git commit -m "feat(layout): implement CodeXr floating 3-capsule rail, pill topbar, and Cmd+K search"
```

---

### Task 3: Telemetry Helpers & 4 Wave Sparkline KPI Cards (with Obsidian Cobalt Spotlight)

**Files:**
- Create: `features/dashboard/dashboard-telemetry.ts`
- Create: `features/dashboard/SparklineKpiGrid.tsx`
- Modify: `features/dashboard/StatusCard.tsx`
- Test: `tests/dashboard-telemetry.test.mjs`

**Interfaces:**
- Consumes: `applications`, `statusEvents` from `useMonitoringData()`, `TrendPoint` from `./types` (keep `dashboard-telemetry.ts` pure standalone `.ts` with zero `@/` imports so `node --experimental-strip-types --test` imports it directly!).
- Produces:
  - `computeDashboardTelemetry(applications: any[], trendPoints?: TrendPoint[], nowMs?: number): DashboardTelemetrySummary` (returns `total`, `online`, `warning`, `offline`, `maintenance`, `uptimePct`, `offlinePct`, `avgLatencyMs`, `p95LatencyMs`, `slowCount`, `slaCompliancePct`, `sslExpiringCount`, `fastestApp`, `slowestApp`, `trendDeltaPct`, and `sparklines` arrays).
  - `buildSmoothSparklinePaths(values: number[], width: number, height: number): { linePath: string; areaPath: string }` (cubic bezier smooth curve; safe for `[]` or 1-element input, never emits `NaN`).
  - `getWibGreeting(date?: Date): string` (`"Selamat Pagi"` / `"Selamat Siang"` / `"Selamat Sore"` / `"Selamat Malam"` computed strictly in `Asia/Jakarta`).
  - `SparklineKpiGrid({ telemetry }: { telemetry: DashboardTelemetrySummary })` rendering the 4 `rounded-card` (`24px`) KPI cards (Card 1 Obsidian `#0E1117` + Radial Cobalt Glow spotlight; Cards 2–4 neutral surface with coral/cobalt/emerald edge-to-edge wave sparklines).

- [ ] **Step 1: Write failing tests for telemetry math, empty/zero-data edge cases, WIB greeting, and smooth sparkline SVG paths**

Create `tests/dashboard-telemetry.test.mjs`:
```js
import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSmoothSparklinePaths,
  computeDashboardTelemetry,
  getWibGreeting,
} from "../features/dashboard/dashboard-telemetry.ts";

test("computeDashboardTelemetry handles empty application list safely without NaN", () => {
  const res = computeDashboardTelemetry([], [], Date.UTC(2026, 11, 25, 16, 0, 0));
  assert.equal(res.total, 0);
  assert.equal(res.uptimePct, 0);
  assert.equal(res.avgLatencyMs, 0);
  assert.equal(res.p95LatencyMs, 0);
  assert.equal(res.fastestApp, null);
  assert.equal(res.slowestApp, null);
});

test("computeDashboardTelemetry computes uptime, P95 latency, slow count, SSL warnings, and fastest/slowest apps", () => {
  const now = Date.UTC(2026, 4, 1, 0, 0, 0);
  const apps = [
    { id: 1, name: "Portal Jabar", status: "ONLINE", lastLatencyMs: 118, uptimePercent: 99.9, sslValidTo: "2026-05-15T00:00:00Z" },
    { id: 2, name: "Simpatik", status: "OFFLINE", lastLatencyMs: null, uptimePercent: 80.0, sslValidTo: null },
    { id: 3, name: "Ekosistem Data", status: "WARNING", lastLatencyMs: 6200, uptimePercent: 95.0, sslValidTo: "2026-09-01T00:00:00Z" },
    { id: 4, name: "Sapawarga", status: "ONLINE", lastLatencyMs: 320, uptimePercent: 99.5, sslValidTo: "2026-05-10T00:00:00Z" },
  ];
  const res = computeDashboardTelemetry(apps, [], now);
  assert.equal(res.total, 4);
  assert.equal(res.online, 2);
  assert.equal(res.warning, 1);
  assert.equal(res.offline, 1);
  assert.equal(res.uptimePct, 50);
  assert.equal(res.slowCount, 1);
  assert.equal(res.sslExpiringCount, 2);
  assert.equal(res.fastestApp?.name, "Portal Jabar");
  assert.equal(res.slowestApp?.name, "Ekosistem Data");
});

test("buildSmoothSparklinePaths returns valid non-NaN SVG paths for empty, single, and multi-point series", () => {
  for (const series of [[], [42], [10, 40, 25, 60, 45]]) {
    const { linePath, areaPath } = buildSmoothSparklinePaths(series, 320, 56);
    assert.ok(linePath.startsWith("M"));
    assert.ok(areaPath.endsWith("Z"));
    assert.doesNotMatch(linePath, /NaN|Infinity/);
    assert.doesNotMatch(areaPath, /NaN|Infinity/);
  }
});

test("getWibGreeting resolves Asia/Jakarta hour boundaries accurately", () => {
  assert.equal(getWibGreeting(new Date("2026-12-25T02:00:00Z")), "Selamat Pagi");   // 09:00 WIB
  assert.equal(getWibGreeting(new Date("2026-12-25T06:00:00Z")), "Selamat Siang");  // 13:00 WIB
  assert.equal(getWibGreeting(new Date("2026-12-25T09:30:00Z")), "Selamat Sore");   // 16:30 WIB
  assert.equal(getWibGreeting(new Date("2026-12-25T16:08:00Z")), "Selamat Malam");  // 23:08 WIB
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test tests/dashboard-telemetry.test.mjs`
Expected: FAIL (module `dashboard-telemetry.ts` does not exist).

- [ ] **Step 3: Implement `dashboard-telemetry.ts`, `SparklineKpiGrid.tsx`, and update `StatusCard.tsx`**

- `features/dashboard/dashboard-telemetry.ts`: Implement `computeDashboardTelemetry`, `buildSmoothSparklinePaths` (Catmull-Rom / midpoint cubic bezier smoothing with safe flat-line fallback for `< 2` points), and `getWibGreeting` (using `Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jakarta", hour: "numeric", hour12: false })`).
- `features/dashboard/SparklineKpiGrid.tsx`: Render 4 responsive Bento KPI cards (`grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4`), each `rounded-card overflow-hidden relative h-[154px]`:
  - Card 1 (`Kesehatan Global`): Obsidian `#0E1117` (dark `#101526` + subtle cobalt border) with soft top-right CSS radial cobalt glow, emerald delta pill, large `tabular-nums` `%`, `online/total aktif`, and edge-to-edge SVG wave sparkline.
  - Cards 2–4 (`Layanan Non-Aktif`, `Rata-rata Latensi`, `Kepatuhan SLA & SSL`): `bg-surface shadow-soft dark:border dark:border-subtle`, soft circular dot icon, single compact pill chip, large `tabular-nums` figure, and edge-to-edge coral/cobalt/emerald SVG wave sparkline.
- `features/dashboard/StatusCard.tsx`: Update styling to Dual-Mode `bg-surface rounded-card shadow-soft` so any secondary reuse stays visually consistent.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --experimental-strip-types --test tests/dashboard-telemetry.test.mjs tests/status-terminology.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add features/dashboard/dashboard-telemetry.ts features/dashboard/SparklineKpiGrid.tsx features/dashboard/StatusCard.tsx tests/dashboard-telemetry.test.mjs
git commit -m "feat(dashboard): add telemetry helpers and 4 CodeXr wave sparkline KPI cards"
```

---

### Task 4: Bespoke CodeXr Chart Trio & Refactored `DashboardOverview` (No 3D Map, No Donut)

**Files:**
- Create: `features/dashboard/dashboard-chart-utils.ts`
- Create: `features/dashboard/OpdStabilityHeatmap.tsx`
- Create: `features/dashboard/SlaRadialGaugeCard.tsx`
- Modify: `features/dashboard/StatusTrendChart.tsx`
- Modify: `features/dashboard/DashboardOverview.tsx`
- Test: `tests/dashboard-charts.test.mjs`

**Interfaces:**
- Consumes: `fetchStatusTrend` (`features/dashboard/api.ts`), `computeDashboardTelemetry` & `getWibGreeting` (`features/dashboard/dashboard-telemetry.ts`), `SparklineKpiGrid`, `StatusEventTable`.
- Produces:
  - Pure standalone helpers in `features/dashboard/dashboard-chart-utils.ts` (zero JSX or `@/` alias imports so `node --experimental-strip-types --test` runs directly):
    - `buildOpdStabilityMatrix(applications: any[], statusEvents: any[], nowMs?: number): { days: Array<{ key: string; shortLabel: string; dateLabel: string }>; rows: Array<{ code: string; name: string; cells: Array<{ dayKey: string; state: "stable" | "striped" | "degraded" | "outage" | "empty"; summary: string }> }> }` (7 WIB days × top 4 OPDs).
    - `computeRadialGaugeTicks(percentage: number, totalTicks?: number): Array<{ index: number; angleDeg: number; active: boolean; colorStep: number }>` (default `19` ticks spanning `-180°..0°`, clamped `[0, 100]`).
  - Upgraded `StatusTrendChart` rendering **Diagonal-Striped Thick Pill Bars** (`SVG <pattern>` stripes + floating pill value chip + peak Electric Cobalt bar + `7H`/`30H` switcher).
  - Refactored `DashboardOverview` with Editorial WIB Greeting Row + `SparklineKpiGrid` + 3-card Bespoke Chart Bento (`StatusTrendChart` | `OpdStabilityHeatmap` | `SlaRadialGaugeCard`) + `StatusEventTable` (zero `StatusDonutChart`, zero 3D map).

- [ ] **Step 1: Write failing tests for OPD dot-matrix heatmap builder, 19-tick radial gauge geometry, and Donut-free `DashboardOverview`**

Create `tests/dashboard-charts.test.mjs`:
```js
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  buildOpdStabilityMatrix,
  computeRadialGaugeTicks,
} from "../features/dashboard/dashboard-chart-utils.ts";

test("buildOpdStabilityMatrix returns 7 WIB days and up to 4 OPD rows even on empty inputs", () => {
  const empty = buildOpdStabilityMatrix([], [], Date.UTC(2026, 11, 25, 16, 0, 0));
  assert.equal(empty.days.length, 7);
  assert.equal(empty.rows.length, 0);

  const apps = [
    { id: 1, name: "App A", status: "ONLINE", department: { code: "DISKOMINFO", name: "Diskominfo" } },
    { id: 2, name: "App B", status: "OFFLINE", department: { code: "DINSOS", name: "Dinsos" } },
  ];
  const events = [
    { id: 10, applicationId: 2, status: "open", severity: "critical", createdAt: "2026-12-25T15:00:00Z" },
  ];
  const matrix = buildOpdStabilityMatrix(apps, events, Date.UTC(2026, 11, 25, 16, 0, 0));
  assert.equal(matrix.days.length, 7);
  assert.equal(matrix.rows.length, 2);
  assert.equal(matrix.rows[0].code, "DINSOS");
  assert.equal(matrix.rows[0].cells[6].state, "outage");
});

test("computeRadialGaugeTicks generates 19 clamped ticks along 0..180 degrees", () => {
  const ticks = computeRadialGaugeTicks(84.5, 19);
  assert.equal(ticks.length, 19);
  assert.equal(ticks.filter((t) => t.active).length, 16);
  assert.equal(computeRadialGaugeTicks(-10, 19).filter((t) => t.active).length, 0);
  assert.equal(computeRadialGaugeTicks(140, 19).filter((t) => t.active).length, 19);
});

test("DashboardOverview uses SparklineKpiGrid and Bespoke Chart Trio without StatusDonutChart", () => {
  const src = fs.readFileSync("features/dashboard/DashboardOverview.tsx", "utf8");
  assert.match(src, /SparklineKpiGrid/);
  assert.match(src, /OpdStabilityHeatmap/);
  assert.match(src, /SlaRadialGaugeCard/);
  assert.doesNotMatch(src, /StatusDonutChart/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test tests/dashboard-charts.test.mjs`
Expected: FAIL (missing `dashboard-chart-utils.ts`).

- [ ] **Step 3: Implement `dashboard-chart-utils.ts`, `StatusTrendChart.tsx`, `OpdStabilityHeatmap.tsx`, `SlaRadialGaugeCard.tsx`, and `DashboardOverview.tsx`**

- `features/dashboard/dashboard-chart-utils.ts`: Pure standalone TypeScript helpers (no JSX, no `@/` imports): `buildOpdStabilityMatrix` generating the last 7 WIB calendar day buckets (`S/S/R/K/J/S/M`) and ranking top 4 OPDs by outage/warning/volume against `statusEvents` into `"outage" | "degraded" | "striped" | "stable" | "empty"`, plus `computeRadialGaugeTicks` generating 19 clamped angle/active/colorStep ticks along `-180°..0°`.
- `features/dashboard/StatusTrendChart.tsx`: Refactor into the **Diagonal-Striped Thick Pill Bar Chart** (`rounded-card bg-surface shadow-soft p-5 sm:p-6`), rendering each day's uptime % as a thick `rounded-2xl` bar containing crisp diagonal white translucent SVG stripes (`<pattern>`), floating `rounded-full` mono value chip on featured bars, Electric Cobalt peak-day highlight, range pill toggle (`7H` / `30H` controlled via prop or internal state), and clean hover tooltip. For `30H`, group cleanly into 7–10 readable buckets or smooth striped bars so labels never collide!
- `features/dashboard/OpdStabilityHeatmap.tsx`: Render `rounded-card bg-surface shadow-soft p-5 sm:p-6` with OPD count pill, 3-dot legend (`>98% Stabil`, `Degradasi`, `Gangguan`), and `4 × 7` circular tokens (`24×24`, solid Cobalt, diagonal-striped Cobalt, Amber/Obsidian degraded, Red outage, neutral empty) wrapped in accessible Radix Tooltips showing exact date & summary.
- `features/dashboard/SlaRadialGaugeCard.tsx`: Consume `computeRadialGaugeTicks` from `./dashboard-chart-utils` to render the **19-Tick Semi-Circle Radial SLA Gauge** (pure crisp SVG rotated rounded pills with Cobalt gradient), centered large `tabular-nums` uptime `%` + `dari target SLA 99.5%`, and compact `bg-surface-muted rounded-2xl` footer showing `Tercepat` and `Terlambat` active services from `telemetry`.
- `features/dashboard/DashboardOverview.tsx`:
  - Remove `StatusDonutChart` completely!
  - Top Editorial Greeting Row (`getWibGreeting()`, live inline summary, `24J | 7H | 30H` range capsule synced to `StatusTrendChart`, `Ekspor` Link to `/reports/export`, `+ Cek Semua` Cobalt pill triggering `refreshAll()` with spinning icon while refreshing).
  - Row 1: `<SparklineKpiGrid telemetry={telemetry} />`.
  - Row 2 (`grid-cols-1 lg:grid-cols-12 gap-4`): `lg:col-span-5` `StatusTrendChart`, `lg:col-span-4` `OpdStabilityHeatmap`, `lg:col-span-3` `SlaRadialGaugeCard`.
  - Row 3: `<StatusEventTable limit={6} />` (full-width flat operational table).

- [ ] **Step 4: Run tests to verify pass**

Run: `node --experimental-strip-types --test tests/dashboard-charts.test.mjs tests/dashboard-telemetry.test.mjs tests/status-terminology.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add features/dashboard/dashboard-chart-utils.ts features/dashboard/OpdStabilityHeatmap.tsx features/dashboard/SlaRadialGaugeCard.tsx features/dashboard/StatusTrendChart.tsx features/dashboard/DashboardOverview.tsx tests/dashboard-charts.test.mjs
git commit -m "feat(dashboard): replace donut chart with CodeXr diagonal-striped bars, OPD heatmap, and 19-tick SLA gauge"
```

---

### Task 5: Flat Operational Table (`StatusEventTable`) & Shared `StatusInspectorPanel` + `StatusDetailModal`

**Files:**
- Create: `features/status-events/StatusInspectorPanel.tsx`
- Modify: `features/status-events/StatusEventTable.tsx`
- Modify: `features/status-events/StatusDetailModal.tsx`
- Modify: `features/status-events/status-utils.ts`
- Test: `tests/status-inspector-and-table.test.mjs`

**Interfaces:**
- Consumes: `mapRawStatusEvent`, `updateServiceEventStatus`, `ScreenshotPreview`, `useAuth()` (`canEditIncidents`), `useMonitoringData()`, `@radix-ui/react-dialog`.
- Produces:
  - `StatusInspectorPanel({ eventItem, onUpdateStatus, onRecheck, onClose, compact }: StatusInspectorPanelProps)` (CodeXr live inspector sheet: header + OPD monogram, Playwright browser-framed `ScreenshotPreview`, Diagonal-Hatched SLA Progress Track, flat `divide-y` chronology table, operator note form + bottom tactile pill action bar strictly gated by `canEditIncidents`).
  - `StatusDetailModal({ eventItem, onClose, onUpdateStatus })` wrapping `StatusInspectorPanel` inside `@radix-ui/react-dialog` (`Esc` + focus trap + Dual-Mode styling).
  - Refactored `StatusEventTable({ limit = 6 })` with integrated capsule filters (`Semua`, `Non-Aktif`, `Peringatan`), inline search pill, flat `divide-y` rows (zero card-in-card), circular pastel OPD monogram avatars, **max 1 soft status pill with dot (`whitespace-nowrap`)**, and `min-w-0 truncate` on long app/OPD names.

- [ ] **Step 1: Write failing tests for shared `StatusInspectorPanel`, RBAC enforcement, `whitespace-nowrap` single badge, and zero `"Insiden"` copy**

Create `tests/status-inspector-and-table.test.mjs`:
```js
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("StatusInspectorPanel enforces canEditIncidents RBAC, uses ScreenshotPreview, and has zero Insiden copy", () => {
  const src = fs.readFileSync("features/status-events/StatusInspectorPanel.tsx", "utf8");
  assert.match(src, /canEditIncidents/);
  assert.match(src, /ScreenshotPreview/);
  assert.match(src, /bg-hatched-pattern|hatched/i);
  assert.doesNotMatch(src, /\binsiden\b/i);
});

test("StatusDetailModal delegates body rendering to StatusInspectorPanel inside Radix Dialog", () => {
  const src = fs.readFileSync("features/status-events/StatusDetailModal.tsx", "utf8");
  assert.match(src, /StatusInspectorPanel/);
  assert.match(src, /@radix-ui\/react-dialog/);
});

test("StatusEventTable uses flat divide-y layout, truncate for long names, and whitespace-nowrap on single status pill", () => {
  const src = fs.readFileSync("features/status-events/StatusEventTable.tsx", "utf8");
  assert.match(src, /divide-y/);
  assert.match(src, /whitespace-nowrap/);
  assert.match(src, /min-w-0/);
  assert.match(src, /truncate/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test tests/status-inspector-and-table.test.mjs`
Expected: FAIL (`StatusInspectorPanel.tsx` missing).

- [ ] **Step 3: Implement `status-utils.ts`, `StatusInspectorPanel.tsx`, `StatusDetailModal.tsx`, and `StatusEventTable.tsx`**

- `features/status-events/status-utils.ts`: Add Dual-Mode dark-aware pastel pill classes (`dark:bg-[#2A1418] dark:text-[#FCA5A5]`, `dark:bg-[#0F261F] dark:text-[#6EE7B7]`, `dark:bg-[#211936] dark:text-[#C4B5FD]`) and `dotClass` for crisp status dots.
- `features/status-events/StatusInspectorPanel.tsx`:
  - Soft inner sheet (`bg-surface-muted/60 dark:bg-surface-subtle rounded-[18px] p-5 border border-hairline flex flex-col gap-4`).
  - Top row: Circular Cobalt/OPD monogram (`38×38`), `appName` (`truncate`), domain & `opdName` (`truncate`), right status badge/code in `font-mono`.
  - Dark browser chrome preview header (3 subtle window dots + URL + WIB timestamp) wrapping `<ScreenshotPreview src={eventItem.screenshotUrl} />`.
  - Diagonal-hatched SLA / reliability progress track (`bg-hatched-pattern`).
  - Compact flat `divide-y` chronology table (`WAKTU (WIB)`, `CATATAN PEMERIKSAAN`).
  - Operator note input + bottom tactile pill footer (`✓ Tandai Aktif Pulih` solid dark/cobalt pill gated by `canEditIncidents(eventItem.opdCode) && !isRecovered`, `↻ Cek Ulang` pill calling `onRecheck`, `↗ Buka URL` pill link).
- `features/status-events/StatusDetailModal.tsx`: Wrap `<StatusInspectorPanel />` inside `@radix-ui/react-dialog` (`Dialog.Root`, `Dialog.Portal`, `Dialog.Overlay`, `Dialog.Content`) with `Esc` close, accessible `Dialog.Title`, and responsive slide/modal presentation. Keep `SEVERITY_CONFIG` exported for backward compatibility.
- `features/status-events/StatusEventTable.tsx`:
  - `rounded-card bg-surface shadow-soft dark:border dark:border-subtle overflow-hidden`.
  - Integrated top toolbar: capsule filter tabs (`Semua`, `Non-Aktif`, `Aktif (Pulih)`) + inline pill search (`Cari aplikasi atau domain...`).
  - Flat semantic `<table>` with `divide-y divide-hairline`, pastel circular 2-letter OPD monograms, `min-w-0 truncate` on service name & domain (Sans-serif only!), plain OPD text, **single** soft pill status badge (`whitespace-nowrap`) with dot, `font-mono` timestamp & duration, and circular `•••` button opening `StatusDetailModal`. Keep `mapRawStatusEvent` and `StatusDetailModal` usage intact!

- [ ] **Step 4: Run tests to verify pass**

Run: `node --experimental-strip-types --test tests/status-inspector-and-table.test.mjs tests/core-features-dedup.test.mjs tests/status-terminology.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add features/status-events/status-utils.ts features/status-events/StatusInspectorPanel.tsx features/status-events/StatusDetailModal.tsx features/status-events/StatusEventTable.tsx tests/status-inspector-and-table.test.mjs
git commit -m "feat(status-events): add CodeXr flat operational table and shared StatusInspectorPanel"
```

---

### Task 6: Master-Detail Split View & Screenshot Inspector (`/status`, `StatusManagementView.tsx`)

**Files:**
- Modify: `features/status-events/StatusManagementView.tsx`
- Modify Test: `tests/status-inspector-and-table.test.mjs`

**Interfaces:**
- Consumes: `StatusInspectorPanel`, `StatusDetailModal`, `mapRawStatusEvent`, `updateServiceEventStatus`, `useMonitoringData()`, `useAuth()`.
- Produces: Dual-Mode CodeXr `v14-2` Master-Detail layout on `/status` with 3 soft summary cards, left selectable list (auto-selecting first filtered event cleanly without stale ID crashes when filters change or list empties), right sticky live `StatusInspectorPanel` on `lg+`, and `StatusDetailModal` fallback on `< lg`.

- [ ] **Step 1: Write failing test verifying Master-Detail integration and safe selection fallback**

Append to `tests/status-inspector-and-table.test.mjs`:
```js
test("StatusManagementView composes Master-Detail split with StatusInspectorPanel while retaining StatusDetailModal and mapRawStatusEvent", () => {
  const src = fs.readFileSync("features/status-events/StatusManagementView.tsx", "utf8");
  assert.match(src, /StatusInspectorPanel/);
  assert.match(src, /StatusDetailModal/);
  assert.match(src, /mapRawStatusEvent/);
  assert.match(src, /lg:grid-cols-12/);
  assert.doesNotMatch(src, /function StatusDetailDrawer/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test tests/status-inspector-and-table.test.mjs`
Expected: FAIL (`StatusInspectorPanel` and `lg:grid-cols-12` not yet in `StatusManagementView.tsx`).

- [ ] **Step 3: Refactor `features/status-events/StatusManagementView.tsx` into CodeXr Master-Detail Split View**

- Header Row: Title `Status Non-Aktif & Inspeksi Layanan` + concise subtitle + solid pill `↻ Cek Ulang Semua` (`refreshAll()`).
- Top 3 Soft Summary Cards (`grid-cols-1 sm:grid-cols-3 gap-4`): `Total Layanan Non-Aktif`, `Berlangsung (Non-Aktif)`, `Aktif Pulih & Pemeliharaan` — each `rounded-[22px] bg-surface shadow-soft p-5`.
- Main Split (`grid-cols-1 lg:grid-cols-12 gap-5 items-start`):
  - **Left Master Card (`lg:col-span-6 rounded-card bg-surface shadow-soft p-5`):**
    - Integrated capsule filter tabs (`Semua`, `Non-Aktif`, `Aktif (Pulih)`, `Pemeliharaan`) + compact search & OPD select pills.
    - Selectable rows (`divide-y divide-hairline`): active selected row receives crisp rounded border (`rounded-2xl bg-surface-muted ring-[1.5px] ring-ink dark:ring-brand`). Each row shows circular OPD monogram (WCAG >= 5:1 fills), `min-w-0 truncate` service name & domain, `font-mono` WIB time, and **max 1** `whitespace-nowrap` soft status pill.
  - **Right Live Inspector Card (`hidden lg:block lg:col-span-6 sticky top-[88px] rounded-card bg-surface shadow-soft p-4`):**
    - Renders `<StatusInspectorPanel eventItem={activeDesktopEvent} onUpdateStatus={handleUpdateStatus} onRecheck={refreshAll} />` where `activeDesktopEvent = filtered.find((e) => e.id === selectedEventId) ?? filtered[0] ?? null` (guaranteed safe when filter narrows or list is empty, showing clean `EmptyState` when `null`!).
  - **Mobile Modal:** Clicking any item on `< lg` sets `mobileModalEventId` opening `<StatusDetailModal />` (so mobile UX is effortless and `core-features-dedup.test.mjs` stays 100% green!).

- [ ] **Step 4: Run tests to verify pass**

Run: `node --experimental-strip-types --test tests/status-inspector-and-table.test.mjs tests/core-features-dedup.test.mjs tests/status-terminology.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add features/status-events/StatusManagementView.tsx tests/status-inspector-and-table.test.mjs
git commit -m "feat(status): rebuild status management into CodeXr master-detail screenshot inspector"
```

---

### Task 7: Secondary Pages Dual-Mode Token Harmonization & Full End-to-End Verification

**Files:**
- Modify: `shared/components/ui/PageHeader.tsx`, `shared/components/ui/EmptyState.tsx`, `shared/components/ui/ScreenshotPreview.tsx`, `shared/components/ui/SidebarBadge.tsx`
- Modify: `features/auth/LoginModal.tsx`
- Modify: `features/applications/UptimeList.tsx`, `features/applications/TopUptimeWidget.tsx`, `features/applications/AddApplicationModal.tsx`
- Modify: `features/opd/OpdSummaryGrid.tsx`, `features/opd/OpdDetailView.tsx`
- Modify: `features/ssl/SslMonitorView.tsx`, `features/response-time/ResponseTimeView.tsx`
- Modify: `features/reports/UptimeReportView.tsx`, `features/reports/DisruptionReportView.tsx`, `features/reports/ExportReportView.tsx`
- Modify: `features/notifications/NotificationsView.tsx`, `features/audit/AuditTrailView.tsx`, `features/users/UserRoleView.tsx`, `features/users/UserFormModal.tsx`, `features/integrations/IntegrationsView.tsx`, `features/settings/SettingsView.tsx`
- Test: `tests/dual-mode-harmonization.test.mjs`

**Interfaces:**
- Consumes: Dual-Mode semantic Tailwind classes from Task 1 (`bg-surface`, `bg-surface-muted`, `border-subtle`, `border-hairline`, `text-ink`, `text-ink-secondary`, `text-ink-muted`, `rounded-card`, `shadow-soft`).
- Produces: Cohesive Light + Dark Mode visual polish across all 14 dashboard routes and login flow without altering any API call, form handler, RBAC check, or export sanitizer.

- [ ] **Step 1: Write failing test ensuring shared UI primitives and LoginModal adopt Dual-Mode surface tokens**

Create `tests/dual-mode-harmonization.test.mjs`:
```js
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("shared UI primitives and LoginModal use Dual-Mode semantic surface tokens", () => {
  for (const file of [
    "shared/components/ui/PageHeader.tsx",
    "shared/components/ui/EmptyState.tsx",
    "shared/components/ui/ScreenshotPreview.tsx",
    "features/auth/LoginModal.tsx",
  ]) {
    const src = fs.readFileSync(file, "utf8");
    assert.match(src, /bg-surface|text-ink/, `${file} must adopt Dual-Mode semantic tokens`);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test tests/dual-mode-harmonization.test.mjs`
Expected: FAIL on shared UI primitives / `LoginModal.tsx`.

- [ ] **Step 3: Harmonize shared UI primitives, `LoginModal`, and secondary feature views to Dual-Mode tokens**

- Replace hardcoded light-only card wrappers (`bg-white border border-slate-200 rounded-xl shadow-sm`) with `bg-surface rounded-card shadow-soft dark:border dark:border-subtle`, muted headers (`bg-slate-50`) with `bg-surface-muted`, primary text (`text-slate-900`/`text-slate-800`) with `text-ink`, secondary (`text-slate-600`/`text-slate-500`) with `text-ink-secondary` / `text-ink-muted`, and inputs (`bg-slate-50 border-slate-200`) with `bg-surface-muted border-subtle text-ink`.
- Add `Display & Ergonomics` card to `features/settings/SettingsView.tsx` exposing live Theme (`Light | Dark | System`) and Layout Mode (`Default | Compact | Focus`) controls mirroring `dashboard-v21-5.png`!
- Keep ALL existing business logic, API hooks, `SuperAdminGuard`, `isExecutive`, `formatWibDateTime`, `fetchMonitoringDefaults`, `bucketKey`, and zero `"Insiden"`/`"Total Downtime"` copy untouched.

- [ ] **Step 4: Run FULL verification suite (unit tests + backend tests + ESLint + production Next.js build)**

Run:
1. `node --experimental-strip-types --test tests/*.test.mjs` -> Expected: 100% PASS (0 fail).
2. `npm --prefix backend test` -> Expected: 100% PASS (0 fail).
3. `npm run lint` -> Expected: 0 ESLint errors/warnings.
4. `npm run build` -> Expected: Clean Next.js production build exit code 0 across all 15 App Router routes.

- [ ] **Step 5: Commit**

```bash
git add shared/components/ui features tests/dual-mode-harmonization.test.mjs
git commit -m "feat(ui): harmonize all secondary routes and modals with CodeXr dual-mode tokens"
```
