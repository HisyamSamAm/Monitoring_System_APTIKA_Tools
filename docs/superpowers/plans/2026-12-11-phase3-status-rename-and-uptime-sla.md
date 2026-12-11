# Phase 3: Status "Aktif & Non-Aktif" Rename, Real-Time Uptime & SLA Reports, and Elimination of Mock Data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task, applying `/ponytail` (`full` mode) discipline: smallest complete diff, real DB data everywhere, delete dead mock modules. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace all "Insiden" terminology and classification with "Aktif & Non-Aktif" across the entire dashboard and reports, rebuild Laporan Uptime Layanan with real-time PostgreSQL SLA calculations (detailed SLA breakdown, complete removal of Total Downtime, and accurate real-time Uptime Terendah), replace all remaining `Math.random()`/fixture views with real DB queries, activate `SettingsView` for 14/30-day screenshot retention, and fix UI/bundle defects.

**Architecture:** Add focused PostgreSQL aggregation endpoints (`backend/src/routes/report.routes.js` & `audit.routes.js`) reading `uptime_daily_summaries`, `monitoring_logs`, `incidents`, and `audit_logs`; expose signed screenshot URLs on status events; refactor all UI labels and status filters consistently to `Aktif` / `Non-Aktif`; rebuild `UptimeReportView` strictly without any Total Downtime metric; and lazy-load inactive dashboard tabs via `next/dynamic`.

