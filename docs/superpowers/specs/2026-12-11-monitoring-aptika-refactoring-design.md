# Spesifikasi Desain Refactoring Menyeluruh — Monitoring System APTIKA Tools

- **Tanggal:** 11 Desember 2026 WIB
- **Baseline Audit:** Workspace `d:\monitoring-magang` (`master` @ `d033ecc`, `origin/master` @ `2d9934e`, `deploy/railway-backend` @ `155e901`)
- **Tahap:** Audit & Perencanaan (Superpowers) — **Belum masuk tahap coding**
- **Target Eksekusi:** Refactoring bertahap secara lokal terlebih dahulu menggunakan skill `/ponytail` (level `full`), berpedoman pada 4 rencana implementasi di `docs/superpowers/plans/`

---

## 0. Intent, Goals, Non-Goals, Anti-Goals & Constraints

### Intent & Why
Sistem Monitoring APTIKA (Diskominfo Provinsi Jawa Barat) saat ini sudah aktif memantau 329 aplikasi milik 46 OPD pada infrastruktur cloud parsial (Vercel + Railway + Supabase + Upstash), tetapi memiliki cacat arsitektur serius: seluruh endpoint API berjalan tanpa autentikasi, kode terpecah di 3 cabang/worktree, mesin pengecekan menghasilkan *false negative* pada situs yang aktif di browser (termasuk SSO, PSTR Jabar, Sitenor, DIBA PKLK, dan WJYIP), sebagian besar halaman laporan masih memakai data `Math.random()`, serta terjadi konflik retensi log/screenshot dan overlap worker di produksi.

Refactoring menyeluruh ini bertujuan membangun ulang stabilitas, keamanan, akurasi pemantauan real-time, serta menerapkan seluruh **Daftar Revisi Wajib** tanpa kehilangan satu pun fitur yang sudah berjalan.

### Goals
1. **Satu sumber kebenaran (*single source of truth*):** Menyatukan seluruh branch (`master`, `origin/master`, `deploy/railway-backend`) dan membersihkan artefak usang/kotor.
2. **Keamanan siap operasional:** Menutup seluruh celah P0 (auth/RBAC server-side, SSRF, XSS ekspor, fail-open bot WA, rahasia ter-hardcode, Docker leak).
3. **Akurasi real-time & bebas *false negative*:** Mengganti cek ping/HTTP naif dengan validator respons aplikasi berjenjang, retry, dan scheduler *due-based* cepat dengan interval kustom per website (dalam detik).
4. **Kepatuhan 100% Daftar Revisi Wajib:**
   - Validasi respons aktual server/aplikasi (mengatasi kasus SSO, Website PSTR Jabar, Sitenor, DIBA PKLK, WJYIP).
   - Kecepatan & akurasi real-time worker + UI.
   - Pengaturan interval pengecekan (detik) per website.
   - Perubahan istilah **"Insiden"** → status **"Aktif & Non-Aktif"** di seluruh dashboard dan laporan.
   - Auto-cleanup file + baris DB screenshot melewati **14 hari (2 minggu)** atau **30 hari (1 bulan)**.
   - Halaman Laporan Uptime & SLA: tambah detail informasi SLA, hapus seluruh metrik **Total Downtime** (kartu + kolom tabel + ekspor), dan perbaiki akurasi real-time **Uptime Terendah** dari data PostgreSQL nyata.
5. **100% Free-Tier Friendly & Local-First:** Seluruh sistem berjalan mulus di komputer lokal Windows tanpa ketergantungan layanan berbayar, dan tetap muat dalam batas kuota *free tier* saat dideploy.

### Non-Goals
- **Bukan** *full rewrite* ke framework/bahasa baru (tetap mempertahankan Next.js App Router, Express 5, Prisma 6, PostgreSQL, Baileys).
- **Bukan** mencoba membobol, menyelesaikan, atau melewati CAPTCHA / Cloudflare Turnstile / anti-bot challenge secara ilegal; deteksi WAF ditangani melalui klasifikasi status transparan dan jalur resmi (*sanctioned whitelist* / custom header / endpoint `/health`).
- **Bukan** membangun arsitektur multi-region distributed monitoring node skala ribuan target di tahap ini (cukup satu proses worker efisien yang mampu menangani 329–1.000 target).

### Anti-Goals (Definisi Kegagalan)
- Fitur eksisting hilang atau berhenti bekerja setelah refactoring.
- Menambahkan abstraksi/library berat (*over-engineering*) yang melanggar prinsip `/ponytail` atau menghabiskan kuota *free tier* (mis. mewajibkan Redis/BullMQ di Upstash Free atau menjalankan Chromium terus-menerus di container 512 MB).
- Menampilkan angka fiktif (`Math.random()`, `0.00%` palsu, atau downtime simulasi) pada halaman laporan SLA.

### Global Constraints (Wajib Dipatuhi Seluruh Plan)
- **Environment:** Pengembangan & verifikasi dilakukan di **lokal (Windows, Node.js 22+/26 LTS, PostgreSQL 18)** terlebih dahulu.
- **Deployment Quota:** Wajib kompatibel dengan kuota **Free Tier** (Vercel Hobby, Supabase Free 500 MB DB + 1 GB Storage, Railway Free/Trial 512 MB RAM atau VM lokal/Oracle Free, **0 ketergantungan wajib pada Upstash Redis**).
- **Execution Discipline:** Dieksekusi bertahap dengan `/ponytail` (`full` mode) — perubahan seminimal mungkin yang menyelesaikan akar masalah secara tuntas, disertai tes otomatis (*red-green TDD*) dan tanpa *dead code*.
- **Zero Feature Loss:** Seluruh fitur pada Bagian 2 (Inventarisasi Fitur Eksisting) wajib tetap berfungsi atau diperbaiki hingga berfungsi penuh.

---

## 1. Audit Menyeluruh Proyek (DB, FE, BE, Redis, Docker, WA Bot & Git)

### 1.1 Git, Branch & Kondisi Deployment Aktual
- **Split-Brain 3 Cabang:**
  - Lokal `d:\monitoring-magang` (`master` @ `d033ecc`) tertinggal 1 commit dari `origin/master` (`2d9934e`), memiliki edit lokal belum dicommit (`readiness.js`, `server.js`, `health.test.js`, `.gitignore`), 250 file `.webp` kotor di `public/screenshots/`, gitlink yatim `wa-bot-lama` terhapus lokal, dan 3 dokumen `docs/` (`audit-handover.md`, `setup-lokal.md` diabaikan `.gitignore`; `deployment-env.md` untracked).
  - `origin/master` (`2d9934e`, live di Vercel `monitoring-system-aptika.vercel.app`) menambahkan arsip screenshot statis (`lib/screenshot-archive.ts`, `IncidentScreenshotArchive.tsx`). Vercel menyalakan SSO Protection dan hanya mengisi `NEXT_PUBLIC_API_URL` di target `production`.
  - `deploy/railway-backend` (`155e901`, live di Railway `backend-monitoring.up.railway.app`) berisi 5 commit perbaikan penting (singleton Prisma, `connection_limit=5`, `schema=aptika`, `backend/Dockerfile`, `startWorkers: false`, `SCREENSHOTS_ENABLED=false`) yang **belum di-merge ke `master`**.
- **Artefak sampah terlacak di Git:** `backend-integration.patch` (22,6 KB, 100% sudah diterapkan & korup di hunk `.gitignore`), `wa-bot-lama` (gitlink tanpa `.gitmodules`), `backend/prisma/migrations_old_backup/`, dan 410 file biner `public/screenshots/**/*.webp` (46,91 MB; 28 file ≤ 1 KB).

### 1.2 Audit Database (PostgreSQL + Prisma 6)
- **Skema (`backend/prisma/schema.prisma`):** 13 tabel, 12 foreign key, berjalan di schema `aptika` pada Supabase (`rqokjvkhqbomvkhfwmtk`, 329 aplikasi, 46 OPD).
- **Cacat Kritis DB:**
  1. **Nol indeks non-unik** di `migration.sql`: *full table scan* berulang pada `monitoring_logs(checked_at)`, `monitoring_logs(application_id, checked_at)`, `screenshots(monitoring_log_id)`, `incidents(application_id, status)`, `incidents(created_at)`, `notifications(is_read, created_at)`, dan `applications(is_active, department_id)`.
  2. **10 instance `new PrismaClient()`** di `master` (menghabiskan 30–90+ koneksi pool vs batas kecil Supabase Session Pooler; baru diperbaiki di `deploy/railway-backend`).
  3. **Coupling `Screenshot` → `MonitoringLog` (`onDelete: Cascade`):** Menghapus `monitoring_logs` lama otomatis memusnahkan catatan `screenshots` di DB, sehingga kebijakan retensi screenshot 14/30 hari mustahil berjalan terpisah dari retensi log harian!
  4. **Kolom eksisting belum dipakai / tidak sinkron:** `Application.intervalSeconds` (`@default(300)`), `Application.expectedKeyword`, `AuditLog`, `MaintenanceSchedule`, `IncidentUpdate` belum terhubung; `Incident.startedAt` bertipe `String?` bukan `DateTime`; `UptimeDailySummary.avgResponseMs` ditimpa nilai terakhir (bukan rata-rata berjalan).
  5. **Risiko kuota 500 MB Supabase Free Tier:** Pada interval 60 detik × 329 app = 473.760 baris `monitoring_logs`/hari (~90 MB/hari). Menyimpan log mentah 7 hari akan melebihi 500 MB.
  6. **Seed destruktif:** `backend/prisma/seed.js` melakukan `deleteMany({})` pada 5 tabel inti dan menyimpan password default `'admin123'` serta URL kotor (IP privat `10.200.26.24`, `10.0.3.13`, link Play Store ganda).

