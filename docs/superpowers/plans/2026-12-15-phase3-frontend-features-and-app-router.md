# Phase 3: Frontend Feature-Based Architecture, Next.js App Router Migration & Lean Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menata ulang seluruh Frontend ke pola **Feature-Based (`features/<domain>/` + `shared/`)**, memigrasikan 14 menu SPA `app/page.tsx` menjadi URL route Next.js App Router asli di bawah `app/(dashboard)/`, menghilangkan seluruh duplikasi (status event mapper, modal detail, kalkulasi SSL), memperbaiki bug WIB/RBAC UI/fallback screenshot 404, serta menghapus ~1.200 baris dead code tanpa merombak gaya visual UI (persiapan bersih untuk Tahap 2 Redesign UI).

**Architecture:** `app/layout.tsx` membungkus `AuthProvider` + `AuthGuard`. Route Group `app/(dashboard)/layout.tsx` membungkus `MonitoringDataProvider` dan `DashboardShell` (`MonitoringSidebar` berbasis `<Link>` + `usePathname()`, `MonitoringHeader` berbasis `useRouter()`), sehingga seluruh 15 halaman route berbagi satu shell dan satu loop polling 15 detik tanpa re-mount saat berpindah halaman. Setiap domain fitur mengolokasikan komponen UI, `api.ts`, `mapper.ts`, dan `types.ts` di `features/<domain>/`.

**Tech Stack:** Next.js `14.2.35` (App Router), React `18.3`, TypeScript `5.5` (`strict: true`, `@/* -> ./*`), Tailwind CSS v3, Recharts `3`, `lucide-react`, `node:test` (`tests/*.test.mjs`).

**Spec:** [2026-12-15-architecture-clean-code-refactoring-design.md](../specs/2026-12-15-architecture-clean-code-refactoring-design.md)

## Global Constraints

- Prasyarat: Phase 1 & Phase 2 selesai (endpoint `GET /api/departments`, `GET /api/applications?opd=<code>`, `GET /api/roles` dengan `scopeDescription`, dan `targetUrl: "/status"` pada notifikasi sudah aktif).
- **Tanpa Redesign Visual:** Pertahankan tampilan visual/styling Tailwind v3 eksisting (jangan buang waktu memoles warna/layout baru — fokus struktur, pemisahan logic dari UI, dan perbaikan bug).
- **0 dependency baru** di root `package.json`.
- **Aturan Ketergantungan Searah:** `shared/` **dilarang** mengimpor dari `features/`. `app/**/page.tsx` harus tipis (`<= 25` baris), hanya merender `PageHeader` + View dari `features/` (dan `SuperAdminGuard` bila halaman khusus Super Admin).
- **Seluruh label bisnis tetap "Aktif & Non-Aktif"** dan **0 "Total Downtime"** di Laporan Uptime & Ekspor (uji regresi `tests/*.test.mjs` wajib tetap hijau).

## Review Focus

- **Timezone WIB independen dari browser:** `formatWibDateTime` dan `formatWibClock` di `shared/lib/date.ts` wajib selalu memakai `timeZone: "Asia/Jakarta"` sehingga hasil tidak berubah meski OS/browser berada di UTC/WITA/WIT (diuji di Task 1).
- **Zero 404 fallback `/screenshots/...` & reset state error gambar:** `ScreenshotPreview` tidak boleh menyusun path `/screenshots/<opd>/<name>.webp` dan wajib mereset state `failed` ketika prop `src` berubah ke URL valid baru (diuji di Task 1 & Task 5).
- **Role `executive` tidak boleh melihat tombol mutasi notifikasi & role non-`super_admin` terblokir bersih di URL admin:** `/users`, `/integrations`, `/audit-trail`, dan `/settings` menampilkan pesan akses terbatas yang sopan melalui `SuperAdminGuard` alih-alih memicu rentetan request `403` (diuji di Task 2 & Task 4).
- **Modal Tambah Aplikasi, Ekspor, dan `/opd/[code]` tidak menarik payload penuh 325 aplikasi sia-sia:** Modal & Ekspor mengambil daftar OPD dari `MonitoringDataProvider.departments` / `GET /api/departments`, dan `/opd/[code]` memanggil `GET /api/applications?opd=<code>` (diuji di Task 3 & Task 4).
- **Zero dead code & batas layer terjaga:** Tidak ada sisa `lib/dashboard-data.ts`, `lib/api.ts`, `lib/screenshot-archive.ts`, `lib/types/`, `components/`, atau import dari `shared/` ke `features/` (diuji di Task 5).

