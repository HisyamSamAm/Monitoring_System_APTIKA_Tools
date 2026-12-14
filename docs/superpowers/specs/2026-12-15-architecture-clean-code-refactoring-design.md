# Design Spec: Architecture & Clean Code Refactoring (Tahap 1 — Pra-Redesign UI)

**Tanggal:** 2026-12-15  
**Target Repo:** `d:\Monitoring_System_APTIKA_Tools` (baseline commit `5b0d598`)  
**Status:** Siap direview untuk persetujuan sebelum eksekusi kode  
**Tahap Strategis:** **Tahap 1 dari 2** (Tahap 1: Arsitektur, Stabilitas & Clean Code → Tahap 2 terpisah: Eksplorasi Konsep & Redesign UI)

---

## 1. Intent & Why

Sistem Monitoring Aplikasi APTIKA (Diskominfo Provinsi Jawa Barat) sudah berfungsi secara end-to-end (validasi HTTP/HTTPS, SSL monitor, status Aktif & Non-Aktif, screenshot Playwright + auto-cleanup 14/30 hari, laporan Uptime & SLA, dan integrasi WhatsApp Bot). Namun hasil audit menyeluruh menemukan dua penghambat utama sebelum sistem dapat dikembangkan lebih jauh maupun dirombak tampilannya:

1. **7 bug & risiko stabilitas (*Must Fix*)** yang mengancam server Free Tier (≤ 512 MB RAM) serta akurasi data produksi (crash sinkron `sslWorker` pada IP HTTPS, 2 instance Chromium paralel + celah SSRF redirect, agregasi Response Time 24 jam in-memory puluhan ribu baris, outage screenshot fan-out tanpa batas, bug zona waktu WIB, fallback URL screenshot 404, serta `system_settings` default yang belum tersambung).
2. **Inkonsistensi arsitektur & ~1.200 baris kode mati/duplikat:** Backend mencampur 3 gaya (`routes -> controllers` tanpa `services`, 7 fat-routes hingga 574 baris, dan Playwright inline di `app.js`), sementara Frontend menumpuk 14 halaman dalam 1 SPA `app/page.tsx` dengan `components/dashboard/` yang bercampur aduk dan logika data menempel langsung di komponen UI.

Refactoring ini menetapkan **Architectural Pattern yang konsisten, ramping (Ponytail), dan jelas batas tanggung jawabnya** agar sistem stabil di produksi sekaligus menjadi kanvas bersih untuk **Tahap 2 (Redesign UI)** tanpa kerja dua kali.

---

## 2. Goals, Non-Goals, & Anti-Goals

### Goals
- Menuntaskan seluruh **7 temuan Must Fix**, **7 temuan Should Fix**, dan **2 temuan Nice to Have** dari hasil audit.
- Menerapkan **Pragmatic Modular Layered Architecture** di Backend (`backend/src/modules/<domain>/` + `shared/` + `config/` + `workers/`).
- Menerapkan **Feature-Based Architecture + Next.js App Router asli** di Frontend (`app/(dashboard)/` + `features/<domain>/` + `shared/`).
- Memisahkan logika akses data (`api.ts`), normalisasi (`mapper.ts`), dan aturan bisnis (`*.service.js`) dari lapisan tampilan JSX dan routing Express.
- Menghapus **~1.200 baris dead code/duplikasi** dan **1 dependency tak terpakai** (`express-validator`).
- Mempertahankan dan memperluas test suite otomatis (Backend `node --test`, Frontend `npm run lint`, `npm run build`, dan unit test helper/mapper).

### Non-Goals
- **Tidak merombak desain visual / styling UI** (warna, layout visual, tipografi, dark mode) — eksplorasi dan redesign UI dikerjakan di Tahap 2 setelah fondasi arsitektur selesai.
- **Tidak menyentuh `wa-bot-riset/`** (nomor WA live test belum disiapkan; kontrak integrasi HTTP ke bot tetap dijaga 100% kompatibel).
- **Tidak mengubah skema database Prisma** (`backend/prisma/schema.prisma`) — tidak perlu reset/migrasi database lokal.
- **Tidak menambah framework atau dependency baru** (tetap Express 5, Prisma 6, Next.js 14, React 18, Tailwind, Recharts, Node built-in test runner).