### 1.3 Audit Backend (Express 5 + Workers)
- **Keamanan P0:**
  - `authenticateToken` dan `authorizeRoles` **tidak dipasang di satu pun route**.
  - **Bug mismatch RBAC:** JWT (`auth.controller.js:25-30`) hanya menyertakan `{ id, email, role, departmentId }` (tanpa `roleId`), padahal `rbac.js:3` memeriksa `req.user.roleId`. Fallback `JWT_SECRET || 'secret_key_default'` di `auth.js:11`.
  - `POST /api/auth/register` dan `POST /api/users` terbuka untuk publik (bisa membuat akun `ADMIN` dan memberi password default `'admin123'`).
  - `cors()` terbuka `*` (mengabaikan `CORS_ORIGIN`), tidak ada `helmet`, `express-rate-limit`, maupun validasi input (`express-validator` terpasang namun tak dipakai), dan catch block membocorkan `err.message` Prisma mentah.
  - **SSRF:** `GET /api/screenshot?url=...` dan unauthenticated `POST/PUT /api/applications` memungkinkan Playwright/axios/TLS menghubungi jaringan internal/privat.
- **Bug Fungsional & Worker:**
  - Double-start `uptimeWorker` & `sslWorker` di `master` (`app.js` + `server.js`).
  - **Overlap `uptimeWorker`** di produksi Railway (terkonfirmasi log 11 Des 2026: 1 siklus ~70 detik > `setInterval` 60 detik, tanpa lock `isRunning`).
  - **Konflik retensi:** `uptimeWorker.js:190` menghapus `MonitoringLog` > 12 jam setiap menit, menabrak `retentionWorker.js` (default 7 hari) dan tidak pernah menghapus file `.webp` dari disk.
  - **4-browser zombie leak** di `monitoringWorker.js:31-36` (`Promise.all` 5 worker memanggil `chromium.launch` serentak).
  - **Insiden tidak auto-resolve** saat aplikasi kembali normal; **SSL alert storm** setiap 6 jam tanpa cooldown; `incidentController.js:22,67,80` meneruskan string `req.params.id` ke PK `Int` → HTTP 500; `application.controller.js:20-33` mengabaikan `departmentCode`; `user.routes.js:18-24` membaca kolom fiktif (`role.key`, `username`, `isActive`); `notification.routes.js:18` membaca `incident.appName` → `"undefined"`; `integrations.routes.js` belum di-mount; `api/index.js` crash karena destructuring `{ prisma }` & `{ redisConnection }`.
- **Investigasi Empiris 5 Kasus *False Negative* (Diuji 11 Desember 2026):**

| Layanan | URL di Katalog | Respons `axios` Eksisting (`uptimeWorker.js`) | Respons `fetch` / `maxRedirects: 0` | Akar Penyebab *False Negative* |
| :--- | :--- | :--- | :--- | :--- |
| **Website PSTR Jabar** | `https://pstr-jabar.jabarprov.go.id/` | HTTP `403` (`351ms`, `server: cloudflare`, `cf-mitigated: challenge`) → ditandai **OFFLINE** | HTTP `403` (`cf-mitigated: challenge`, halaman JabarCloud WAF) | `uptimeWorker` menganggap `403` Cloudflare Managed Challenge sebagai *server down*, padahal edge/layanan aktif di browser (origin down di Cloudflare menghasilkan `520–526`, bukan `403`). |
| **Sitenor** | `https://dispora-cmd.jabarprov.go.id/sitenor` | HTTP `403` (`95ms`, `server: cloudflare`, `cf-mitigated: challenge`) → ditandai **OFFLINE** | HTTP `403` (`cf-mitigated: challenge`) | Sama: Cloudflare Managed Challenge (`403`) diperlakukan identik dengan server mati. |
| **DIBA PKLK** | `https://dibapklk.jabarprov.go.id` | HTTP `403` (`85ms`, `server: cloudflare`, `cf-mitigated: challenge`) → ditandai **OFFLINE** | HTTP `403` (`cf-mitigated: challenge`) | Sama: Cloudflare Managed Challenge (`403`). |
| **WJYIP** | `https://youthinnovation.jabarprov.go.id/` | HTTP `403` (`81ms`, `server: cloudflare`, `cf-mitigated: challenge`) → ditandai **OFFLINE** | HTTP `403` (`cf-mitigated: challenge`) | Sama: Cloudflare Managed Challenge (`403`). |
| **SSO Digital Services** | `https://sso.digitalservice.jabarprov.go.id` | HTTP **`500`** (`79ms`, error Keycloak) → ditandai **OFFLINE** | HTTP **`200 OK`** (`<title>Welcome to Keycloak</title>`)! | **Header Chrome spoofed** (`Accept`/`Accept-Language` di `uptimeWorker.js:54-59`) memicu error 500 di Keycloak; GET standar bersih merespons `200 OK`! |
| **Portal SSO SmartJabar** | `https://smartjabar.jabarprov.go.id` | Redirect otomatis ke `sso.jabarprov.go.id/realms/ssojabar/...` → HTTP **`500`** (`167ms`) → ditandai **OFFLINE** | HTTP **`302 Found`** → `/login` (`nginx/1.23.2`) | Redirect otomatis tanpa cookie sesi ke endpoint OIDC Keycloak memicu 500 di hop ke-2, padahal aplikasi SmartJabar sendiri aktif merespons `302 -> /login`! |

### 1.4 Audit Frontend (Next.js 14.2.35 App Router + React 18 + Tailwind v3)
- **Keamanan & Auth:**
  - **Mismatch storage token:** Login menulis ke `sessionStorage`, tetapi semua pemanggil API (`IncidentTable`, `MonitoringSidebar`, `IncidentManagementView`, `lib/data/users.ts`) membaca `localStorage.getItem("token")` → header `Authorization: Bearer ` selalu kosong.
  - Gate login hanya client-side (`sessionStorage.getItem("token")`), tidak ada `middleware.ts`, dan `/opd/[id]` tanpa autentikasi sama sekali.
  - **Bug eskalasi role:** Role `'PIMPINAN'` jatuh ke default `"operator"` (`auth-context.tsx:67-76`) sehingga bisa mengedit insiden; `admin_opd` selalu ditolak karena login tidak mengirim `opdCode`; tombol Tambah/Hapus aplikasi tanpa cek role.
  - **Stored/Reflected XSS:** `ExportReportView.tsx:142-191` menulis string tak ter-escape ke `printWindow.document.write(...)` pada origin yang sama.
- **Bug Fungsional & Data Palsu:**
  - 3 lokasi hardcode `localhost` (`app/opd/[id]/page.tsx:75`, `AddApplicationModal.tsx:34,60`, `IntegrationsView.tsx:50`).
  - `StatusCard.tsx:90` membaca `metric.subLabel` sementara `app/page.tsx:86-90` mengirim `subtext` (di-cast `as any`) → 5 subjudul kartu KPI kosong.
  - Filter OPD di 3 halaman (`IncidentManagementView`, `ResponseTimeView`, `UptimeReportView`) membandingkan kode HURUF BESAR statis (`"DISDIK"`) dengan kode DB huruf kecil (`"disdik"`) → selalu 0 hasil.
  - `UptimeReportView`, `ResponseTimeView`, `DisruptionReportView`, `StatusTrendChart`, `ExportReportView`, `AuditTrailView`, header notifikasi, 29 hari bar di `UptimeList`, dan detail `/opd/[id]` masih memakai data sintetis/mock (`Math.random()`).
  - **Performa & Bloat:** 100% `"use client"` (267 kB First Load JS), 5 polling paralel tiap 30 detik, `playwright` terpasang di `dependencies` root `package.json` tanpa dipakai frontend, 46 penggunaan `any`, 30+ class Tailwind v4/`tailwindcss-animate` tidak menghasilkan CSS di Tailwind v3.

### 1.5 Audit Redis & BullMQ
- **Kondisi aktual:** `backend/src/queues/*` (`connection.js`, `queues.js`, `checker.js`, `scheduler.js`) **100% dead code** dan rusak (`connection.js` mengimpor `redis-memory-server` dari `devDependencies`, `queues.js` mengimpor `redisConnection` yang `undefined`, `scheduler.js` mencari kolom fiktif `isMonitored`).
- Satu-satunya penggunaan Redis aktif adalah `GET /api/health/ready`, yang membuka koneksi TCP/TLS baru ke Upstash pada setiap request healthcheck.
- **Kesimpulan Free Tier:** Mengaktifkan BullMQ untuk 329 target (interval 60d) menghasilkan **~4,5–10 juta perintah Redis/bulan**, menembus batas Upstash Free Tier (500.000 perintah/bulan) hanya dalam 2–3 hari.

### 1.6 Audit Docker & Bot WhatsApp (`wa-bot-riset`)
- **Root `Dockerfile`:** Rusak parah — base EOL `node:18`, menjalankan `node index.js` (file tidak ada di root), menginstal system Chromium tak terpakai, tidak memiliki `.dockerignore` sehingga `COPY . .` membocorkan `backend/.env` dan `backend/.env.upstash.local` ke image layer, berjalan sebagai `root`.
- **`deploy/railway-backend:backend/Dockerfile`:** Sudah jauh lebih baik (`node:22-bookworm-slim`, `SCREENSHOTS_ENABLED=false`), tetapi belum ada `USER node`, belum ada `HEALTHCHECK`, belum mendukung build arg Playwright opsional, dan belum di-merge ke `master`.
- **`wa-bot-riset`:** Regresi di commit `0b5eec9` menyebabkan 12/60 tes gagal, fail-open saat `ADMIN_NUMBERS` atau `API_KEY` kosong, hilangnya `crypto.timingSafeEqual`, bug `isGroupJid()` mengubah nomor ber-strip `0812-3456-7890` menjadi grup `@g.us`, `SEND_TIMEOUT_MS` tidak terpakai (risiko *deadlock* `SendQueue`), CORS salah header, dan Dockerfile masih berjalan sebagai `root`.