---

### Task 1: Bangun Fondasi `shared/` (`shared/lib/`, `shared/types/`, `shared/components/ui/`) & `features/auth/`

**Files:**
- Create:
  - `shared/types/common.ts` (`ServiceStatus`, `StatusKey`, `StatusMetric`, `DepartmentOption`)
  - `shared/lib/api-client.ts` (pindahkan dari `lib/api-client.ts`)
  - `shared/lib/utils.ts` (pindahkan dari `lib/utils.ts`)
  - `shared/lib/date.ts` (`formatWibDateTime(input)`, `formatWibClock(date)`)
  - `shared/lib/role-utils.ts` (pindahkan dari `lib/role-utils.ts`)
  - `shared/lib/auth-context.tsx` (pindahkan dari `lib/auth-context.tsx`)
  - `shared/lib/monitoring-helpers.ts` (pindahkan dari `lib/monitoring-helpers.ts`)
  - `shared/lib/monitoring-store.tsx` (pindahkan dari `lib/monitoring-store.tsx` + expose `departments: DepartmentOption[]` yang diderivasi dari `applications` atau di-fetch dari `GET /api/departments` sehingga semua modal/dropdown berbagi 1 daftar OPD!)
  - `shared/components/ui/EmptyState.tsx`
  - `shared/components/ui/SidebarBadge.tsx`
  - `shared/components/ui/PageHeader.tsx` (ekstrak dari `app/page.tsx:L65-85`)
  - `shared/components/ui/ScreenshotPreview.tsx` (pengganti `IncidentScreenshotArchive.tsx` + `useEffect(() => setFailed(false), [src])` agar reset saat `src` berubah!)
  - `features/auth/AuthGuard.tsx`
  - `features/auth/SuperAdminGuard.tsx`
  - `features/auth/LoginModal.tsx`
- Modify: `app/layout.tsx` (impor `AuthProvider` dari `@/shared/lib/auth-context` dan `AuthGuard` dari `@/features/auth/AuthGuard`)
- Test: `tests/shared-date-and-preview.test.mjs`

**Interfaces:**
- Consumes: `GET /api/auth/me`, `POST /api/auth/login`, `GET /api/applications`, `GET /api/incidents`, `GET /api/notifications`, `PATCH /api/notifications/:id/read`
- Produces:
  - `shared/lib/date.ts`: `formatWibDateTime(input: string | Date | null | undefined) -> string`, `formatWibClock(date: Date) -> string` (selalu `timeZone: "Asia/Jakarta"` + `" WIB"`)
  - `shared/lib/monitoring-store.tsx`: `useMonitoringData()` menambahkan `departments: DepartmentOption[]` (`Array<{ code: string; name: string }>`, terurut `name asc`)
  - `shared/components/ui/ScreenshotPreview.tsx`: `<ScreenshotPreview src?: string | null />`
  - `shared/components/ui/PageHeader.tsx`: `<PageHeader title: string; subtitle: string; icon?: React.ElementType; tag?: string />`
  - `features/auth/SuperAdminGuard.tsx`: `<SuperAdminGuard>{children}</SuperAdminGuard>` (menampilkan kartu "Akses Terbatas — Khusus Super Admin APTIKA" beserta tautan `<Link href="/">Kembali ke Dashboard</Link>` jika `!isSuperAdmin`)

- [ ] **Step 1: Inventarisasi seluruh file test frontend di `tests/`**

Run: `Get-ChildItem tests -Name` (PowerShell) atau `ls tests`
Expected: Daftar lengkap seluruh file `tests/*.test.mjs` agar seluruh path scan tetap sinkron hingga Task 5.