### Anti-Goals (Kegagalan Meski Kode Jalan)
- **Over-engineering / YAGNI:** Dilarang menambah DI container, interface repository abstrak dengan 1 implementasi Prisma, Redux/Zustand, atau 6-layer FSD kaku.
- **Breaking API/Auth:** Endpoint lama (`/api/incidents`, `/api/applications`, `/api/applications/status-bot`, `/api/screenshot`, `/api/screenshots/:id/file`, dll.) tidak boleh patah, dan session auth (`sessionStorage` JWT + RBAC 4 role) harus bekerja mulus.
- **Lonjakan RAM di Free Tier:** Tidak boleh ada lebih dari 1 proses Chromium aktif dalam 1 proses backend atau query mentah 24 jam tanpa agregasi SQL.

---

## 3. Global Constraints

- **Runtime & Stack:** Node.js `>= 20`, Express `5.1`, Prisma `6.16`, PostgreSQL, Next.js `14.2`, React `18.3`, TypeScript `5.5` (`strict: true`, path alias `@/* -> ./*`).
- **Infra Target (Free Tier):** Single-instance backend ≤ 512 MB RAM, DB ≤ 500 MB, tanpa Redis.
- **Dependency Limit:** **0 dependency baru** ditambahkan di root maupun `backend/`; `express-validator` dihapus dari `backend/package.json`.
- **Database Compatibility:** `backend/prisma/schema.prisma` **tidak dimodifikasi**.
- **API Compatibility:** Seluruh route API eksisting dipertahankan 100% (dengan tambahan alias `/api/status-events` untuk `/api/incidents`, endpoint ringan `GET /api/departments`, dan filter opsional `GET /api/applications?opd=<code>`).
- **Timezone Standard:** Seluruh pemformatan tanggal/jam berlabel `"WIB"` dan pengelompokan bucket harian/bulanan di Backend maupun Frontend wajib memakai `Asia/Jakarta` (UTC+7), tidak pernah bergantung pada timezone lokal host/browser.
- **Terminologi Bisnis:** UI dan domain baru memakai istilah **"Status Aktif & Non-Aktif"** (`status-events`), sedangkan route `/api/incidents` dan nama model Prisma `Incident` tetap dipertahankan sebagai lapisan kompatibilitas.

---

## 4. Approaches Considered & Decisions

### 4.1 Backend Architecture
| Opsi | Ringkasan | Trade-off | Keputusan |
| :--- | :--- | :--- | :--- |
| **Opsi A: Pragmatic Modular Layered (`src/modules/<domain>/`)** | 1 folder per domain (`routes`, `controller`, `service`, `validator`) + `shared/` + `config/` + `workers/`. | Butuh 1x pemindahan file dari `routes/` & `controllers/`, tetapi kohesi tinggi, mudah diuji unit, 0 dependency baru. | **DIPILIH** — ukuran ideal untuk ~11 domain & 1 database Prisma. |
| **Opsi B: Classic Technical-Layer MVC** | `routes/`, `controllers/`, `services/`, `utils/` terpisah di root `src/`. | Diff folder lebih kecil, namun file satu fitur tetap tercecer di 4 direktori berbeda. | Ditolak — navigasi fitur tetap terpecah. |
| **Opsi C: Strict Clean / Hexagonal Architecture** | `domain/`, `use-cases/`, `infrastructure/`, `interfaces/`. | Isolasi maksimal, tetapi menggandakan boilerplate (Entity/DTO/Interface 1-implementasi). | Ditolak — melanggar prinsip Ponytail YAGNI. |