---

## 2. Inventarisasi Lengkap Fitur Eksisting (Feature Parity Checklist)

Seluruh fitur berikut **wajib dipertahankan** (atau diperbaiki dari kondisi rusak/mock menjadi fungsional nyata) selama refactoring.

### 2.1 Frontend — Rute, Tab, Widget & Kontrol (15 Permukaan UI)

| # | Modul / Rute | Komponen Utama | Fungsi Eksisting | Kondisi Saat Ini | Status Pasca-Refactoring |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | **Auth Gate & Login/Register** (`/`) | `app/page.tsx`, `lib/auth-context.tsx`, `LoginModal.tsx` | Login email+password, logout, sesi user, 4 peran RBAC (`super_admin`, `admin_opd`, `operator`, `executive`) | Login API jalan; token storage mismatch (`sessionStorage` vs `localStorage`); register terbuka; role `PIMPINAN` salah mapping; `LoginModal` tak terjangkau | **Dipertahankan & Diperbaiki:** 1 token helper terpadu + validasi `/api/auth/me`, register dikunci admin, RBAC 4 role akurat |
| 2 | **Navigasi Sidebar & Header** | `MonitoringSidebar.tsx`, `MonitoringHeader.tsx` | Sidebar responsif (4 grup menu, badge total app, badge aktif/non-aktif, badge SSL warn, badge OPD, badge notif), jam real-time, badge auto-refresh, popover notifikasi, menu profil & logout | Sidebar jalan; badge OPD hardcode `"8 OPD"`; popover notif mock; tombol tanggal mati; tab `settings` tak ada di sidebar | **Dipertahankan & Diperbaiki:** Rename menu "Manajemen Insiden" → **"Status Aktif & Non-Aktif"**, semua badge & popover real-time, menu Pengaturan aktif |
| 3 | **Dashboard Utama** (tab `dashboard`) | `app/page.tsx`, `StatusCard`, `StatusTrendChart`, `StatusDonutChart`, `DashboardIncidentList`, `TopUptimeWidget`, `DashboardOpdSummary` | Greeting + badge layanan normal, 5 kartu KPI status, grafik tren 7d/30d, donut distribusi status, tabel 5 layanan bermasalah terbaru + modal detail, widget Top 6 Uptime, ringkasan 5 OPD | KPI & Donut real (subjudul kartu kosong); TrendChart sintetis; tombol "Lihat Semua" mati; polling dobel 5× | **Dipertahankan & Diperbaiki:** Semua grafik & kartu dari 1 data store real-time, subjudul kartu tampil, rename istilah Insiden → Aktif/Non-Aktif |
| 4 | **Daftar Aplikasi & Uptime** (tab `uptime`) | `UptimeList.tsx`, `AddApplicationModal.tsx` | Pencarian layanan/OPD/URL, filter status (`Semua/Online/Warning/Offline`), tombol Tambah Website + dropdown OPD & custom OPD, hapus aplikasi, bar histori 30 hari + tooltip hover, tampilan latency/SSL/SLA 30H | List & delete jalan; Add modal hardcode `localhost` & salah OPD; bar 29 hari & SSL 90h palsu; tanpa edit interval; tanpa RBAC | **Dipertahankan & Diperluas:** Tambah pengaturan **interval pengecekan per website (detik)** saat tambah & edit aplikasi; data latency/SSL/30H real; RBAC admin/operator |
| 5 | **Status Aktif & Non-Aktif** *(eks Manajemen Insiden)* (tab `incidents`) | `IncidentManagementView.tsx`, `IncidentTable.tsx`, `IncidentDetailModal.tsx`, `IncidentScreenshotArchive.tsx` | Daftar riwayat status/gangguan, filter tab status, filter OPD, pencarian, drawer/modal detail (timeline catatan penanganan, bukti screenshot, ubah status & tambah catatan) | List jalan; filter OPD rusak (uppercase vs lowercase); status `"active"` terbuang; update status 500 di backend; screenshot live rusak di Vercel | **Dipertahankan & Direvisi (Wajib 2a):** Rename total "Insiden" → **"Aktif & Non-Aktif"**, fix update status + catatan + filter OPD + screenshot dari storage persisten |
| 6 | **Dashboard OPD & Detail OPD** (tab `opd` & `/opd/[id]`) | `OpdSummaryGrid.tsx`, `app/opd/[id]/page.tsx` | Kartu agregasi status per OPD (pencarian + klik buka detail OPD), halaman detail daftar aplikasi OPD, status, latency, SSL, bar 30 hari, screenshot | Grid jalan (crash jika `department` null); `/opd/[id]` tanpa auth, hardcode `localhost`, banyak placeholder | **Dipertahankan & Diperbaiki:** Auth guard aktif, hapus `localhost`, seluruh metrik dari DB nyata |
| 7 | **SSL Certificate Monitor** (tab `ssl`) | `SslMonitorView.tsx` | Daftar domain HTTPS, issuer CA, sisa hari aktif, protokol TLS, badge peringatan ≤ 30 hari, pencarian & filter (`Semua/Mendekati Kadaluarsa/Valid`) | Berfungsi nyata dari DB; tanpa empty state & loading/error state | **Dipertahankan & Disempurnakan:** Tambah empty/loading/error state & link ke data store terpadu |
| 8 | **Response Time** (tab `response_time`) | `ResponseTimeView.tsx` | Grafik latensi per periode, statistik current/avg/max/P95, pembanding beberapa aplikasi, filter OPD & pencarian | 100% simulasi `Math.random()`; filter OPD rusak; re-render berlebih tiap ketik | **Dipertahankan & Diperbaiki:** Agregasi nyata dari `monitoring_logs` & `uptime_daily_summaries` |
| 9 | **Laporan Uptime Layanan** (tab `laporan_uptime`) | `UptimeReportView.tsx` | Kartu ringkasan uptime & SLA, filter OPD, filter status SLA (`Semua/Sesuai SLA/Mendekati Batas/Melewati SLA`), pencarian, tabel layanan dengan progress bar uptime | 100% simulasi `Math.random()`; masih ada Total Downtime; Uptime Terendah tak akurat; filter OPD rusak | **Dipertahankan & Direvisi (Wajib 3a, 3b, 3c):** Tambah detail SLA (target, selisih, rumus), **hapus seluruh Total Downtime**, real-time **Uptime Terendah** dari DB |
| 10 | **Laporan Status Non-Aktif / Gangguan** *(eks Laporan Gangguan)* (tab `laporan_gangguan`) | `DisruptionReportView.tsx` | Klasifikasi penyebab gangguan, grafik tren 6 bulan, tabel rekap historis, pencarian | 100% simulasi random + angka palsu `+ 80` | **Dipertahankan & Diperbaiki:** Query nyata dari tabel riwayat status/gangguan PostgreSQL + selaraskan istilah Aktif/Non-Aktif |
| 11 | **Ekspor & Unduh Laporan** (tab `ekspor`) | `ExportReportView.tsx` | Pilih jenis laporan (Uptime/Status Non-Aktif/SSL), filter OPD, periode, format PDF/Excel/CSV, riwayat ekspor | Stub 3 baris metadata, celah XSS `document.write`, CSV formula injection | **Dipertahankan & Diperbaiki:** Data nyata dari API, tutup XSS (render aman/DOM API + sanitasi CSV), hilangkan kolom Total Downtime di ekspor Uptime |
| 12 | **Pusat Notifikasi** (tab `notifikasi`) | `NotificationsView.tsx` | Daftar riwayat notifikasi, tandai satu/semua sudah dibaca, pagination *load more* | API GET & PATCH jalan; `title: "undefined"` bug; tidak sinkron dengan lonceng header | **Dipertahankan & Diperbaiki:** Fix title di backend, sinkronkan unread count & popover dengan header |
| 13 | **User & Role** (tab `user_role`, Super Admin) | `UserRoleView.tsx`, `lib/data/users.ts` | Tabel user, tambah user, edit user, aktif/nonaktif user, tab Manajemen Role | List jalan (role salah → operator); Edit/Toggle & `GET /api/roles` 404 | **Dipertahankan & Diperbaiki:** Lengkapi `GET /api/roles`, `PATCH /api/users/:id`, field `isActive`/`departmentId`, hapus password default `'admin123'` |
| 14 | **Integrasi Sistem** (tab `integrasi`, Super Admin) | `IntegrationsView.tsx`, `lib/data/integrations.ts` | Kartu integrasi (WA Bot, SMTP, Webhook), panel konfigurasi, tombol uji kirim | Mock statis; tes WA hit `localhost:3005`; SMTP/Webhook 404; simpan tak berfungsi | **Dipertahankan & Diperbaiki:** Mount `/api/integrations/*` ber-auth admin, tes WA via proxy backend, hapus nomor HP hardcode |
| 15 | **Audit Trail & Pengaturan** (tab `audit_trail`, `settings`, Super Admin) | `AuditTrailView.tsx`, `SettingsView.tsx` | Tabel rekam jejak aktivitas + modal detail; info akun, pengaturan global retensi & monitoring | Audit trail mock; SettingsView tak terjangkau & tidak persisten | **Dipertahankan & Diaktifkan:** Catat mutasi penting ke `audit_logs`, tampilkan tab Pengaturan untuk Super Admin termasuk konfigurasi **Retensi Screenshot (14 / 30 hari)** |