- [ ] **Step 2: Write the failing test `tests/shared-date-and-preview.test.mjs`**

```js
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("shared/lib/date.ts enforces Asia/Jakarta timezone", () => {
  const src = fs.readFileSync("shared/lib/date.ts", "utf8");
  assert.match(src, /timeZone:\s*["']Asia\/Jakarta["']/);
  assert.match(src, /export function formatWibDateTime/);
  assert.match(src, /export function formatWibClock/);
});

test("shared/components/ui/ScreenshotPreview.tsx resets failed state when src changes", () => {
  const src = fs.readFileSync("shared/components/ui/ScreenshotPreview.tsx", "utf8");
  assert.match(src, /useEffect\(\(\)\s*=>\s*\{[\s\S]*setFailed\(false\)/);
  assert.doesNotMatch(src, /\/screenshots\//);
});

test("features/auth/SuperAdminGuard.tsx guards non-super-admin users", () => {
  const src = fs.readFileSync("features/auth/SuperAdminGuard.tsx", "utf8");
  assert.match(src, /isSuperAdmin/);
  assert.match(src, /href="\/"/);
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `node --test tests/shared-date-and-preview.test.mjs`
Expected: FAIL (`ENOENT: no such file or directory, open 'shared/lib/date.ts'`).

- [ ] **Step 4: Implement `shared/` foundation and `features/auth/`, update `app/layout.tsx`**

- Buat seluruh file `shared/` dan `features/auth/` sesuai blok **Interfaces** (jangan dulu hapus file lama di `lib/` & `components/` sampai Task 5 agar setiap commit selalu lolos `tsc --noEmit`!).
- Perbarui `app/layout.tsx` untuk memakai `AuthProvider` (`@/shared/lib/auth-context`) dan `AuthGuard` (`@/features/auth/AuthGuard`).

- [ ] **Step 5: Verify tests, TypeScript, and lint**

Run: `node --test tests/shared-date-and-preview.test.mjs; npx tsc --noEmit; npm run lint`
Expected: PASS (0 TS errors, 0 lint warnings).

- [ ] **Step 6: Commit**

```bash
git add shared features/auth app/layout.tsx tests/shared-date-and-preview.test.mjs
git commit -m "refactor(frontend): establish shared foundation, WIB date helper, and auth guards"
```

---

### Task 2: Bangun `shared/components/layout/` (App Router Navigation) & `app/(dashboard)/layout.tsx`

**Files:**
- Create:
  - `shared/components/layout/MonitoringSidebar.tsx` (navigasi `<Link href="...">` + `usePathname()`, rute lengkap 14 menu, gunakan `computeSslInfo` atau kalkulasi SSL bersama)
  - `shared/components/layout/MonitoringHeader.tsx` (gunakan `formatWibClock`, `useRouter().push(...)`, sembunyikan aksi `"Tandai Dibaca"` untuk `isExecutive`, hapus kelas `animate-fade-in` tak terdefinisi, petakan `targetUrl === "incidents"` -> `"/status"`)
  - `shared/components/layout/DashboardShell.tsx` (membungkus `MonitoringSidebar`, `MonitoringHeader`, `<main>`, `<footer>` — **tanpa** mengimpor `features/`)
  - `app/(dashboard)/layout.tsx` (membungkus `MonitoringDataProvider` + `DashboardShell` + `<LoginModal />` dari `@/features/auth/LoginModal`)
- Test: `tests/layout-navigation-and-rbac.test.mjs`

**Interfaces:**
- Consumes: `next/link`, `next/navigation` (`usePathname`, `useRouter`), `@/shared/lib/auth-context`, `@/shared/lib/monitoring-store`, `@/shared/lib/date`, `@/shared/components/ui/SidebarBadge`
- Produces:
  - Daftar URL resmi Sidebar:
    - `/` (`Dashboard`)
    - `/applications` (`Daftar Aplikasi & Uptime`)
    - `/status` (`Status Aktif & Non-Aktif`)
    - `/ssl` (`SSL Certificate`)
    - `/response-time` (`Response Time`)
    - `/opd` (`Dashboard OPD`)
    - `/reports/uptime` (`Laporan Uptime`)
    - `/reports/disruptions` (`Laporan Non-Aktif`)
    - `/reports/export` (`Ekspor Laporan`)
    - `/notifications` (`Notifikasi`)
    - Super Admin only: `/users`, `/integrations`, `/audit-trail`, `/settings`

- [ ] **Step 1: Write the failing test `tests/layout-navigation-and-rbac.test.mjs`**

```js
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("MonitoringSidebar uses Next.js Link + usePathname with all 14 clean routes", () => {
  const src = fs.readFileSync("shared/components/layout/MonitoringSidebar.tsx", "utf8");
  assert.match(src, /from ["']next\/link["']/);
  assert.match(src, /usePathname/);
  for (const href of [
    '"/"',
    '"/applications"',
    '"/status"',
    '"/ssl"',
    '"/response-time"',
    '"/opd"',
    '"/reports/uptime"',
    '"/reports/disruptions"',
    '"/reports/export"',
    '"/notifications"',
    '"/users"',
    '"/integrations"',
    '"/audit-trail"',
    '"/settings"',
  ]) {
    assert.equal(src.includes(href), true, `Missing route ${href} in MonitoringSidebar`);
  }
});

test("MonitoringHeader hides mark-read actions for executive, uses WIB helper, and has no animate-fade-in", () => {
  const src = fs.readFileSync("shared/components/layout/MonitoringHeader.tsx", "utf8");
  assert.match(src, /formatWibClock/);
  assert.match(src, /isExecutive/);
  assert.doesNotMatch(src, /animate-fade-in/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/layout-navigation-and-rbac.test.mjs`
Expected: FAIL (`ENOENT: shared/components/layout/MonitoringSidebar.tsx`).

- [ ] **Step 3: Implement `DashboardShell`, `MonitoringSidebar`, `MonitoringHeader`, and `app/(dashboard)/layout.tsx`**

- Implementasikan ketiga komponen layout dan `app/(dashboard)/layout.tsx`.
- Pastikan `MonitoringSidebar` menandai item aktif bila `pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href + "/"))` (sehingga saat berada di `/opd/diskominfo`, menu `Dashboard OPD` tetap aktif!).
- Catatan: Jangan hapus `app/page.tsx` dulu sampai Task 3 membuat `app/(dashboard)/page.tsx` (Next.js tidak mengizinkan `app/page.tsx` dan `app/(dashboard)/page.tsx` eksis bersamaan untuk `/`).

- [ ] **Step 4: Verify tests, TypeScript, and lint**

Run: `node --test tests/layout-navigation-and-rbac.test.mjs; npx tsc --noEmit; npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/components/layout app/(dashboard)/layout.tsx tests/layout-navigation-and-rbac.test.mjs
git commit -m "refactor(frontend): add App Router DashboardShell, Link-based Sidebar, and WIB Header"
```

---

### Task 3: Migrasi Fitur Monitoring Inti (`dashboard`, `applications`, `status-events`, `opd`, `ssl`) & Route App Router-nya

**Files:**
- Create:
  - `features/ssl/ssl-utils.ts` (`computeSslInfo(sslValidTo) -> { status: "valid" | "expiring" | "expired" | "unknown", daysLeft: number | null }`)
  - `features/ssl/SslMonitorView.tsx`
  - `features/status-events/types.ts` (`ServiceStatusEvent`, `RawStatusEvent`, `StatusEventSeverity`)
  - `features/status-events/status-utils.ts` (pindahkan dari `lib/status-utils.ts`)
  - `features/status-events/mapper.ts` (`mapRawStatusEvent(raw, appLookup?) -> ServiceStatusEvent` — 1 mapper tunggal!)
  - `features/status-events/api.ts` (`updateServiceEventStatus(id, payload)`)
  - `features/status-events/StatusDetailModal.tsx` (1 modal tunggal pengganti `IncidentDetailModal` + `StatusDetailDrawer`, gunakan `ScreenshotPreview` tanpa fallback 404!)
  - `features/status-events/StatusEventTable.tsx` (pengganti `DashboardIncidentList`, pakai `mapper.ts` + `StatusDetailModal` + `<Link href="/status">`)
  - `features/status-events/StatusManagementView.tsx` (pengganti `IncidentManagementView`, pakai `mapper.ts` + `StatusDetailModal`)
  - `features/applications/types.ts`
  - `features/applications/api.ts` (`fetchDepartments()`, `fetchApplicationsByOpd(opdCode)`, `createApplication(payload)`, `updateApplication(id, payload)`, `deleteApplication(id)`)
  - `features/applications/AddApplicationModal.tsx` (pakai `useMonitoringData().departments` atau `fetchDepartments()`, TIDAK lagi memanggil `GET /api/applications` penuh!)
  - `features/applications/UptimeList.tsx` & `features/applications/TopUptimeWidget.tsx` (pakai `computeSslInfo` dari `features/ssl/ssl-utils.ts` + `<Link href="/applications">`)
  - `features/opd/opd-utils.ts` (`aggregateOpdSummaries(applications)`)
  - `features/opd/OpdSummaryGrid.tsx` (navigasi `<Link href={/opd/${code}}>`)
  - `features/opd/OpdDetailView.tsx` (memanggil `fetchApplicationsByOpd(code)` -> `GET /api/applications?opd=<code>`, pakai `ScreenshotPreview` tanpa fallback 404!)
  - `features/dashboard/api.ts` (`fetchStatusTrend(days)`)
  - `features/dashboard/StatusCard.tsx`, `StatusDonutChart.tsx`, `StatusTrendChart.tsx`, `DashboardOverview.tsx`
  - `app/(dashboard)/page.tsx`
  - `app/(dashboard)/applications/page.tsx`
  - `app/(dashboard)/status/page.tsx`
  - `app/(dashboard)/opd/page.tsx`
  - `app/(dashboard)/opd/[code]/page.tsx`
  - `app/(dashboard)/ssl/page.tsx`
- Delete: `app/page.tsx` (diganti `app/(dashboard)/page.tsx`) dan `app/opd/[id]/page.tsx` (diganti `app/(dashboard)/opd/[code]/page.tsx` agar tidak bentrok route!)
- Modify: `shared/components/layout/MonitoringSidebar.tsx` (impor `normalizeServiceEventStatus` dari `@/features/status-events/status-utils`? **TIDAK** — jaga aturan `shared/` dilarang mengimpor `features/`! Letakkan `normalizeServiceEventStatus` atau helper ringan status/SSL di `shared/lib/` atau baca badge count dari `useMonitoringData()` -> **Keputusan:** tambahkan `inactiveServiceCount` & `sslWarningCount` langsung sebagai derived memo di `shared/lib/monitoring-store.tsx` sehingga `MonitoringSidebar` tetap 100% bebas import `features/`!).
- Test: `tests/core-features-dedup.test.mjs`

**Interfaces:**
- Consumes: `GET /api/departments`, `GET /api/applications?opd=<code>`, `PUT /api/incidents/:id/status`, `GET /api/reports/trend`
- Produces:
  - `features/status-events/mapper.ts`: `mapRawStatusEvent(ev, appMap?) -> ServiceStatusEvent`
  - `features/ssl/ssl-utils.ts`: `computeSslInfo(sslValidTo, nowMs?) -> { status: "valid" | "expiring" | "expired" | "unknown", daysLeft: number | null }`
  - `features/opd/opd-utils.ts`: `aggregateOpdSummaries(apps) -> OpdSummary[]`

- [ ] **Step 1: Write the failing test `tests/core-features-dedup.test.mjs`**

```js
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("AddApplicationModal and OpdDetailView avoid full GET /api/applications refetch", () => {
  const modal = fs.readFileSync("features/applications/AddApplicationModal.tsx", "utf8");
  assert.doesNotMatch(modal, /apiFetch[^\n]*\/api\/applications["']/);

  const opdDetail = fs.readFileSync("features/opd/OpdDetailView.tsx", "utf8");
  assert.match(opdDetail, /fetchApplicationsByOpd/);
  assert.doesNotMatch(opdDetail, /getScreenshotArchiveUrl/);
});

test("StatusEventTable and StatusManagementView share one mapper and one StatusDetailModal", () => {
  const table = fs.readFileSync("features/status-events/StatusEventTable.tsx", "utf8");
  const mgmt = fs.readFileSync("features/status-events/StatusManagementView.tsx", "utf8");
  assert.match(table, /mapRawStatusEvent/);
  assert.match(table, /StatusDetailModal/);
  assert.match(mgmt, /mapRawStatusEvent/);
  assert.match(mgmt, /StatusDetailModal/);
  assert.doesNotMatch(mgmt, /function StatusDetailDrawer/);
  assert.doesNotMatch(table, /getScreenshotArchiveUrl/);
  assert.doesNotMatch(mgmt, /getScreenshotArchiveUrl/);
});

test("app/(dashboard)/page.tsx is thin and legacy app/page.tsx is removed", () => {
  assert.equal(fs.existsSync("app/page.tsx"), false);
  assert.equal(fs.existsSync("app/opd/[id]/page.tsx"), false);
  const pageSrc = fs.readFileSync("app/(dashboard)/page.tsx", "utf8");
  assert.equal(pageSrc.split("\n").length <= 25, true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/core-features-dedup.test.mjs`
Expected: FAIL (`ENOENT: features/applications/AddApplicationModal.tsx`).

- [ ] **Step 3: Implement core monitoring features, update `monitoring-store.tsx` badge memos, create App Router pages, and delete old `app/page.tsx` & `app/opd/[id]/page.tsx`**

- Tambahkan `inactiveServiceCount` dan `sslWarningCount` ke `shared/lib/monitoring-store.tsx` agar `MonitoringSidebar` tidak pernah mengimpor dari `features/`.
- Implementasikan semua modul di `features/{ssl,status-events,applications,opd,dashboard}/` beserta halaman tipis di `app/(dashboard)/{page,applications/page,status/page,opd/page,opd/[code]/page,ssl/page}.tsx`.
- Hapus `app/page.tsx` dan `app/opd/[id]/page.tsx`.

- [ ] **Step 4: Verify tests, TypeScript, and lint**

Run: `node --test tests/core-features-dedup.test.mjs; npx tsc --noEmit; npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared features/ssl features/status-events features/applications features/opd features/dashboard app tests/core-features-dedup.test.mjs
git commit -m "refactor(frontend): migrate core monitoring features and App Router pages with unified mappers and modal"
```

---

### Task 4: Migrasi Fitur Laporan & Administrasi (`response-time`, `reports`, `notifications`, `users`, `integrations`, `audit`, `settings`) & Route-nya

**Files:**
- Create:
  - `features/response-time/{types.ts,api.ts,ResponseTimeView.tsx}`
  - `features/reports/{types.ts,api.ts,sla-utils.ts,export-sanitizer.ts,UptimeReportView.tsx,DisruptionReportView.tsx,ExportReportView.tsx}`
    - `DisruptionReportView.tsx`: ganti `fmtTime` lokal dengan `formatWibDateTime` dari `@/shared/lib/date`
    - `ExportReportView.tsx`: ambil daftar OPD dari `useMonitoringData().departments` / `GET /api/departments` (TIDAK memanggil `GET /api/applications` penuh!), pertahankan **0 Total Downtime** & terminologi **Aktif / Non-Aktif**
  - `features/notifications/NotificationsView.tsx` (sembunyikan tombol `"Tandai Semua Dibaca"` & aksi klik tandai dibaca jika `isExecutive === true`)
  - `features/users/{types.ts,api.ts,UserFormModal.tsx,UserRoleView.tsx}`
  - `features/integrations/{types.ts,api.ts,IntegrationsView.tsx}`
  - `features/audit/{types.ts,api.ts,AuditTrailView.tsx}` (gunakan `formatWibDateTime` dari `@/shared/lib/date`)
  - `features/settings/{types.ts,api.ts,SettingsView.tsx}`
  - App Router pages tipis (`<= 25` baris):
    - `app/(dashboard)/response-time/page.tsx`
    - `app/(dashboard)/reports/uptime/page.tsx`
    - `app/(dashboard)/reports/disruptions/page.tsx`
    - `app/(dashboard)/reports/export/page.tsx`
    - `app/(dashboard)/notifications/page.tsx`
    - `app/(dashboard)/users/page.tsx` (bungkus dengan `<SuperAdminGuard>`)
    - `app/(dashboard)/integrations/page.tsx` (bungkus dengan `<SuperAdminGuard>`)
    - `app/(dashboard)/audit-trail/page.tsx` (bungkus dengan `<SuperAdminGuard>`)
    - `app/(dashboard)/settings/page.tsx` (bungkus dengan `<SuperAdminGuard>`)
- Test: `tests/reports-and-admin-features.test.mjs`

**Interfaces:**
- Consumes: `GET /api/reports/{uptime,response-time,disruptions}`, `GET /api/departments`, `GET /api/audit-logs`, `GET/PUT /api/settings/retention`, `GET /api/users`, `POST/PATCH /api/users`, `GET /api/roles`, `GET/POST /api/integrations/*`
- Produces: Seluruh 9 route App Router tersisa aktif, seluruh komponen UI hanya mengakses backend lewat `features/<domain>/api.ts` atau `useMonitoringData()`.

- [ ] **Step 1: Write the failing test `tests/reports-and-admin-features.test.mjs`**

```js
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("ExportReportView uses departments list instead of full /api/applications and omits Total Downtime", () => {
  const src = fs.readFileSync("features/reports/ExportReportView.tsx", "utf8");
  assert.doesNotMatch(src, /apiFetch[^\n]*\/api\/applications["']/);
  assert.doesNotMatch(src, /Total Downtime/i);
});

test("DisruptionReportView and AuditTrailView use centralized WIB date formatter", () => {
  const disr = fs.readFileSync("features/reports/DisruptionReportView.tsx", "utf8");
  const audit = fs.readFileSync("features/audit/AuditTrailView.tsx", "utf8");
  assert.match(disr, /formatWibDateTime/);
  assert.match(audit, /formatWibDateTime/);
});

test("NotificationsView hides mark-read actions for executive role", () => {
  const src = fs.readFileSync("features/notifications/NotificationsView.tsx", "utf8");
  assert.match(src, /isExecutive/);
});

test("Admin pages wrap views in SuperAdminGuard", () => {
  for (const p of [
    "app/(dashboard)/users/page.tsx",
    "app/(dashboard)/integrations/page.tsx",
    "app/(dashboard)/audit-trail/page.tsx",
    "app/(dashboard)/settings/page.tsx",
  ]) {
    const src = fs.readFileSync(p, "utf8");
    assert.match(src, /SuperAdminGuard/, `${p} must use SuperAdminGuard`);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/reports-and-admin-features.test.mjs`
Expected: FAIL (`ENOENT: features/reports/ExportReportView.tsx`).

- [ ] **Step 3: Implement remaining 7 features and 9 App Router pages**

- Buat seluruh file di `features/{response-time,reports,notifications,users,integrations,audit,settings}/` dan 9 file `page.tsx` di `app/(dashboard)/`.
- Pastikan tidak ada komponen `.tsx` di dalam fitur-fitur ini yang memanggil `apiFetch` langsung (semua lewat `api.ts` masing-masing fitur atau `useMonitoringData()`).

- [ ] **Step 4: Verify tests, TypeScript, and lint**

Run: `node --test tests/reports-and-admin-features.test.mjs; npx tsc --noEmit; npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add features/response-time features/reports features/notifications features/users features/integrations features/audit features/settings app/(dashboard) tests/reports-and-admin-features.test.mjs
git commit -m "refactor(frontend): migrate reports, response-time, notifications, and admin features to App Router"
```

---

### Task 5: Hapus Seluruh Dead Code & Folder Legacy (`components/`, `lib/`), Sinkronkan Test Regresi, & Verifikasi Menyeluruh

**Files:**
- Delete:
  - Seluruh direktori lama `lib/` (termasuk `lib/dashboard-data.ts` 750 baris, `lib/api.ts`, `lib/screenshot-archive.ts`, 9 file `lib/types/`, `lib/data/`, dan helper yang sudah pindah ke `shared/lib/` & `features/`)
  - Seluruh direktori lama `components/` (seluruh komponen sudah pindah ke `shared/components/` & `features/`)
- Modify: Seluruh file test lama di `tests/*.test.mjs` (mis. `tests/status-terminology.test.mjs`, `tests/uptime-report-sla.test.mjs`, dll.) agar memindai path baru di `app/(dashboard)/`, `features/`, dan `shared/`
- Create: `tests/architecture-boundaries.test.mjs`

**Interfaces:**
- Consumes: Struktur final `app/`, `features/`, `shared/`, `backend/src/`
- Produces: Codebase bersih dengan 0 file legacy, 0 dead code, 0 pelanggaran arah ketergantungan (`shared/` -> `features/`), dan seluruh verification gate hijau.

- [ ] **Step 1: Pastikan 0 referensi tersisa ke `@/components/` atau `@/lib/` sebelum menghapus direktori lama**

Run (PowerShell): `Select-String -Path "app\**\*.ts*","features\**\*.ts*","shared\**\*.ts*" -Pattern "@/components/|@/lib/"`
Expected: Tidak ada kecocokan (output kosong). Jika masih ada, perbaiki import tersebut terlebih dahulu.

- [ ] **Step 2: Hapus direktori lama `components/` dan `lib/`, lalu perbarui path di `tests/*.test.mjs` lama**

- Hapus `components/` dan `lib/` sepenuhnya.
- Perbarui path scan/import di seluruh `tests/*.test.mjs` eksisting (mis. `status-terminology.test.mjs`, `uptime-report-sla.test.mjs`) agar mengarah ke `features/`, `shared/`, dan `app/(dashboard)/`.

- [ ] **Step 3: Write `tests/architecture-boundaries.test.mjs`**

```js
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

test("legacy dead directories and files are completely removed", () => {
  for (const dead of ["lib", "components", "backend/src/routes", "backend/src/controllers"]) {
    assert.equal(fs.existsSync(dead), false, `Legacy path ${dead} must be deleted`);
  }
});

test("shared/ never imports from features/", () => {
  const sharedFiles = walkFiles("shared").filter((f) => /\.(ts|tsx)$/.test(f));
  for (const file of sharedFiles) {
    const src = fs.readFileSync(file, "utf8");
    const forbidden = src.match(/from\s+["']@\/features\/[^"']+["']/g) || [];
    assert.deepEqual(forbidden, [], `Forbidden import from features/ in ${file}: ${forbidden.join(", ")}`);
  }
});

test("backend/src/shared never imports from modules/ or workers/", () => {
  const files = walkFiles("backend/src/shared").filter((f) => f.endsWith(".js"));
  for (const file of files) {
    const src = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(src, /require\(["'][^"']*(modules|workers)\//, `Forbidden upward import in ${file}`);
  }
});
```

- [ ] **Step 4: Run complete end-to-end verification gate (Frontend + Backend)**

Run:
```powershell
node --test tests/*.test.mjs
npx tsc --noEmit
npm run lint
npm run build
npm --prefix backend test
```
Expected:
- `node --test tests/*.test.mjs`: 100% PASS
- `npx tsc --noEmit`: exit `0` (0 errors)
- `npm run lint`: exit `0` (0 errors, 0 warnings)
- `npm run build`: exit `0` — seluruh 15 route App Router (`/`, `/applications`, `/status`, `/opd`, `/opd/[code]`, `/ssl`, `/response-time`, `/reports/uptime`, `/reports/disruptions`, `/reports/export`, `/notifications`, `/users`, `/integrations`, `/audit-trail`, `/settings`) ter-build bersih dengan code splitting per-route
- `npm --prefix backend test`: 100% PASS (0 failures)

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore(cleanup): remove legacy components/lib dead code and verify full architecture boundaries"
```