### 4.2 Frontend Architecture
| Opsi | Ringkasan | Trade-off | Keputusan |
| :--- | :--- | :--- | :--- |
| **Opsi A: Feature-Based (`features/<domain>/`) + Next.js App Router Asli (`app/(dashboard)/`)** | Route Group berbagi 1 `DashboardShell`, URL unik per menu, colocation UI/API/mapper/types per fitur, `shared/` untuk komponen & lib umum. | Perlu migrasi klik tab menjadi `<Link>` & `usePathname()`, tetapi menyelesaikan F5-reset, Back/Forward, deep-linking, dan code splitting. | **DIPILIH** — fondasi paling bersih untuk Tahap 2 (Redesign UI). |
| **Opsi B: Feature-Based Folder + Tetap SPA `activeTab`** | Merapikan folder saja, navigasi tetap di `app/page.tsx`. | Diff lebih kecil, tetapi masalah URL & bundle besar tetap ada. | Ditolak — menunda utang arsitektur ke Tahap 2. |
| **Opsi C: Full Feature-Sliced Design (6 layer)** | `app/processes/pages/widgets/features/entities/shared`. | Kaku dan memecah file secara berlebihan untuk tim kecil. | Ditolak — melanggar prinsip Ponytail. |

---

## 5. Detailed Architecture Blueprint

### 5.1 Target Backend Structure (`backend/src/`)

```text
backend/src/
├── app.js                            # Bootstrap Express (<90 baris): helmet, cors, json, mount semua modules, health, 404, errorHandler
├── server.js                         # Entrypoint HTTP server + start/stop workers + chromiumPool.closeBrowserNow()
├── config/
│   ├── env.js                        # Parsing terpusat env vars + buildCorsOptions
│   └── constants.js                  # ALLOWED_SCREENSHOT_RETENTION_DAYS = [14, 30], DEFAULT_SLA_TARGET = 99.5, DEFAULT_INTERVAL_SECONDS = 300, AT_RISK_MARGIN = 0.5
├── shared/                           # DILARANG mengimpor dari modules/ atau workers/
│   ├── db/prisma.js                  # Singleton PrismaClient
│   ├── health/readiness.js           # Database readiness check
│   ├── middlewares/
│   │   ├── auth.js                   # normalizeRoleKey, getJwtSecret, timingSafeMatch, authenticateToken, authenticateBotOrUser
│   │   ├── rbac.js                   # authorizeRoles, requireDepartmentScope
│   │   └── rateLimiter.js            # loginLimiter, screenshotLimiter
│   ├── security/urlGuard.js          # assertSafeTargetUrl, isPrivateIP
│   ├── storage/screenshotStorage.js  # Local + Supabase Storage + HMAC signed URL
│   ├── checker/httpValidator.js      # HTTP/HTTPS availability & WAF classifier
│   ├── notifier/whatsappNotifier.js  # Baileys HTTP notifier
│   ├── browser/chromiumPool.js       # 1 Chromium singleton + antrean bounded concurrency (maks 2) + dedup outage + Playwright SSRF route guard
│   └── utils/
│       ├── id.js                     # parseIntId(raw) -> number | null
│       ├── time.js                   # formatWibDateTime, formatWibTime, getWibDateKey, getWibStartDate, getWibMonthKey, computeWibDateBucket, formatDurationMinutes
│       ├── chunk.js                  # runInChunks(items, size, worker)
│       └── sanitize.js               # sanitizeSegment(value, fallback, maxLen)
├── modules/                          # Aturan wajib: routes -> controller -> service (Prisma hanya di service!)
│   ├── audit/                        # audit.routes.js, audit.controller.js, audit.service.js (recordAuditLog & listAuditLogs)
│   ├── settings/                     # settings.routes.js, settings.controller.js, settings.service.js (getSettings, updateSettings)
│   ├── auth/                         # auth.routes.js, auth.controller.js, auth.service.js
│   ├── users/                        # users.routes.js, roles.routes.js, users.controller.js, users.service.js
│   ├── departments/                  # departments.routes.js, departments.controller.js, departments.service.js
│   ├── applications/                 # applications.routes.js, applications.controller.js, applications.service.js, applications.validator.js
│   ├── status-events/                # statusEvents.routes.js, statusEvents.controller.js, statusEvents.service.js
│   ├── notifications/                # notifications.routes.js, notifications.controller.js, notifications.service.js
│   ├── reports/                      # reports.routes.js, reports.controller.js, reports.service.js
│   ├── screenshots/                  # screenshots.routes.js, screenshots.controller.js, screenshots.service.js
│   └── integrations/                 # integrations.routes.js, integrations.controller.js, integrations.service.js
└── workers/                          # Tetap dapat dieksekusi langsung atau dipanggil dari server.js
    ├── uptimeWorker.js               # Pakai shared/checker, shared/utils/time, shared/browser/chromiumPool.enqueueOutageCapture
    ├── sslWorker.js                  # Fix SNI IP literal (net.isIP + try/catch), pakai shared/utils/chunk
    ├── monitoringWorker.js           # Pakai shared/browser/chromiumPool (tidak lagi punya singleton browser sendiri!)
    └── retentionWorker.js            # Pakai config/constants.js + modules/settings/settings.service.js
```