### 2.2 Backend API, Workers & Bot WhatsApp Eksisting
- **API Endpoints (17 mounted + 5 unmounted di `integrations.routes.js`):**
  - Auth: `POST /api/auth/login`, `POST /api/auth/register` (ubah jadi admin-only atau hapus jika redundan dengan `POST /api/users`), tambah `GET /api/auth/me`.
  - Users: `GET /api/users`, `POST /api/users` (+ tambah `PATCH /api/users/:id`, `GET /api/roles`).
  - Applications: `GET /api/applications`, `POST /api/applications`, `PUT /api/applications/:id`, `DELETE /api/applications/:id`, `GET /api/applications/status-bot` (lindungi dengan API key bot).
  - Status/Incidents: `GET /api/incidents`, `GET /api/incidents/:id`, `POST /api/incidents`, `PUT /api/incidents/:id/status` (+ alias rute `/api/status-events` bila diperlukan; jaga kompatibilitas penuh).
  - Notifications: `GET /api/notifications`, `PATCH /api/notifications/:id/read`.
  - Screenshots: `GET /api/screenshot` (opsional/terproteksi), tambah static/authenticated route `/api/screenshots/:id/file` atau storage URL.
  - Reports & Settings (baru untuk menggantikan mock): `GET /api/reports/uptime`, `GET /api/reports/response-time`, `GET /api/reports/disruptions`, `GET /api/audit-logs`, `GET/PUT /api/settings/retention`.
  - Integrations (mount dengan auth Super Admin): `POST /api/integrations/test-smtp`, `POST /api/integrations/test-webhook`, `POST /api/integrations/test-whatsapp`, `GET /api/integrations/whatsapp/config`, `GET /api/integrations/whatsapp/groups`.
  - Health: `GET /api/health/live`, `GET /api/health/ready`.
- **4 Background Workers:** `uptimeWorker` (cek ketersediaan + agregasi harian + deteksi transisi status + trigger WA alert), `sslWorker` (cek sertifikat TLS/SSL + alert kedaluwarsa), `monitoringWorker` (capture screenshot WebP Playwright), `retentionWorker` (pembersihan log lama + **auto-delete file & DB screenshot 14/30 hari**).
- **WhatsApp Bot (`wa-bot-riset`, Baileys v7):**
  - Gateway HTTP: `GET /health`, `GET /api/status`, `GET /api/metrics`, `GET /api/groups`, `POST /api/send-wa` (single/multi target, chunking pesan panjang, antrean anti-ban berprioritas, pelacakan delivery ACK `t1 - t0`).
  - 8 Perintah Chatbot (+ alias): `!help`, `!ping`, `!status`, `!down`, `!warning`, `!cek <nama/url>`, `!id`, `!grup`, `!info`.

---

## 3. Evaluasi Tech Stack (Wajib Free-Tier Friendly)

Prinsip evaluasi: **kecepatan & akurasi maksimal**, **bebas melanggar kuota Free Tier**, dan **minim penulisan ulang (`/ponytail`)**.

### 3.1 Matriks Keputusan Teknologi

| Komponen | Stack Saat Ini | Keputusan | Rekomendasi & Alasan Teknis (Free-Tier Math) |
| :--- | :--- | :---: | :--- |
| **Frontend Framework** | Next.js `14.2.35` + React 18 + Tailwind v3 + Recharts | **KEEP + CLEAN** | Tetap pakai Next.js 14.2.35+ (pin `>=14.2.35` untuk patch CVE-2025-29927). **Hapus `playwright`** dari root `package.json`. Tambah `next/dynamic` per tab dan satukan 5 polling → 1 shared fetch/SSE (menghemat ~80% request API & bandwidth Vercel Hobby 100 GB/bulan). |
| **Backend Framework** | Express 5.2.1 + Node.js 22+ LTS | **KEEP** | Express 5 sudah cukup cepat untuk ratusan target & puluhan operator. Migrasi ke Fastify/Hono tidak memberi gain berarti dibanding risiko regresi (*Ponytail YAGNI*). Tambah `helmet` & `express-rate-limit` (in-memory). |
| **HTTP Checker Engine** | `axios` 1.20 (tanpa pooling terpadu, 1x attempt, header Chrome spoofed) | **REPLACE** | Ganti dengan **`undici` (built-in Node.js 20+/22+ `fetch` / `undici.Pool`/`Agent`)** — **0 dependensi baru**, HTTP keep-alive & DNS reuse bawaan, `AbortSignal.timeout()` presisi, `redirect: "manual"` terkontrol, 2–3× lebih hemat RAM daripada `axios` pada 329 target paralel. |
| **Password Hashing** | `bcrypt` (native C++) **DAN** `bcryptjs` (pure JS) | **CONSOLIDATE** | Hapus native `bcrypt`, gunakan satu library **`bcryptjs`** saja. Menghapus ketergantungan build native C++ (`node-gyp`) di Windows lokal & image Docker Linux slim (tetap kompatibel penuh dengan hash `$2a$`/`$2b$` yang sudah tersimpan di DB!). |
| **Redis & BullMQ** | `ioredis` + `bullmq` + `redis-memory-server` + Upstash Free | **REMOVE (Wajib untuk Free Tier)** | BullMQ saat ini **100% dead code**. Jika diaktifkan untuk 329 app/60d → **4,5–10 juta perintah/bulan** (melebihi Upstash Free 500k/bulan dalam 3 hari!). Ganti sepenuhnya dengan **in-process due-based scheduler + concurrency semaphore** di Node.js (0 Redis command, < 60 MB RAM, ketahanan data tetap di PostgreSQL). Hapus `bullmq`, `ioredis`, `redis-memory-server`, `node-cron`, dan `backend/src/queues/*`. |
| **Database & ORM** | PostgreSQL 18 (lokal) / Supabase Free (500 MB) + Prisma 6 | **KEEP + OPTIMIZE** | Tetap pakai PostgreSQL + Prisma 6 singleton (`connection_limit=5`, `schema=aptika`). Tambah **7 indeks wajib**. Untuk menjaga DB < 500 MB: simpan `monitoring_logs` mentah `48–72 jam` (default interval `300s` = hanya ~18 MB/hari → 72 jam ≈ 54 MB), simpan `uptime_daily_summaries` permanen (~120 KB/bulan). |
| **Screenshot Engine & Storage** | Playwright Chromium (selalu menyala, tulis ke `public/screenshots/` di Git) | **OPTIMIZE + STORAGE ADAPTER** | **Lokal:** Playwright lazy launch (tutup browser otomatis setelah batch selesai agar RAM langsung bebas ~250 MB!), tulis ke `SCREENSHOTS_DIR` (`storage/screenshots`, gitignored) + auto-cleanup 14/30 hari. **Cloud Free Tier:** dukung adapter tipis (`local` disk/volume **atau** **Supabase Storage Free 1 GB** — 329 app × ~60 KB WebP ≈ 20 MB/siklus, cukup untuk retensi 14–30 hari tanpa volume berbayar!). Hapus 410 `.webp` dari Git. |
| **WhatsApp Bot** | `wa-bot-riset` (`@whiskeysockets/baileys` + Express 5) | **KEEP + HARDEN** | Baileys jauh lebih hemat RAM (~70–100 MB) dibanding Puppeteer/Chromium (~400+ MB), ideal untuk Free Tier. Wajib perbaiki 12 tes gagal, fail-closed auth, bug `isGroupJid`, dan `SEND_TIMEOUT_MS`. |
| **Docker & Hosting** | Root `Dockerfile` rusak; `backend/Dockerfile` hanya di branch lain | **STANDARDIZE** | Hapus root `Dockerfile`; standarisasi `backend/Dockerfile` (non-root, multi-stage, opsional Chromium build-arg) & `wa-bot-riset/Dockerfile` (non-root, `/data` volume) + `docker-compose.yml` lokal (Postgres 18 + Backend + profil `wa-bot`, tanpa Redis). |

### 3.2 Estimasi Konsumsi Kuota Free Tier (Target: 329–500 Aplikasi)

| Layanan Free Tier | Batas Kuota Gratis | Estimasi Pemakaian Pasca-Refactoring | Margin Aman |
| :--- | :--- | :--- | :---: |
| **Vercel Hobby** (Frontend) | 100 GB bandwidth/bln, 45 mnt build/bln | < 5 GB/bln (tanpa 47 MB screenshot di static deploy + 1 shared polling) | > 95% sisa |
| **Supabase Free — PostgreSQL** | 500 MB storage, Session Pooler terbatas | ~80–150 MB (log mentah 48–72 jam + ringkasan harian permanen + 7 indeks, `connection_limit=5`) | > 70% sisa |
| **Supabase Free — Storage** *(opsional untuk screenshot cloud)* | 1 GB storage, 2 GB egress/bln | ~60–250 MB (WebP quality 70 + auto-cleanup 14/30 hari, capture saat Non-Aktif + harian) | > 75% sisa |
| **Upstash Redis** | 500.000 cmd/bln | **0 cmd/bln (TIDAK DIPERLUKAN LAGI)** | 100% hemat |
| **Backend Worker Host** (Railway Free/Trial / Oracle Free VM / Server Lokal Diskominfo) | 512 MB RAM (min) | ~80–120 MB RAM (tanpa Chromium idle; +200 MB sementara hanya saat batch screenshot berjalan lalu dilepas) | Aman di 512 MB |