**Tech Stack:** Express 5, Prisma 6 (PostgreSQL aggregations), Next.js 14.2.35+ App Router, React 18, TypeScript 5, Tailwind CSS v3, Recharts 3, Node built-in `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-11-monitoring-aptika-refactoring-design.md` (Mandatory Revisions **2a, 3a, 3b, 3c** + Feature Parity Checklist §2 + Builder Decisions #5, #6)

## Global Constraints

- Development and verification run locally on Windows (`Node.js 22+/26 LTS`, `PostgreSQL 18`) first.
- Zero `Math.random()` or synthetic numbers in any report, chart, or OPD detail view; unmeasured apps (`totalChecks === 0`) display `"Belum Diukur"`, never fake `0.00%` or `100.00%`.
- Keep DB table `incidents` and endpoint `/api/incidents` backwards-compatible while normalizing status semantics to `serviceStatus: "ACTIVE" | "INACTIVE"` (`Aktif` / `Non-Aktif`).
- Follow `/ponytail` (`full`): delete unused `lib/data/` mock files and dead UI primitives once replaced; no Tailwind v4 utility classes on Tailwind v3.

## Review Focus

1. **Zero `0.00%` false floor on "Uptime Terendah" (Mandatory 3c):** Apps with `totalChecks === 0` (newly added or never checked yet) and apps in `MAINTENANCE` MUST be excluded from the `Uptime Terendah` card ranking and labeled `"Belum Diukur"` in the table; when all checked apps are 100%, `Uptime Terendah` shows `100.00%` accurately (pinned in Task 1).
2. **Complete removal of "Total Downtime" on Laporan Uptime Layanan (Mandatory 3b):** Neither `UptimeReportView.tsx` (summary cards + table headers + cells) nor the Uptime branch of `ExportReportView.tsx` may render `"Total Downtime"` or `"Downtime"` anywhere (pinned in Task 3).
3. **Zero leftover `"Insiden"` UI copy across dashboard & reports (Mandatory 2a):** Sidebar, page headers, dashboard widget, modal/drawer, status filters, Uptime Report column, Disruption Report, Export Report, and Notifications must all use `"Aktif"` / `"Non-Aktif"` consistently, while still mapping legacy DB rows with `status: "active"` or `"open"` into `"Non-Aktif"` (pinned in Task 2).
4. **Case-insensitive dynamic OPD filters across all views:** Dropdowns in Status Aktif & Non-Aktif, Response Time, Laporan Uptime, and Ekspor must load real departments from the database (46 OPDs, not 8 static `initialOpdSummaries`) and match `opdCode` case-insensitively so selecting any OPD returns real rows (pinned in Tasks 2, 3, 4).
5. **Real 30-day Response Time (`24h` raw vs `7d/30d` rolled-up `maxResponseMs`/`p95ResponseMs`):** Switching time range on `ResponseTimeView` must query `monitoring_logs` for `24h` and `uptime_daily_summaries` for `7d`/`30d` without NaN or empty-array crashes when an app has no checks yet (pinned in Task 4).

---

## File Structure

- **Backend Reports & Audit API:**
  - Create: `backend/src/routes/report.routes.js` (`GET /api/reports/uptime`, `GET /api/reports/response-time`, `GET /api/reports/disruptions`, `GET /api/reports/trend`)
  - Create: `backend/src/routes/audit.routes.js` (`GET /api/audit-logs`, Super Admin only) + helper `recordAuditLog(prisma, { userId, action, target, details })`
  - Modify: `backend/src/controllers/incidentController.js` (return canonical `serviceStatus: "ACTIVE" | "INACTIVE"`, normalize legacy `"active"`→`"open"`, attach short-lived signed `screenshotUrl` from latest `Screenshot` row, record audit logs on status changes)
  - Modify: `backend/src/controllers/application.controller.js` (attach real 30-day `uptimePercent`, `history30d`, `lastLatencyMs`, `lastStatusCode`, `isWafProtected`, `intervalSeconds`, `slaTargetPercent`, `latestScreenshotUrl`; record audit logs on create/update/delete)
  - Modify: `backend/src/app.js` (mount `/api/reports` & `/api/audit-logs`)
- **Frontend Status Rename ("Insiden" → "Aktif & Non-Aktif"):**
  - Modify: `components/dashboard/MonitoringSidebar.tsx` (rename menu `"Manajemen Insiden"` → `"Status Aktif & Non-Aktif"`, `"Laporan Gangguan"` → `"Laporan Non-Aktif"`, dynamic OPD count badge, add `"Pengaturan"` tab for Super Admin, pass live `unreadCount`)
  - Modify: `app/page.tsx` (rename all headers/tags/subtitles, fix `StatusCard` `subLabel` prop, wire `"Lihat Semua"` callback to `DashboardIncidentList`, lazy-load tabs via `next/dynamic`)
  - Modify: `components/dashboard/StatusCard.tsx` (fix numeric formatting & invalid Tailwind classes)
  - Modify: `components/dashboard/IncidentTable.tsx` (rename widget & labels to Aktif / Non-Aktif, wire `onViewAll` prop, delete dead `IncidentTable` export lines 236–384)
  - Modify: `components/dashboard/IncidentDetailModal.tsx` (rename labels, remove hardcoded Aug–Sep 2026 `last7DaysData`, enforce RBAC on note/resolve controls, show signed screenshot)
  - Modify: `components/incidents/IncidentManagementView.tsx` (rename all labels & tabs to `Semua Status` / `Non-Aktif` / `Aktif (Pulih)` / `Pemeliharaan`, fix `"active"` normalization, fix optimistic `duration` bug, dynamic OPD dropdown, enforce OPD-scoped RBAC on notes & status toggle)
- **Frontend Reports, Real Data & Settings:**
  - Modify: `components/reports/UptimeReportView.tsx` (Revisions **3a, 3b, 3c**: real `/api/reports/uptime`, SLA info panel + `Selisih SLA` + `Frekuensi Non-Aktif` + row detail, **remove Total Downtime card & column**, accurate real-time `Uptime Terendah`, dynamic OPD filter)
  - Modify: `components/responsetime/ResponseTimeView.tsx` (real `/api/reports/response-time`, memoized `selectedApps`, dynamic OPD filter)
  - Modify: `components/reports/DisruptionReportView.tsx` (real `/api/reports/disruptions`, rename to Status Non-Aktif, remove `+ 80` fake count)
  - Modify: `components/reports/ExportReportView.tsx` (real data export from `/api/reports/*`, remove Total Downtime from Uptime export, rename Insiden → Status Non-Aktif)
  - Modify: `components/dashboard/StatusTrendChart.tsx` (real `/api/reports/trend`, fix 3 `useMemo` ESLint warnings!)
  - Modify: `components/audit/AuditTrailView.tsx` (real `/api/audit-logs`, replace rotated `Search` close icon with `X`)
  - Modify: `components/dashboard/SettingsView.tsx` (wire to real `GET/PUT /api/settings/retention` for **14 Hari / 30 Hari** screenshot auto-cleanup + default interval + default SLA; remove fake Telegram/Email toggles)
  - Modify: `components/dashboard/OpdSummaryGrid.tsx` (null-safe `department`, `noopener,noreferrer`), `app/opd/[id]/page.tsx` (real DB metrics & screenshots, replace `window.close()` fallback with `router.push("/")`)
  - Delete dead mock/unused files: `lib/data/applications.ts`, `lib/data/exports.ts`, `lib/data/reports.ts`, `lib/data/response-time.ts`, `lib/data/incidents.ts`, `lib/data/notifications.ts`, `lib/data/audit.ts`, `components/ui/Modal.tsx`, `components/ui/PageHeader.tsx`, `components/ui/PageEyebrow.tsx`, `components/ui/StatusBadge.tsx`

---

### Task 1: Real-Time Uptime & SLA Aggregation API + Other Report & Audit Endpoints (Mandatory Revisions 3a, 3b, 3c)

**Files:**
- Create: `backend/src/routes/report.routes.js`
- Create: `backend/src/routes/audit.routes.js`
- Modify: `backend/src/app.js`, `backend/src/controllers/application.controller.js`, `backend/src/controllers/incidentController.js`
- Test: `backend/test/reports.test.js`

**Interfaces:**
- Consumes: `authenticateToken`, `authorizeRoles`, `signScreenshotUrl`, `prisma` singleton
- Produces:
  - `calculateSlaMetrics({ totalChecks, successfulChecks, slaTargetPercent }) -> { uptimePercent: number | null, slaTargetPercent: number, slaDeltaPercent: number | null, slaStatus: "compliant" | "at_risk" | "breached" | "unmeasured" }`
  - `GET /api/reports/uptime?days=30&opd=&slaStatus=&search=` returns:
    ```json
    {
      "periodDays": 30,
      "generatedAt": "ISO",
      "summary": {
        "avgUptimePercent": 99.62,
        "compliantCount": 310,
        "atRiskCount": 8,
        "breachedCount": 4,
        "unmeasuredCount": 7,
        "totalMonitored": 329,
        "lowestUptime": { "appId": 12, "appName": "...", "opdCode": "disdik", "uptimePercent": 94.12, "successfulChecks": 160, "totalChecks": 170 }
      },
      "slaPolicy": { "defaultTargetPercent": 99.5, "atRiskMarginPercent": 0.5, "formula": "(Cek Berhasil / Total Cek) × 100%" },
      "items": [
        { "id": 1, "appName": "...", "opdCode": "disdik", "opdName": "...", "serviceStatus": "ACTIVE", "isWafProtected": false, "uptimePercent": 99.85, "successfulChecks": 669, "totalChecks": 670, "slaTargetPercent": 99.5, "slaDeltaPercent": 0.35, "slaStatus": "compliant", "inactiveEventCount": 0, "lastCheckedAt": "ISO" }
      ]
    }
    ```
    *(Notice: **ZERO** `totalDowntime` field anywhere in response!)*
  - `GET /api/reports/response-time?range=24h|7d|30d&opd=` (returns real series from `monitoring_logs` for `24h` and `uptime_daily_summaries` `avgResponseMs`/`maxResponseMs`/`p95ResponseMs` for `7d`/`30d`)
  - `GET /api/reports/disruptions?months=6` (returns real monthly Non-Aktif counts, cause breakdown, and historical resolved/active rows from `incidents` — zero random/inflated `+80` data)
  - `GET /api/reports/trend?days=7|30` (returns real daily active/warning/inactive counts from `uptime_daily_summaries`)
  - `GET /api/audit-logs` (`super_admin` only) + `recordAuditLog(prisma, entry)` wired into app/user/incident/settings mutations.

- [ ] **Step 1: Write failing tests in `backend/test/reports.test.js`**

Assert:
1. `calculateSlaMetrics({ totalChecks: 0, successfulChecks: 0, slaTargetPercent: 99.5 })` returns `{ uptimePercent: null, slaDeltaPercent: null, slaStatus: "unmeasured" }`.
2. `calculateSlaMetrics({ totalChecks: 1000, successfulChecks: 997, slaTargetPercent: 99.5 })` returns `{ uptimePercent: 99.7, slaDeltaPercent: 0.2, slaStatus: "compliant" }`.
3. `calculateSlaMetrics({ totalChecks: 1000, successfulChecks: 992, slaTargetPercent: 99.5 })` returns `{ uptimePercent: 99.2, slaDeltaPercent: -0.3, slaStatus: "at_risk" }`.
4. `calculateSlaMetrics({ totalChecks: 1000, successfulChecks: 985, slaTargetPercent: 99.5 })` returns `{ uptimePercent: 98.5, slaDeltaPercent: -1.0, slaStatus: "breached" }`.
5. `GET /api/reports/uptime` excludes unmeasured apps (`totalChecks: 0`) and `MAINTENANCE` apps from `summary.lowestUptime`, never returns `0.00%` for an unchecked app, matches `opd=DISDIK` case-insensitively against `disdik`, and contains NO `totalDowntime` property.
6. `GET /api/reports/response-time?range=7d` returns real `avgMs`, `maxMs`, `p95Ms` from `uptime_daily_summaries`.
7. `GET /api/audit-logs` returns `403` for `operator`/`executive` and `200` for `super_admin`.

- [ ] **Step 2: Run test to verify it fails**

Run: `Push-Location backend; npm test -- --test-name-pattern="reports"; Pop-Location`
Expected: FAIL.

- [ ] **Step 3: Implement `report.routes.js`, `audit.routes.js`, and enrich `application`/`incident` controllers**

Implement real PostgreSQL queries using `prisma` singleton; update `incidentController.js` to return `serviceStatus: status === "resolved" ? "ACTIVE" : "INACTIVE"` and signed latest `screenshotUrl`; update `application.controller.js` to include real 30-day `uptimePercent` and `history30d` (from `uptime_daily_summaries`); mount routes in `backend/src/app.js`.

- [ ] **Step 4: Run backend tests**

Run: `Push-Location backend; npm test; Pop-Location`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```powershell
git add backend/src/routes/report.routes.js backend/src/routes/audit.routes.js backend/src/controllers backend/src/app.js backend/test/reports.test.js
git commit -m "feat(reports): add real-time PostgreSQL Uptime/SLA, Response Time, Disruption, Trend, and Audit Log APIs"
```

---

### Task 2: Rename "Insiden" → Status "Aktif & Non-Aktif" Across All Dashboard & Status Views (Mandatory Revision 2a)

**Files:**
- Modify: `components/dashboard/MonitoringSidebar.tsx`, `app/page.tsx`, `components/dashboard/StatusCard.tsx`, `components/dashboard/IncidentTable.tsx`, `components/dashboard/IncidentDetailModal.tsx`, `components/incidents/IncidentManagementView.tsx`, `components/notifications/NotificationsView.tsx`, `components/dashboard/MonitoringHeader.tsx`
- Test: `tests/status-terminology.test.mjs`

**Interfaces:**
- Consumes: `useMonitoringData()` (`lib/monitoring-store.tsx`), `apiFetch` (`lib/api-client.ts`), `useAuth` (`lib/auth-context.tsx`)
- Produces:
  - Pure status mapper `normalizeServiceEventStatus(rawStatus: string) -> "inactive" | "active" | "maintenance"` (`"open"`, `"active"`, `"investigating"` → `"inactive"` [Non-Aktif]; `"resolved"`, `"selesai"` → `"active"` [Aktif/Pulih]; `"suppressed"`, `"maintenance"` → `"maintenance"`)
  - Consistent UI labels everywhere:
    - Sidebar: `"Status Aktif & Non-Aktif"` (replaces `"Manajemen Insiden"`), `"Laporan Non-Aktif"` (replaces `"Laporan Gangguan"`), dynamic OPD count badge (replaces hardcoded `"8 OPD"`), `"Pengaturan"` visible to Super Admin
    - Dashboard KPI cards: `"Total Aplikasi"`, `"Aktif (Online)"`, `"Peringatan (Warning)"`, `"Non-Aktif (Offline)"`, `"Pemeliharaan"` — fixing `subtext` → `subLabel` so all 5 card subtitles render!
    - Dashboard table: `"Status Layanan Non-Aktif Terbaru"` with working `"Lihat Semua Status Aktif & Non-Aktif →"` button
    - Management tabs: `"Semua Status"`, `"Non-Aktif"`, `"Aktif (Pulih)"`, `"Pemeliharaan"` with dynamic DB OPD filter (case-insensitive)

- [ ] **Step 1: Write failing test `tests/status-terminology.test.mjs`**

Assert:
1. `normalizeServiceEventStatus` maps `"open"`, `"active"`, `"investigating"` to `"inactive"` (`Non-Aktif`), `"resolved"` to `"active"` (`Aktif`), and `"suppressed"` to `"maintenance"`.
2. Static source scan over `app/page.tsx`, `components/dashboard/MonitoringSidebar.tsx`, `components/dashboard/IncidentTable.tsx`, `components/dashboard/IncidentDetailModal.tsx`, `components/incidents/IncidentManagementView.tsx`, and `components/notifications/NotificationsView.tsx` confirms zero user-visible Indonesian `"Insiden"` / `"insiden"` strings remain in rendered JSX copy (Task 3 and Task 4 extend this list to report views).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/status-terminology.test.mjs`
Expected: FAIL (existing components still contain `"Manajemen Insiden"`, `"Jumlah Insiden"`, etc.).

- [ ] **Step 3: Refactor terminology, fix `StatusCard`, OPD filters, RBAC, and dead controls**

1. Update all listed components with `"Aktif"` / `"Non-Aktif"` copy and `normalizeServiceEventStatus`.
2. Fix `StatusCard.tsx` (`subLabel` + numeric formatting), wire `onViewAll={() => setActiveTab("incidents")}` into `DashboardIncidentList`, delete dead duplicate `IncidentTable` export (lines 236–384), remove hardcoded `last7DaysData` from `IncidentDetailModal.tsx`, and fix optimistic `duration: "Selesai"` bug in `IncidentManagementView.tsx`.
3. Enforce `canEditIncidents(item.opdCode)` on both `IncidentDetailModal` and `IncidentManagementView` drawer.
4. Wire `MonitoringHeader.tsx` notification popover to `useMonitoringData().notifications` and fix `"Tandai Semua Dibaca"` to call `PATCH /api/notifications/all/read`.

- [ ] **Step 4: Verify tests, TypeScript & lint**

Run: `node --test tests/status-terminology.test.mjs; npx tsc --noEmit; npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add app/page.tsx components/dashboard components/incidents components/notifications tests/status-terminology.test.mjs
git commit -m "feat(ui): rename Insiden to Status Aktif & Non-Aktif across dashboard and fix status/OPD bugs"
```

---

### Task 3: Rebuild Halaman Laporan Uptime & SLA (Mandatory Revisions 3a, 3b, 3c)

**Files:**
- Modify: `components/reports/UptimeReportView.tsx`
- Test: `tests/uptime-report-sla.test.mjs`

**Interfaces:**
- Consumes: `GET /api/reports/uptime` via `apiFetch`
- Produces:
  - 4 Summary Cards (ZERO Total Downtime!):
    1. `Rata-rata Uptime Global` (`xx.xx%` dari layanan terukur)
    2. `Layanan Sesuai SLA` (`N` layanan ≥ target SLA)
    3. `Layanan Melewati SLA` (`N` layanan di bawah batas SLA, subteks jumlah mendekati batas)
    4. `Uptime Terendah` (real-time dari `summary.lowestUptime` — menampilkan `%`, nama aplikasi, OPD, dan rasio `sukses/total cek`; atau `Belum Ada Data` bila 0 layanan terukur, **tidak pernah `0.00%` palsu**)
  - Collapsible **Detail Informasi SLA** panel explaining Target SLA (`99.50%`), Rumus (`(Cek Berhasil / Total Cek) × 100%`), and threshold badges (`Sesuai SLA`, `Mendekati Batas`, `Melewati SLA`, `Belum Diukur`).
  - Table columns (**NO `Total Downtime` column**): `Aplikasi`, `Perangkat Daerah`, `Uptime Aktual (%)`, `Target SLA`, `Selisih SLA`, `Frekuensi Non-Aktif`, `Status SLA` (with expandable row calculation breakdown).
  - Period selector (`7 Hari`, `30 Hari`, `90 Hari`), dynamic DB OPD dropdown, SLA filter tabs, search, manual refresh + 30s auto-refresh + WIB last-updated timestamp.

- [ ] **Step 1: Write failing test `tests/uptime-report-sla.test.mjs`**

Assert:
1. Pure formatter helper `formatSlaDelta(+0.35) === "+0.35%"`, `formatSlaDelta(-1.2) === "-1.20%"`, `formatSlaDelta(null) === "-"`.
2. Source check on `components/reports/UptimeReportView.tsx` asserts:
   - ZERO occurrences of `Total Downtime`, `totalDowntime`, `formatDowntime`, `Math.random()`, or user-visible `"Insiden"` (also add `components/reports/UptimeReportView.tsx` to `tests/status-terminology.test.mjs`).
   - Contains `Selisih SLA`, `Target SLA`, `Sesuai SLA`, `Melewati SLA`, `Frekuensi Non-Aktif`, `Uptime Terendah`, and fetches `/api/reports/uptime`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/uptime-report-sla.test.mjs`
Expected: FAIL (`UptimeReportView.tsx` still has `Total Downtime` and `Math.random()`).

- [ ] **Step 3: Implement refactored `components/reports/UptimeReportView.tsx`**

Replace all `Math.random()` calculations with live `apiFetch("/api/reports/uptime?days=...")`, remove `Total Downtime` summary card, table column, and `formatDowntime`, add the SLA detail panel & `Selisih SLA` column + expandable calculation details, and wire real-time `Uptime Terendah` + dynamic OPD filter.

- [ ] **Step 4: Run verification**

Run: `node --test tests/uptime-report-sla.test.mjs; npx tsc --noEmit; npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add components/reports/UptimeReportView.tsx tests/uptime-report-sla.test.mjs
git commit -m "feat(reports): rebuild Uptime & SLA report with real-time SLA details, accurate lowest uptime, and no Total Downtime"
```

---

### Task 4: Wire Real DB Data to Remaining Views, Activate Settings (14/30-Day Retention), and Clean Dead Code & Bundle

**Files:**
- Modify: `components/responsetime/ResponseTimeView.tsx`, `components/reports/DisruptionReportView.tsx`, `components/reports/ExportReportView.tsx`, `components/dashboard/StatusTrendChart.tsx`, `components/audit/AuditTrailView.tsx`, `components/dashboard/SettingsView.tsx`, `components/dashboard/OpdSummaryGrid.tsx`, `app/opd/[id]/page.tsx`, `components/users/UserRoleView.tsx`, `app/page.tsx`
- Delete: `lib/data/applications.ts`, `lib/data/exports.ts`, `lib/data/reports.ts`, `lib/data/response-time.ts`, `lib/data/incidents.ts`, `lib/data/notifications.ts`, `lib/data/audit.ts`, `components/ui/Modal.tsx`, `components/ui/PageHeader.tsx`, `components/ui/PageEyebrow.tsx`, `components/ui/StatusBadge.tsx`

**Interfaces:**
- Consumes: `GET /api/reports/response-time`, `GET /api/reports/disruptions`, `GET /api/reports/trend`, `GET /api/audit-logs`, `GET/PUT /api/settings/retention`, `GET /api/roles`, `PATCH /api/users/:id`
- Produces: Zero mock/random data anywhere in frontend; Super Admin `SettingsView` persisting **Retensi Auto-Cleanup Screenshot (`14 Hari` / `30 Hari`)**; code-split dashboard tabs via `next/dynamic`; 0 ESLint warnings; clean Tailwind v3 classes.

- [ ] **Step 1: Wire real API endpoints into `ResponseTimeView`, `DisruptionReportView`, `ExportReportView`, `StatusTrendChart`, `AuditTrailView`, `app/opd/[id]/page.tsx`, and `UserRoleView`**

- Replace all `Math.random()` / fixture arrays with `apiFetch` calls, and extend `tests/status-terminology.test.mjs` to cover `components/reports/DisruptionReportView.tsx` and `components/reports/ExportReportView.tsx`.
- In `ExportReportView.tsx`: export real rows from `/api/reports/uptime` (without Total Downtime!), `/api/reports/disruptions` (Aktif/Non-Aktif copy), and SSL list using `escapeHtml`/`sanitizeCsvCell`.
- In `StatusTrendChart.tsx`: load `/api/reports/trend?days=7|30` and fix the 3 `react-hooks/exhaustive-deps` warnings.
- In `SettingsView.tsx`: add radio selector for **Auto-Cleanup Screenshot (`14 Hari / 2 Minggu` vs `30 Hari / 1 Bulan`)**, **Default Interval Pengecekan (detik)**, **Default Target SLA (%)**, and **Retensi Log Mentah (jam)** persisted via `GET/PUT /api/settings/retention`; remove unbacked Telegram/Email mock toggles.
- In `UserRoleView.tsx`: wire working `GET /api/roles` and `PATCH /api/users/:id` + require password input on user creation.
- In `OpdSummaryGrid.tsx` & `app/opd/[id]/page.tsx`: guard null `department`, add `noopener,noreferrer` to `window.open`, replace `window.close()` with safe navigation fallback `router.push("/")`, load real screenshots & 30-day bars.

- [ ] **Step 2: Lazy-load non-default dashboard tabs (`next/dynamic`), clean Tailwind v4 classes, and delete dead mock/UI files**

- Wrap the 13 non-dashboard tab views in `app/page.tsx` with `dynamic(() => import(...), { ssr: false })` to reduce `/` First Load JS.
- Replace invalid Tailwind v4 classes (`shadow-2xs`, `shadow-xs`, `backdrop-blur-xs`, `rounded-xs`, `h-4.5 w-4.5`, `animate-in`) with valid Tailwind v3 equivalents (`shadow-sm`, `backdrop-blur-sm`, `rounded-sm`, `h-4 w-4`).
- Delete the 11 unused mock/UI files listed in File Structure after confirming zero remaining imports via `Select-String`.

- [ ] **Step 3: Run full Phase 3 verification gate**

Run:
```powershell
node --test tests/*.test.mjs
npx tsc --noEmit
npm run lint
npm run build
Push-Location backend; npm test; Pop-Location
```
Expected: All tests PASS, `tsc` exit `0`, **`lint` exits `0` with 0 warnings**, `next build` exits `0` with reduced First Load JS on `/`.

- [ ] **Step 4: Commit**

```powershell
git add -A
git commit -m "feat(frontend): replace all mock reports with real DB data, wire retention settings, and remove dead code"
```