> **Catatan Lokasi Workers:** Untuk meminimalkan risiko path script eksternal (`node workers/sslWorker.js`, Dockerfile, dll.), `backend/workers/` tetap dipertahankan di `backend/workers/` dan hanya memperbarui import internalnya ke `../src/shared/*`, `../src/config/*`, dan `../src/modules/*`.

### 5.2 Pemetaan Kontrak Must Fix Backend
1. **Must Fix #1 (`sslWorker.js` IP SNI crash):** Dalam `checkCertificate(hostname, port)`, sertakan `servername: hostname` **hanya jika `net.isIP(hostname) === 0`**, dan bungkus `tls.connect(...)` di dalam `try/catch` yang memanggil `finish({ error: err.message })`.
2. **Must Fix #2 & #4 (`chromiumPool.js` — Single Chromium + Concurrency Queue + SSRF Redirect Guard):**
   - Satu singleton `browserInstance` di seluruh backend (dipakai oleh `monitoringWorker`, `uptimeWorker` outage capture, dan `GET /api/screenshot`).
   - Antrean internal dengan batas concurrency global **`MAX_CONCURRENCY = 2`** (untuk batch/outage) dan opsi reject cepat (`429`) jika antrean penuh pada on-demand.
   - Deduplikasi outage capture per `applicationId` (Set `pendingOutageAppIds`) sehingga gangguan massal tidak menumpuk job ganda untuk aplikasi yang sama.
   - Setiap `page` yang dibuka oleh `chromiumPool.captureUrl(url, opts)` memasang `await page.route("**/*", async (route) => ...)` yang memeriksa `assertSafeTargetUrl(route.request().url(), { resolveDns: true })` (dengan bypass untuk `data:`/`blob:` jika perlu atau hanya mengizinkan `http:`/`https:` publik) dan memanggil `route.abort("blockedbyclient")` bila menuju host/IP internal — menutup celah SSRF via HTTP 302 redirect maupun subresource.
3. **Must Fix #3 (Response Time 24h SQL Aggregation):**
   - `reports.service.js` untuk `range === "24h"` mengeksekusi query agregasi PostgreSQL lewat `prisma.$queryRaw` yang mengelompokkan `monitoring_logs` berdasarkan `(application_id, hour_wib)` dengan `AVG(response_time_ms)`, `MAX(response_time_ms)`, dan `PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY response_time_ms)` serta memfilter `application_id = ANY(...)` di DB.
   - Tidak menarik seluruh baris mentah `monitoring_logs` ke memori Node.js.
   - Untuk unit test yang hanya men-stub `prisma.monitoringLog.findMany` (tanpa DB Postgres asli), sediakan helper pure atau dukungan stub `prisma.$queryRaw` yang jelas di `reports.test.js`.
4. **Must Fix #5 (WIB Timezone Helper):**
   - `shared/utils/time.js` menjadi satu-satunya sumber kebenaran format WIB (`timeZone: "Asia/Jakarta"`), menggantikan seluruh `toLocaleString` tanpa timezone dan `dt.getMonth()` lokal di `notification.routes.js` & `report.routes.js`.
5. **Must Fix #7 (Wire `system_settings` Defaults):**
   - `settings.service.js` menyediakan `getSettings(db)` (mengembalikan `{ screenshotRetentionDays, logRetentionHours, defaultIntervalSeconds, defaultSlaTarget }`).
   - `applications.service.js` memakai `defaultIntervalSeconds` saat `createApplication` jika request tidak menyertakan `intervalSeconds`.
   - `reports.service.js` memakai `defaultSlaTarget` sebagai fallback jika `app.slaTargetPercent` null/tidak terisi, sekaligus menampilkannya di `slaPolicy.defaultTargetPercent`.