---

## 4. Pendekatan Arsitektur yang Dipertimbangkan (Approaches)

1. **Pendekatan A — Full Rewrite (mis. Hono + Drizzle + Vite SPA + Go Worker):**
   - *Trade-off:* Kode sangat bersih dari nol, namun memakan waktu 4–8 minggu, risiko tinggi kehilangan fitur eksisting dari 15 layar UI + bot WA, serta bertentangan langsung dengan prinsip `/ponytail` (*keep the codebase's existing layers & conventions*). **Ditolak.**
2. **Pendekatan B — Full Serverless (Vercel API + Vercel Cron + Upstash Redis/QStash):**
   - *Trade-off:* Tidak butuh server persisten, tetapi Vercel Hobby Cron dibatasi (tidak mendukung interval kustom per detik 30d/60d), Playwright tidak muat batas 250 MB serverless, Baileys WA tidak bisa berjalan di serverless, dan Redis menembus kuota gratis. **Ditolak.**
3. **Pendekatan C — Modular Strangler Refactoring pada Stack Eksisting + Penghapusan Bloat Redis/BullMQ (TERPILIH):**
   - *Arsitektur:* Mempertahankan Next.js App Router (FE), Express 5 + Prisma 6 + PostgreSQL (BE), dan Baileys (`wa-bot-riset`), menyatukan branch kerja ke `master`, menghapus kode mati (BullMQ/Redis, `monitor.js`, root `Dockerfile`, 410 `.webp` di Git), lalu merefactor per modul secara vertikal melalui 4 fase teruji (Foundation/Security/DB → Real-Time Checker & Retention → UI Status Aktif/Non-Aktif & Laporan Uptime/SLA → WA Bot & Docker/Free-Tier Deploy).
   - *Mengapa terpilih:* Risiko regresi paling rendah, 100% kompatibel dengan `/ponytail` dan pengembangan lokal terlebih dahulu, setiap fase menghasilkan sistem yang berjalan dan lulus tes secara independen.

---

## 5. Strategi Stabilitas Refactoring dengan Skill `/ponytail`

Agar eksekusi refactoring menggunakan `/ponytail` (level `full`) tetap **stabil, bersih, dan minim bug**, seluruh pelaksana wajib mematuhi 7 kaidah berikut:

1. **Gunakan `/ponytail full` dengan Guardrail Ketat ("Never Cut"):**
   - Ponytail *melarang* pemotongan pada: **validasi di batas kepercayaan (*trust boundary*), keamanan (auth/RBAC/SSRF/XSS), penanganan error pencegah kehilangan data, dan seluruh Daftar Revisi Wajib**.
   - Ponytail *mendorong* penghapusan kode mati (*deletion beats addition*): hapus `src/queues/*`, `monitor.js`, `backend-integration.patch`, `wa-bot-lama`, `bcrypt` ganda, `playwright` di root `package.json`, dan semua `Math.random()` laporan.
2. **Blast-Radius Checklist Sebelum Setiap Edit:**
   - Sebelum mengubah fungsi/endpoint/tipe bersama, wajib grep seluruh pemanggil (*callers*), tes, dan fixture (mis. sebelum mengubah istilah `Insiden` atau status API, pastikan WA Bot, `NotificationsView`, `IncidentTable`, dan `DisruptionReportView` semuanya terpetakan).
3. **Zero-Regresi Lewat Characterization & Red-Green TDD:**
   - Setiap tugas pada plan mengikuti siklus `writing-plans`: tulis tes yang gagal → verifikasi gagal → implementasi minimal paling bersih → verifikasi lulus → commit kecil atomik.
   - Tidak ada satu pun *helper* non-trivial (validator HTTP, scheduler interval, kalkulasi SLA, auto-cleanup file, auth/RBAC middleware) tanpa unit test `node --test`.
4. **Kompatibilitas Mundur Sementara (*Safe Migration Window*):**
   - Pada perubahan **"Insiden" → "Aktif & Non-Aktif"**, nama tabel PostgreSQL (`incidents`) dan endpoint `/api/incidents` tetap dipertahankan sebagai lapisan persistensi internal/alias sementara di backend agar data historis Supabase dan bot WA tidak putus, sementara seluruh label UI, status tampilan, dan kontrak API terstandarisasi ke klasifikasi **Aktif / Non-Aktif**.
5. **Satu Shared Module per Tanggung Jawab (Anti-Duplikasi):**
   - Frontend: satu `lib/api-client.ts` (mengelola `API_URL`, header `Authorization` dari `sessionStorage`, cek `res.ok`, auto-logout pada 401) dan satu `lib/monitoring-store.tsx` (menggantikan 5 polling paralel!).
   - Backend: satu `src/db/prisma.js` singleton, satu `src/checker/httpValidator.js`, satu `src/security/urlGuard.js`, satu `src/storage/screenshotStorage.js` (maksimal 2 fungsi: `saveScreenshot` & `deleteScreenshot`).
6. **Debt Ledger Transparan (`shortcut:`):**
   - Setiap kompromi sadar demi kesederhanaan/Free Tier (mis. *in-memory rate limiter*, *in-process due scheduler*) wajib diberi komentar format Ponytail: `// shortcut: <batas>, <kapan upgrade>` agar mudah diaudit via `/ponytail-debt`.
7. **Verification Gate Sebelum Lanjut Fase Berikutnya:**
   - Setiap fase hanya boleh dinyatakan selesai bila seluruh perintah berikut lulus (`exit 0`):
     - Backend: `npm test` + `npx prisma validate`
     - Frontend: `npx tsc --noEmit` + `npm run lint` + `npm run build`
     - Bot (Fase 4): `cd wa-bot-riset && npm test` (60/60 pass)
     - Smoke test lokal end-to-end (login → daftar app → edit interval → cek HTTP nyata → status Aktif/Non-Aktif → Laporan Uptime & SLA → auto-cleanup screenshot).

---

## 6. Spesifikasi Teknis Rinci — Daftar Revisi Wajib (100% Coverage)

### Revisi 1a — Mesin Validasi Respons Aplikasi (Anti *False Negative*)

**Masalah Eksisting:** `uptimeWorker.js` hanya memanggil `axios.get` dengan header Chrome palsu, mengikuti semua redirect otomatis, menolak semua status `>= 400`, tanpa retry, sehingga 5 kasus nyata (`SSO`, `PSTR Jabar`, `Sitenor`, `DIBA PKLK`, `WJYIP`) salah terbaca *down*.

**Desain Modul `backend/src/checker/httpValidator.js`:**
1. **Transport & Header Bersih:** Menggunakan `undici` / Node built-in `fetch` dengan `Agent` keep-alive, `User-Agent: APTIKA-Monitor/2.0 (+https://diskominfo.jabarprov.go.id)`, `Accept: text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8` (tanpa header Chrome spoofed yang memicu Keycloak HTTP 500 pada `sso.digitalservice.jabarprov.go.id`). Mendukung opsional custom header resmi (`MONITOR_BYPASS_HEADER_NAME` / `MONITOR_BYPASS_HEADER_VALUE` dari env, mis. `X-APTIKA-Monitor-Token` untuk aturan whitelist resmi Cloudflare WAF Diskominfo — **tanpa bypass/solving challenge**).
2. **Inspeksi Redirect Terkontrol (`redirect: "manual"`, maks 5 hop):**
   - Mencatat setiap hop redirect.
   - Jika hop awal merespons `301/302/303/307/308` ke domain berbeda yang bersifat SSO/Login (`location` mengandung `/login`, `/auth`, `/realms/`, `/sso`, atau `followRedirects: false` pada aplikasi SSO seperti `smartjabar.jabarprov.go.id`), validator memverifikasi bahwa server asal merespons valid dalam batas waktu dan **tidak** menganggap error OIDC session-less pada hop eksternal sebagai server asal mati!
   - Jika redirect tetap satu domain (mis. `http://` → `https://` atau `/` → `/beranda`), validator mengikuti hingga 5 hop dan memvalidasi respons halaman akhir.
3. **Klasifikasi Respons Aplikasi Berjenjang (Bukan Sekadar Ping):**

| Kondisi Respons Aktual | Status Aplikasi | `isUp` | `checkReason` / Keterangan Diagnostik |
| :--- | :---: | :---: | :--- |
| `HTTP 200–299` (+ cocok `expectedKeyword` bila diisi) & latency ≤ `WARNING_THRESHOLD_MS` (5000ms) | `ONLINE` | `true` | `HTTP <code > OK — halaman merespons normal` |
| `HTTP 200–299` tapi latency > 5000ms | `WARNING` | `true` | `Respons lambat (<ms>ms)` |
| `HTTP 301/302/303/307/308` menuju halaman login/SSO valid (atau sesuai `followRedirects: false`) | `ONLINE` | `true` | `Redirect valid ke halaman autentikasi (<statusCode>)` |
| `HTTP 401` atau `HTTP 403` **DENGAN** indikator WAF/Auth aktif (`cf-mitigated: challenge` / `server: cloudflare` bukan `52x`, atau status ada dalam `acceptedStatuses` per aplikasi, mis. PSTR Jabar, Sitenor, DIBA PKLK, WJYIP) | `ONLINE` *(dengan flag `wafProtected: true`)* | `true` | `Aktif (Dilindungi WAF/Autentikasi — HTTP <code >; disarankan whitelist IP/header monitor)` |
| `HTTP 200` tapi gagal mencocokkan `expectedKeyword` (jika diisi) atau body kosong/error page eksplisit | `OFFLINE` | `false` | `Keyword wajib "<kw>" tidak ditemukan pada respons` |
| `HTTP 500–599` (termasuk Cloudflare origin errors `520–526`), `HTTP 404` / `410` (bila bukan di `acceptedStatuses`), `ENOTFOUND`, `ECONNREFUSED`, `ETIMEDOUT`, TLS fatal error | `OFFLINE` | `false` | Pesan error spesifik (mis. `Origin Unreachable (HTTP 521)` / `DNS tidak ditemukan` / `Timeout 10s`) |

4. **Validasi Konten Ringan:** Membaca maksimal 32 KB pertama body respons (streaming abort agar hemat RAM & bandwidth) untuk memeriksa: (a) respons tidak kosong pada `200 text/html`, dan (b) kecocokan `expectedKeyword` jika dikonfigurasi per aplikasi.
5. **Flap Dampening (2-Step Confirmation Retry):** Jika percobaan pertama gagal (timeout / `5xx` / network error), validator melakukan **1 kali retry cepat setelah jeda 2 detik** sebelum menyatakan layanan `OFFLINE` / `Non-Aktif`. Mencegah *false negative* akibat kedipan jaringan sesaat.
6. **Keamanan SSRF:** Sebelum melakukan request (dan pada setiap redirect hop), `urlGuard.assertSafeTargetUrl(url)` memastikan skema hanya `http:`/`https:` dan menolak IP privat/loopback/link-local (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`) kecuali diizinkan eksplisit lewat `ALLOW_PRIVATE_TARGETS=true` khusus pengujian lokal.

### Revisi 1b — Peningkatan Kecepatan & Akurasi Real-Time

1. **Scheduler *Non-Overlapping* Berbasis Jadwal (`tick` tiap 5 detik):**
   - Menghapus `setInterval(runUptimeCheck, 60000)` yang selalu overlap.
   - Setiap 5 detik (dengan guard `isTickRunning`), scheduler mencari aplikasi aktif yang **jatuh tempo** (`lastCheckedAt IS NULL OR now - lastCheckedAt >= intervalSeconds * 1000`).
   - Aplikasi jatuh tempo dieksekusi menggunakan **worker pool berbatas (`CONCURRENCY = 25`, dapat dikonfigurasi via `CHECK_CONCURRENCY`)** di atas satu `undici` Agent keep-alive dengan timeout `10.000 ms` (turun dari 15s agar tidak menyumbat pool).
   - Estimasi: 329 aplikasi dicek penuh dalam **~5–10 detik** (bukan 70–255 detik seperti sekarang).
2. **Persistensi Real-Time & Atomic Summary:**
   - Setiap hasil cek langsung memperbarui kolom real-time pada `Application`: `status`, `lastCheckedAt`, `lastLatencyMs`, `lastStatusCode`, `lastCheckReason`, `isWafProtected`.
   - `UptimeDailySummary` diperbarui secara atomik menggunakan **`upsert` + perhitungan *running average* sebenarnya**:
     `newAvg = Math.round(((oldAvg * oldSuccess) + responseTimeMs) / (oldSuccess + 1))` (untuk cek sukses), dengan tanggal terkunci pada zona waktu **WIB (`Asia/Jakarta`)** agar batas hari konsisten di server UTC (Railway) maupun lokal Windows.
   - **Auto-Recovery (Pemulihan Otomatis):** Ketika aplikasi berstatus `Non-Aktif` (`OFFLINE`) kembali terdeteksi `Aktif` (`ONLINE`/`WARNING`), worker otomatis menutup tiket/status gangguan aktif (`status = 'resolved'`, `resolvedAt = now`, hitung `duration` aktual, tambah entri timeline `"Layanan terdeteksi kembali Aktif secara otomatis"`).
3. **Pembaruan Real-Time di Frontend (Hemat Request):**
   - Backend menyediakan `GET /api/events/status` (Server-Sent Events / SSE opsional dengan heartbeat 25s) **atau** satu shared React provider `MonitoringDataProvider` yang melakukan *polling* tunggal setiap 15–30 detik (dengan `document.visibilityState === 'visible'` check sehingga tab latar tidak memboroskan kuota!) + *immediate refresh* setelah mutasi. Menghilangkan 5 polling paralel yang ada sekarang.

### Revisi 1c — Pengaturan Interval Pengecekan per Website (Satuan Detik)

- **Database:** Menggunakan kolom **`Application.intervalSeconds`** yang sudah ada di `schema.prisma:72` (default ubah atau pertahankan `300` detik untuk 329 app agar ramah kuota Supabase 500 MB; setiap aplikasi dapat diatur bebas dalam rentang **`30` hingga `86400` detik**).
- **API:**
  - `POST /api/applications` dan `PUT /api/applications/:id` menerima dan memvalidasi `intervalSeconds` (`integer`, min `30`, max `86400`, default `300`), plus `acceptedStatuses` (opsional, mis. `["401","403"]`), `followRedirects` (boolean, default `true`), `expectedKeyword` (opsional), dan `slaTargetPercent` (decimal, default `99.50`).
  - Menambahkan `PATCH /api/applications/:id/interval` (opsional, atau cukup gunakan `PUT /api/applications/:id` — **pilih `PUT /api/applications/:id` saja sesuai prinsip Ponytail!**).
- **UI:**
  - `AddApplicationModal.tsx`: Tambah input **Interval Pengecekan (detik)** dengan preset cepat (`30d`, `60d`, `300d (5 mnt)`, `600d (10 mnt)`, atau angka kustom detik) + info estimasi frekuensi.
  - `UptimeList.tsx`: Tampilkan badge interval saat ini pada setiap baris layanan (mis. `Cek tiap 60d`) dan tambahkan tombol **Edit Pengaturan Website** (memakai modal yang sama `ApplicationFormModal` untuk Create & Edit agar tidak menduplikasi form — Ponytail!).

### Revisi 2a — Perubahan Istilah "Insiden" → Status "Aktif & Non-Aktif"

**Aturan Penamaan & Klasifikasi Konsisten di Seluruh Dashboard & Laporan:**

| Istilah / Status Lama | Istilah / Status Baru (UI & Laporan) | Makna Operasional |
| :--- | :--- | :--- |
| Menu `Manajemen Insiden` | **`Status Aktif & Non-Aktif`** | Daftar pemantauan status ketersediaan & penanganan layanan bermasalah |
| Header `Manajemen Insiden & Gangguan` / Tag `Tiket Insiden` | **`Manajemen Status Aktif & Non-Aktif`** / Tag **`Status Layanan`** | Konsisten di `app/page.tsx` |
| Tab filter: `Semua Insiden / Aktif / Selesai / Disupresi` | **`Semua Status` / `Non-Aktif (Gangguan)` / `Aktif (Pulih)` / `Pemeliharaan`** | Memetakan secara jelas status layanan **Aktif** (normal/pulih, termasuk `resolved`) vs **Non-Aktif** (sedang down/gangguan, termasuk `open`/`active`/`investigating`) |
| Widget Dashboard: `Aplikasi dengan Gangguan Terbaru` / `Lihat Semua Gangguan →` | **`Status Layanan Non-Aktif Terbaru`** / **`Lihat Semua Status Aktif & Non-Aktif →`** (terhubung ke tab) | Tombol navigasi benar-benar bekerja |
| Kolom Laporan Uptime: `Jumlah Insiden` | **`Frekuensi Non-Aktif`** | Jumlah kejadian layanan menjadi Non-Aktif dalam periode laporan |
| Halaman `Laporan Gangguan & Disruption` / `Total Insiden` / `Jumlah Insiden` | **`Laporan Status Non-Aktif`** / **`Total Kejadian Non-Aktif`** / **`Jumlah Non-Aktif`** | Mengganti seluruh copy "Insiden" di `DisruptionReportView.tsx` & `ExportReportView.tsx` |
| Modal / Drawer Detail: `Tiket Insiden`, `Selesaikan Insiden` | **`Detail Status Layanan`**, **`Tandai Kembali Aktif`** | Konsisten di `IncidentDetailModal.tsx` & `IncidentManagementView.tsx` |
| Kartu KPI Dashboard | Tetap menampilkan ringkasan jelas: `Total Aplikasi`, **`Aktif (Online)`**, `Peringatan (Warning)`, **`Non-Aktif (Offline)`**, `Pemeliharaan` | Menghubungkan langsung istilah Aktif & Non-Aktif ke seluruh dashboard |
| Pusat Notifikasi | `Pusat Notifikasi` — `"Notifikasi perubahan status Aktif & Non-Aktif layanan"` | Selaras dengan `NotificationsView.tsx` & `MonitoringHeader.tsx` |

- **Kompatibilitas Backend & Database (Ponytail):**
  - Tabel DB `incidents` dan endpoint `/api/incidents` dipertahankan tanpa *destructive table rename* (mencegah kehilangan data produksi Supabase).
  - Status di API dinormalisasi: menerima dan mengembalikan `serviceStatus: "ACTIVE" | "INACTIVE"` di samping `status: "resolved" | "open" | "investigating"` (`"active"` dari DB lama dinormalisasi ke Non-Aktif / `"open"` agar tidak pernah terbuang oleh filter!).

### Revisi 2b — Penghapusan Otomatis Hasil Screenshot (*Auto-Cleanup* 14 Hari / 30 Hari)

1. **Decoupling Schema (`schema.prisma`):**
   - Tambahkan `applicationId Int @map("application_id")` dan `storageProvider String @default("local")` pada model `Screenshot`.
   - Ubah `monitoringLogId` menjadi `BigInt?` dengan `onDelete: SetNull` (bukan `Cascade`), dan tambahkan relasi `application Application @relation(..., onDelete: Cascade)` + indeks `@@index([createdAt])` & `@@index([applicationId, createdAt])`.
   - **Mengapa kritis:** Tanpa perubahan ini, pembersihan `MonitoringLog` harian (48–72 jam demi kuota 500 MB Supabase) akan ikut menghapus record `Screenshot` sebelum mencapai umur 14/30 hari!
2. **Kebijakan Retensi Terkonfigurasi (14 Hari atau 30 Hari):**
   - Environment variable `SCREENSHOT_RETENTION_DAYS` menerima nilai valid **`14`** (2 minggu, default) atau **`30`** (1 bulan).
   - Dapat juga disimpan/diubah oleh Super Admin melalui tabel `SystemSetting` (atau kunci `screenshot_retention_days` di DB) dari halaman `SettingsView` sehingga operator bisa memilih antara **14 Hari (2 Minggu)** atau **30 Hari (1 Bulan)** tanpa redeploy.
3. **Mekanisme Auto-Cleanup (`retentionWorker.js`):**
   - Hapus blok pembersihan 12 jam yang bertabrakan dari `uptimeWorker.js:189-203`.
   - `retentionWorker.js` (berjalan saat startup + setiap 6 jam dengan guard `isRunning`) melaksanakan 2 tugas terpisah:
     1. **Pembersihan Log Mentah:** Hapus `MonitoringLog` lebih tua dari `LOG_RETENTION_HOURS` (default `72` jam / 3 hari; tidak memengaruhi `UptimeDailySummary` maupun `Screenshot`).
     2. **Auto-Cleanup Screenshot (DB + File Fisik):**
        - Query seluruh baris `Screenshot` dengan `createdAt < now - SCREENSHOT_RETENTION_DAYS * 86400000`.
        - Hapus file fisiknya melalui `screenshotStorage.deleteFile(filePath)` (baik dari folder lokal `SCREENSHOTS_DIR` dengan *path containment check* agar aman dari traversal, maupun dari Supabase Storage bucket bila mode `supabase`), lalu hapus barisnya di DB.
        - **Sweep File Yatim (*Orphan Disk Sweep*):** Khusus storage lokal `SCREENSHOTS_DIR`, pindai file `.webp` yang `mtimeMs` lebih tua dari cutoff `SCREENSHOT_RETENTION_DAYS` dan tidak tercatat di DB, lalu hapus agar ruang disk benar-benar kembali lega!
        - Nama file screenshot diberi timestamp per capture (mis. `<opd>/<slug>-<YYYYMMDD-HHmm>.webp`) agar riwayat 14/30 hari tidak saling menimpa, sementara tampilan terbaru mengambil `ORDER BY createdAt DESC LIMIT 1`.
4. **Perbaikan `monitoringWorker.js`:**
   - Perbaiki *race condition* 4-browser zombie menggunakan shared `browserLaunchPromise`.
   - Gunakan `SCREENSHOTS_DIR` env (default `path.resolve(__dirname, "../../storage/screenshots")`, diabaikan `.gitignore`), tambahkan flag Linux `--no-sandbox --disable-dev-shm-usage`, kualitas WebP `70`, dan **tutup instance Chromium setiap kali batch selesai** agar menghemat ~250 MB RAM saat idle.

### Revisi 3a, 3b, 3c — Halaman Laporan Uptime & SLA (`UptimeReportView.tsx` + `GET /api/reports/uptime`)

1. **Endpoint Agregasi Real-Time (`GET /api/reports/uptime`):**
   - Query parameter: `days` (default `30`, opsi `7 | 30 | 90`), `opd` (opsional, *case-insensitive*), `slaStatus` (`all | compliant | at_risk | breached`), `search`.
   - Sumber data **100% PostgreSQL nyata** (`Application` JOIN `Department` LEFT JOIN agregasi `UptimeDailySummary` dalam rentang `days` hari terakhir + jumlah kejadian Non-Aktif dari `Incident` dalam periode sama).
   - **Rumus Uptime Aktual per Aplikasi:**
     - `totalChecks = SUM(uptime_daily_summaries.total_checks)`
     - `successfulChecks = SUM(uptime_daily_summaries.successful_checks)`
     - Jika `totalChecks > 0`: `uptimePercent = Number(((successfulChecks / totalChecks) * 100).toFixed(2))`
     - Jika `totalChecks === 0`: `uptimePercent = null`, `measurementState = "unmeasured"` (label UI: **`Belum Diukur`** — **TIDAK** pernah memalsukan `0.00%` atau `100.00%`!).
   - **Rumus Detail SLA per Aplikasi:**
     - `slaTargetPercent`: nilai dari `app.slaTargetPercent` (default **`99.50%`**).
     - `slaDeltaPercent`: `Number((uptimePercent - slaTargetPercent).toFixed(2))` (mis. `+0.35%` atau `-1.20%`).
     - Klasifikasi **Status SLA** (konsisten & eksplisit):
       - `uptimePercent === null` → `unmeasured` (`Belum Diukur`)
       - `uptimePercent >= slaTargetPercent` → `compliant` (**`Sesuai SLA`** — memenuhi target ≥ 99,50%)
       - `uptimePercent >= slaTargetPercent - 0.5` → `at_risk` (**`Mendekati Batas`** — 99,00%–99,49%, peringatan dini)
       - `uptimePercent < slaTargetPercent - 0.5` → `breached` (**`Melewati SLA`** — < 99,00%, melanggar batas toleransi SLA)
   - **Perhitungan Real-Time Kartu Ringkasan (Backend & Frontend Konsisten):**
     - **Rata-rata Uptime Global:** rata-rata `uptimePercent` dari seluruh layanan yang sudah terukur (`totalChecks > 0`).
     - **Layanan Sesuai SLA:** jumlah layanan berstatus `compliant` (beserta persentase terhadap total terukur).
     - **Layanan Melewati SLA:** jumlah layanan berstatus `breached` (beserta jumlah `at_risk` di subteks).
     - **Uptime Terendah (Revisi 3c):** diambil dari layanan aktif dengan `totalChecks > 0` yang memiliki `uptimePercent` paling rendah secara real-time (urut `uptimePercent ASC, totalChecks DESC`). Menampilkan persentase aktual, nama aplikasi, kode OPD, serta jumlah cek (`sukses/total`) sehingga tidak pernah lagi memunculkan angka `0.00%` palsu akibat error ping/belum dicek!
2. **Penghapusan Total Downtime (Revisi 3b):**
   - **HAPUS** kartu ringkasan **`Total Downtime (Jam)`** dari grid atas `UptimeReportView.tsx` (diganti kartu **`Layanan Sesuai SLA`** sehingga 4 kartu menjadi: `Rata-rata Uptime Global`, `Layanan Sesuai SLA`, `Layanan Melewati SLA`, `Uptime Terendah`).
   - **HAPUS** kolom **`Total Downtime`** dari tabel `UptimeReportView.tsx` dan fungsi helper `formatDowntime()`.
   - **HAPUS** kolom `Total Downtime` dari hasil ekspor Laporan Uptime (`ExportReportView.tsx`).
3. **Penambahan Detail Informasi SLA (Revisi 3a):**
   - Tambahkan **Panel Informasi SLA** (dapat dilipat/buka) di bagian atas tabel yang menjelaskan secara transparan:
     - **Target SLA Standar:** `99.50%` (dapat dikustomisasi per aplikasi).
     - **Rumus Perhitungan:** `Uptime (%) = (Cek Berhasil / Total Cek) × 100%` berdasarkan pemeriksaan respons aktual HTTP/HTTPS.
     - **Kriteria Status:** `Sesuai SLA` (≥ Target), `Mendekati Batas` (Target − 0,50% s.d. < Target), `Melewati SLA` (< Target − 0,50%).
   - Pada **tabel layanan**, tampilkan kolom:
     1. `Aplikasi` (nama + status real-time Aktif/Non-Aktif + info WAF jika ada)
     2. `Perangkat Daerah` (kode + nama OPD, dropdown filter diambil dinamis dari daftar OPD database, *case-insensitive*)
     3. `Uptime Aktual (%)` (progress bar + angka `xx.xx%` + rasio `sukses/total cek`)
     4. `Target SLA (%)` (`99.50%`)
     5. **`Selisih SLA`** (`+0.42%` hijau / `-1.15%` merah — memperlihatkan selisih ketercapaian secara langsung!)
     6. **`Frekuensi Non-Aktif`** (pengganti `Jumlah Insiden`)
     7. **`Status SLA`** (badge `Sesuai SLA` / `Mendekati Batas` / `Melewati SLA` / `Belum Diukur` + klik/expand detail perhitungan per baris)
   - Tambah **auto-refresh real-time** (mengikuti interval global 30 detik + tombol refresh manual + indikator waktu pembaruan terakhir WIB).

---

## 8. Keputusan Desain Hasil Builder Check *(Builder Calls — Dapat Disesuaikan Sebelum Coding)*

Bagian ini menutup seluruh celah ambiguitas lintas-plan yang ditemukan melalui *Superpowers Builder Check* agar setiap plan di `docs/superpowers/plans/` memiliki kontrak yang tegas tanpa tebakan:

1. **Taksonomi Role RBAC & Cakupan OPD (4 Role Kanonik):**
   - Migrasi `roles` ke 4 role kanonik (idempoten, menjaga kompatibilitas data eksisting):
     - `ADMIN` (`super_admin`): Baca & tulis penuh seluruh sistem (user, role, aplikasi, interval, SLA, status, integrasi, pengaturan retensi, audit log).
     - `ADMIN_OPD` (`admin_opd`, memetakan legacy `OPERATOR_OPD`): Baca seluruh 46 OPD/329 aplikasi; mutasi **dibatasi pada `departmentId` miliknya** (ubah status Aktif/Non-Aktif & catatan timeline, tambah/edit aplikasi & interval OPD miliknya; tidak dapat menghapus aplikasi OPD lain atau mengelola user/integrasi/pengaturan global).
     - `OPERATOR` (`operator`): Baca global + ubah status Aktif/Non-Aktif & catatan timeline global + edit interval/pengaturan cek aplikasi (tidak dapat menghapus aplikasi atau mengelola user/integrasi/pengaturan global).
     - `PIMPINAN` (`executive`): **Read-only ketat** pada seluruh dashboard, OPD, SSL, response time, laporan, ekspor, dan notifikasi.
   - Payload JWT memuat `{ id, email, roleId, role, roleKey, departmentId, opdCode }` agar `authorizeRoles` dan *department scoping* konsisten antara BE dan FE.
2. **Transpor Sesi Auth & Loading Screenshot Lintas-Origin (Vercel ↔ Railway):**
   - Mempertahankan **`sessionStorage` + `Authorization: Bearer <token>`** melalui satu modul `lib/api-client.ts` (menghindari kompleksitas cookie lintas-site `SameSite=None` + CSRF antara `vercel.app` dan `up.railway.app`).
   - Seluruh keamanan ditegakkan di backend (401/403). Di frontend, `<AuthGuard>` bersama memverifikasi sesi ke `GET /api/auth/me` untuk **seluruh rute termasuk `/` dan `/opd/[id]`** (seluruh dashboard wajib login; `Application.showOnStatusPage` tetap pasif untuk kebutuhan masa depan).
   - File screenshot disajikan via **URL bertanda tangan HMAC jangka pendek** (`GET /api/screenshots/:id/file?exp=...&sig=...`, masa berlaku 15 menit, menggunakan `JWT_SECRET`) agar kompatibel dengan tag `<img>` standar tanpa membuka akses publik tanpa izin.
3. **Storage Screenshot, Pemicu Capture & Budget RAM Playwright:**
   - `backend/src/storage/screenshotStorage.js` mendukung 2 mode melalui `STORAGE_PROVIDER=local|supabase`:
     - `local` (default pengembangan lokal & VPS/volume): simpan di `SCREENSHOTS_DIR` (default `./storage/screenshots`, gitignored).
     - `supabase` (opsional Free Tier cloud 1 GB): memakai native `fetch` ke Supabase Storage REST API (~40 baris kode, tanpa menambah SDK berat).
   - **Pemicu capture:** (a) otomatis saat aplikasi bertransisi ke **Non-Aktif (`OFFLINE`)**, ditambah (b) batch terjadwal harian (`SCREENSHOT_INTERVAL_HOURS=24`, `CONCURRENCY=2`, WebP quality `70`) yang menutup Chromium otomatis setelah batch selesai (~16 MB/hari → ~224 MB/14 hari atau ~480 MB/30 hari, aman di bawah kuota 1 GB Supabase Storage).
   - Endpoint `GET /api/screenshot` on-demand dipertahankan di balik `authenticateToken` + `urlGuard` + semaphore `max=1` + flag `SCREENSHOTS_ENABLED` (mengembalikan HTTP 503 ramah bila `SCREENSHOTS_ENABLED=false` pada container 512 MB; UI otomatis jatuh ke screenshot tersimpan terbaru).
4. **Kebijakan Cutover Data Produksi Supabase, `startedAt` & Bootstrap Admin:**
   - Migrasi skema bersifat non-destruktif: backfill `Screenshot.applicationId` dari `monitoring_logs.application_id`, hapus baris yatim tak terlacak bila ada, lalu ubah `monitoringLogId` menjadi nullable `ON DELETE SET NULL`.
   - `Incident.startedAt` dipertahankan sebagai `String?` untuk kompatibilitas rekaman lama; **seluruh kueri rentang tanggal, pengurutan, dan perhitungan durasi menggunakan `Incident.createdAt` dan `resolvedAt`**.
   - Menyediakan skrip CLI idempoten `backend/scripts/bootstrap-admin.js` (membaca `ADMIN_EMAIL`/`ADMIN_NAME`/`ADMIN_PASSWORD` ≥ 10 karakter, tanpa pernah menghapus data) serta `backend/scripts/reconcile-production.js` (mendukung `--dry-run` dan `--reset-summaries`) untuk merapikan insiden *false-negative* lama dan URL kotor (2 IP privat, link Play Store ganda, typo domain) saat cutover. `prisma/seed.js` diberi guard menolak berjalan bila `NODE_ENV=production`.
5. **Metrik `maxResponseMs` & `p95ResponseMs` pada `ResponseTimeView` (7d/30d):**
   - Menambahkan kolom `maxResponseMs Int?` dan `p95ResponseMs Int?` pada `UptimeDailySummary` (Plan 1), dihitung melalui rollup SQL `MAX` + `PERCENTILE_CONT(0.95)` di `retentionWorker.js` **sebelum** penghapusan `monitoring_logs` > 72 jam (Plan 2). Rentang `24h` membaca log mentah; rentang `7d`/`30d` membaca `uptime_daily_summaries` nyata.
6. **Batas Cakupan `MaintenanceSchedule` & Integrasi Non-WA (Disiplin Ponytail):**
   - **Pemeliharaan:** Diterapkan melalui status manual `MAINTENANCE` pada `Application` (menghentikan alert worker dan mengecualikan periode pemeliharaan dari pelanggaran SLA) tanpa membuat UI kalender CRUD `MaintenanceSchedule` terlebih dahulu (`shortcut: manual MAINTENANCE status toggle; tambah UI jadwal kalender saat kebutuhan jendela maintenance terjadwal muncul`).
   - **Integrasi & Pengaturan:** Bot WA (`wa-bot-riset`) menjadi jalur alert nyata utama via proxy backend ber-auth; SMTP & Webhook disediakan sebagai utilitas uji koneksi ber-auth & anti-SSRF (*tanpa* mock simpan palsu, *tanpa* mock Telegram/Katalog Sync); halaman `SettingsView` diaktifkan untuk Super Admin khusus menyimpan pengaturan nyata ke tabel `SystemSetting` (`screenshot_retention_days: 14|30`, `default_interval_seconds`, `default_sla_target`, `log_retention_hours`).

---

## 9. Dekomposisi Rencana Eksekusi Superpowers (4 Modular Plans)

Karena cakupan refactoring mencakup 4 subsistem yang dapat diuji secara independen, rencana implementasi dibagi menjadi **4 file plan berurutan** di `docs/superpowers/plans/`:

1. **Plan 1 — `docs/superpowers/plans/2026-12-11-phase1-foundation-security-and-db.md`**
   Konsolidasi Git/branch, hapus bloat Redis/BullMQ & artefak kotor, migrasi skema & 7 indeks DB + `SystemSetting` + kolom SLA/validator/rollup, bootstrap admin & skrip rekonsiliasi, hardening autentikasi/RBAC/SSRF/CORS/XSS, serta pemersatu klien API & `<AuthGuard>` frontend.
2. **Plan 2 — `docs/superpowers/plans/2026-12-11-phase2-realtime-checker-and-retention.md`**
   **Revisi Wajib 1a, 1b, 1c, 2b:** Validator HTTP/HTTPS anti-*false negative* (`undici`, SSO, PSTR Jabar, Sitenor, DIBA PKLK, WJYIP), due-based real-time scheduler + auto-recovery, pengaturan interval per website (detik) di BE & FE (`ApplicationFormModal`), decoupling `Screenshot` + storage adapter (`local`/`supabase`) + URL bertanda tangan HMAC + auto-cleanup **14/30 hari** (DB + file fisik + orphan sweep) + rollup P95/max + perbaikan 4-zombie Chromium.
3. **Plan 3 — `docs/superpowers/plans/2026-12-11-phase3-status-rename-and-uptime-sla.md`**
   **Revisi Wajib 2a, 3a, 3b, 3c:** Perubahan istilah **"Insiden" → "Aktif & Non-Aktif"** menyeluruh, halaman Laporan Uptime & SLA nyata (**detail SLA**, **hapus seluruh Total Downtime**, **akurasi real-time Uptime Terendah**), eliminasi seluruh data simulasi (`ResponseTimeView`, `DisruptionReportView`, `ExportReportView`, `AuditTrailView`, `UptimeList` 30H, `/opd/[id]`), serta aktivasi `SettingsView`, `GET /api/roles`, `PATCH /api/users/:id`, dan perbaikan bug UI.
4. **Plan 4 — `docs/superpowers/plans/2026-12-11-phase4-wabot-hardening-and-freetier-deploy.md`**
   Hardening `wa-bot-riset` (lulus 60/60 tes, fail-closed auth, `timingSafeEqual`, fix `isGroupJid`, `SEND_TIMEOUT_MS`), mount proxy `/api/integrations/*` ber-auth di backend, standarisasi Docker non-root + `docker-compose.yml` lokal, sinkronisasi `docs/` & `README.md`, serta CI workflow.

### Keputusan yang Diserahkan ke Implementer (*Left to the Builder*)
- Penamaan variabel lokal dan gaya komponen UI internal Tailwind v3 (selama bebas dari class Tailwind v4 yang gugur).
- Urutan minor helper internal di dalam file yang telah ditentukan, selama signature antarmuka (*Interfaces*), aturan `/ponytail`, dan seluruh assertion tes pada setiap plan terpenuhi.