6. **Should Fix #13 & #14 (Endpoint Ringan & Kontrak RBAC):**
   - Tambah `GET /api/departments` (authenticated) mengembalikan `Array<{ id: number; code: string; name: string; appCount: number }>` diurutkan berdasarkan `name asc`.
   - Tambah dukungan query `?opd=<code>` (case-insensitive) pada `GET /api/applications` agar query Prisma memfilter di DB.
   - Tambah `scopeDescription` pada respons `GET /api/roles` agar cocok dengan tampilan `UserRoleView`.
   - Mount `statusEvents.routes.js` pada `/api/incidents` **dan** `/api/status-events` (identik, backward-compatible).

---

### 5.3 Target Frontend Structure (`app/`, `features/`, `shared/`)

```text
app/
├── layout.tsx                          # Root HTML, globals.css, AuthProvider, AuthGuard
├── globals.css
└── (dashboard)/                        # Route Group: berbagi 1 shell tanpa prefix URL
    ├── layout.tsx                      # MonitoringDataProvider + DashboardShell (Sidebar + Header + LoginModal)
    ├── page.tsx                        # "/"                -> DashboardOverview
    ├── applications/page.tsx           # "/applications"    -> UptimeList
    ├── status/page.tsx                 # "/status"          -> StatusManagementView
    ├── opd/
    │   ├── page.tsx                    # "/opd"             -> OpdSummaryGrid
    │   └── [code]/page.tsx             # "/opd/[code]"      -> OpdDetailView (konsisten dalam shell!)
    ├── ssl/page.tsx                    # "/ssl"             -> SslMonitorView
    ├── response-time/page.tsx          # "/response-time"   -> ResponseTimeView
    ├── reports/
    │   ├── uptime/page.tsx             # "/reports/uptime"
    │   ├── disruptions/page.tsx        # "/reports/disruptions"
    │   └── export/page.tsx             # "/reports/export"
    ├── notifications/page.tsx          # "/notifications"   -> NotificationsView
    ├── users/page.tsx                  # "/users"           -> SuperAdminGuard + UserRoleView
    ├── integrations/page.tsx           # "/integrations"    -> SuperAdminGuard + IntegrationsView
    ├── audit-trail/page.tsx            # "/audit-trail"     -> SuperAdminGuard + AuditTrailView
    └── settings/page.tsx               # "/settings"        -> SuperAdminGuard + SettingsView

features/
├── auth/                               # auth-context.tsx, AuthGuard.tsx, SuperAdminGuard.tsx, LoginModal.tsx, role-utils.ts
├── dashboard/                          # DashboardOverview.tsx, StatusCard.tsx, StatusDonutChart.tsx, StatusTrendChart.tsx, api.ts, types.ts
├── applications/                       # UptimeList.tsx, TopUptimeWidget.tsx, AddApplicationModal.tsx, api.ts, types.ts
├── status-events/                      # StatusEventTable.tsx, StatusManagementView.tsx, StatusDetailModal.tsx, mapper.ts, status-utils.ts, api.ts, types.ts
├── opd/                                # OpdSummaryGrid.tsx, OpdDetailView.tsx, opd-utils.ts, types.ts
├── ssl/                                # SslMonitorView.tsx, ssl-utils.ts
├── response-time/                      # ResponseTimeView.tsx, api.ts, types.ts
├── reports/                            # UptimeReportView.tsx, DisruptionReportView.tsx, ExportReportView.tsx, api.ts, sla-utils.ts, export-sanitizer.ts, types.ts
├── notifications/                      # NotificationsView.tsx
├── users/                              # UserRoleView.tsx, UserFormModal.tsx, api.ts, types.ts
├── integrations/                       # IntegrationsView.tsx, api.ts, types.ts
├── audit/                              # AuditTrailView.tsx, api.ts, types.ts
└── settings/                           # SettingsView.tsx, api.ts, types.ts

shared/                                 # DILARANG mengimpor dari features/ (kecuali layout yang membaca auth/store hooks atau lewat props/shared hooks)
├── components/
│   ├── layout/                         # DashboardShell.tsx, MonitoringSidebar.tsx, MonitoringHeader.tsx, PageHeader.tsx
│   └── ui/                             # EmptyState.tsx, SidebarBadge.tsx, ScreenshotPreview.tsx
├── lib/                                # api-client.ts, monitoring-store.tsx, monitoring-helpers.ts, date.ts (WIB), utils.ts
└── types/                              # common.ts (ServiceStatus, StatusKey, StatusMetric, DepartmentOption)
```

> **Pengecualian Terkontrol `auth` & `monitoring-store`:** Agar `shared/components/layout/` tidak melanggar aturan ketergantungan searah (`shared/` tidak mengimpor `features/`), `auth-context.tsx` dan `role-utils.ts` diletakkan di `shared/lib/auth-context.tsx` & `shared/lib/role-utils.ts` (atau diekspor ulang dari `features/auth/`), sehingga `shared/components/layout/` hanya mengimpor dari `shared/lib/`. **Keputusan Builder:** Simpan `auth-context.tsx` dan `role-utils.ts` di `shared/lib/` karena dipakai secara global oleh `app/layout.tsx`, `shared/lib/monitoring-store.tsx`, `shared/components/layout/`, dan hampir semua `features/`, sedangkan komponen UI auth (`AuthGuard.tsx`, `SuperAdminGuard.tsx`, `LoginModal.tsx`) berada di `features/auth/`.

### 5.4 Pemetaan Kontrak Must Fix & Clean Code Frontend
- **Must Fix #5 (WIB Frontend):** `shared/lib/date.ts` menyediakan `formatWibDateTime(input)` dan `formatWibClock(date)` memakai `Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", ... })`. Dipakai di `MonitoringHeader`, `StatusEventTable`/`mapper.ts`, `DisruptionReportView`, dan `AuditTrailView`.
- **Must Fix #6 (Hapus Fallback 404 Screenshot):** Hapus `lib/screenshot-archive.ts`. `ScreenshotPreview.tsx` (pengganti `IncidentScreenshotArchive.tsx`) mereset state `failed` melalui `useEffect(() => setFailed(false), [src])` dan hanya menerima URL bertanda-tangan dari backend (`latestScreenshotUrl` / `screenshotUrl`).
- **Should Fix #9 (App Router):** `MonitoringSidebar` memakai `<Link href="...">` dan `usePathname()` (active jika `pathname === href` atau `href !== "/" && pathname.startsWith(href + "/")`). Klik link di mobile otomatis menutup drawer. `MonitoringHeader` menavigasi dengan `useRouter().push(...)`.
- **Should Fix #11 (Deduplikasi):**
  - Satu fungsi `mapRawStatusEvent(raw, appLookup)` di `features/status-events/mapper.ts` menggantikan 2 salinan `statusEvents.map(...)`.
  - Satu komponen `StatusDetailModal` di `features/status-events/StatusDetailModal.tsx` menggantikan `IncidentDetailModal.tsx` dan `StatusDetailDrawer` internal.
  - Satu helper `computeSslInfo(sslValidTo)` di `features/ssl/ssl-utils.ts` menggantikan 3 rumus `sslExpiryDays` terpisah.
- **Should Fix #12 (Dead Code Removal):** Hapus `lib/dashboard-data.ts` (750 baris), `lib/api.ts`, `lib/screenshot-archive.ts`, seluruh 7 file `lib/types/` usang, serta direktori lama `components/` & `lib/` setelah seluruh import dipindahkan ke `features/` & `shared/`.
- **Should Fix #13 (Ringankan Fetch OPD):** `AddApplicationModal` dan `ExportReportView` membaca daftar OPD dari `useMonitoringData().departments` atau `GET /api/departments` (tidak lagi memanggil `GET /api/applications` penuh). `app/(dashboard)/opd/[code]/page.tsx` memanggil `GET /api/applications?opd=<code>`.
- **Should Fix #14 (RBAC UI):** `NotificationsView` dan `MonitoringHeader` menyembunyikan tombol `"Tandai Dibaca"` / `"Tandai Semua Dibaca"` saat `isExecutive === true`.
- **Route Guard Super Admin:** Halaman `/users`, `/integrations`, `/audit-trail`, dan `/settings` dibungkus `SuperAdminGuard` agar role non-`super_admin` yang mengakses URL langsung melihat pesan akses terbatas yang bersih (bukan memicu banjir `403` ke backend).

---

## 6. Builder Check Notes (Self-Audit)

Ditinjau secara kritis dari sudut pandang implementer sebelum menyusun plan:
1. **Test existing yang men-stub `prisma` singleton:** File seperti `backend/test/reports.test.js`, `auth.test.js`, dan `retentionWorker.test.js` memodifikasi properti pada singleton `prisma` via `Object.defineProperty`. **Keputusan:** `backend/src/shared/db/prisma.js` tetap menjadi satu-satunya singleton yang diimpor semua `*.service.js` sebagai default `db = prisma`, dan semua file `backend/test/*.test.js` diperbarui path import-nya pada Phase 1 Task 1.
2. **Kompatibilitas test `GET /api/reports/response-time?range=24h` tanpa Postgres hidup:** Karena unit test memakai mock Prisma tanpa koneksi Postgres asli, `reports.service.js` memanggil `db.$queryRaw` untuk agregasi SQL 24 jam **dan** menyediakan helper terpisah (atau memanfaatkan `db.$queryRaw` mock pada `reports.test.js`) agar query SQL-nya teruji langsung sekaligus memverifikasi bahwa `prisma.monitoringLog.findMany` **tidak** lagi dipanggil untuk `range=24h`.
3. **Navigasi dari `notification.targetUrl`:** Sebelumnya `notification.routes.js` mengirim `targetUrl: "incidents"`. Setelah migrasi App Router, backend mengirim `targetUrl: "/status"` dan `MonitoringHeader` memetakan `"incidents"` lama -> `"/status"` bila masih muncul di cache, sehingga klik notifikasi tidak pernah ke 404.
4. **Kompatibilitas URL lama `/opd/[id]`:** Route baru `app/(dashboard)/opd/[code]/page.tsx` menempati segmen URL yang sama persis (`/opd/<kode>`), sehingga tidak ada URL eksternal yang patah! (Hapus folder lama `app/opd/[id]/` agar tidak bentrok dengan `app/(dashboard)/opd/[code]/`).
5. **What's left to the builder:** Detail penamaan variabel lokal, struktur markup Tailwind (mempertahankan kelas visual yang sudah ada), dan ekstraksi sub-komponen kecil di dalam satu file feature jika dibutuhkan untuk keterbacaan.

---

## 7. Urutan Eksekusi (3 Phase Independen & Selalu Hijau)

| Phase | Fokus | Deliverable Teruji | File Plan |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Backend `config/` & `shared/`, 5 Must Fix inti (`sslWorker` IP SNI, `chromiumPool` + SSRF redirect + queue outage, `audit` & `settings` service), hapus `express-validator` | Backend `npm test` 100% hijau + 3 test file baru (`sslWorker`, `chromiumPool`, `settings/audit`) | [2026-12-15-phase1-backend-shared-and-must-fixes.md](../plans/2026-12-15-phase1-backend-shared-and-must-fixes.md) |
| **Phase 2** | Migrasi penuh 11 domain Backend ke `src/modules/<domain>/` (`routes -> controller -> service`), Response Time 24h SQL `GROUP BY`, `GET /api/departments`, `?opd=` filter, WIB fix, slim `app.js` | Backend `npm test` 100% hijau + unit test service baru (`departments`, `applications`, `reports` SQL, `notifications` WIB, `users/roles`), 0 file tersisa di `src/routes/` & `src/controllers/` | [2026-12-15-phase2-backend-modular-layered.md](../plans/2026-12-15-phase2-backend-modular-layered.md) |
| **Phase 3** | Frontend `shared/` & `features/<domain>/`, migrasi 14 tab ke `app/(dashboard)/` App Router, deduplikasi modal/mapper/SSL, RBAC UI fix, hapus ~1.200 baris dead code | `npm run lint` + `npm run build` 0 error + unit test helper/mapper Frontend hijau + smoke check akhir | [2026-12-15-phase3-frontend-features-and-app-router.md](../plans/2026-12-15-phase3-frontend-features-and-app-router.md) |
