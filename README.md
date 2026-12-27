# Monitoring System APTIKA — Provinsi Jawa Barat

Platform pemantauan ketersediaan (*uptime*), respons HTTP/HTTPS, sertifikat SSL/TLS, dan kepatuhan SLA layanan digital Pemerintah Provinsi Jawa Barat secara real-time.

---

## Fitur Utama

- **Validasi Respons HTTP/HTTPS Aktual:** Memeriksa respons nyata server/aplikasi (bukan sekadar ping), mendukung proteksi Cloudflare WAF, pemeriksaan redirect aman (SSO/OIDC), validasi keyword opsional, serta *flap dampening* 2 tahap.
- **Interval Pengecekan Kustom per Website:** Scheduler non-overlapping berbasis jatuh tempo (`intervalSeconds` 30–86.400 detik per aplikasi) dengan default terpusat dari tabel `system_settings`.
- **Status Aktif & Non-Aktif:** Klasifikasi status layanan terpadu (*Aktif*, *Peringatan*, *Non-Aktif*, *Pemeliharaan*) dengan auto-recovery, filter OPD dinamis, serta pemformatan waktu eksplisit **WIB (`Asia/Jakarta`)**.
- **Laporan Uptime & SLA Real-Time:** Agregasi langsung dari PostgreSQL (`uptime_daily_summaries`) menampilkan target SLA, rumus perhitungan, selisih ketercapaian (`Selisih SLA`), klasifikasi status SLA (*Sesuai SLA* / *Mendekati Batas* / *Melewati SLA* / *Belum Diukur*), dan *Uptime Terendah* yang akurat.
- **Analisis Response Time 24 Jam (SQL PostgreSQL):** Agregasi `AVG`, `MAX`, dan `PERCENTILE_CONT(0.95)` langsung di PostgreSQL tanpa memuat log mentah ke RAM Node.js.
- **Tangkapan Layar & Auto-Cleanup (14 / 30 Hari):** Satu pool Chromium (`chromiumPool`, maks. 2 concurrency) dengan proteksi SSRF termasuk validasi setiap hop HTTP redirect, penyimpanan WebP lokal atau Supabase Storage, URL bertanda tangan HMAC, dan pembersihan otomatis oleh `retentionWorker`.
- **Keamanan & RBAC 4 Peran:** JWT strict HS256 (`ADMIN` / Super Admin, `ADMIN_OPD`, `OPERATOR`, dan `PIMPINAN` read-only), proteksi SSRF, `helmet`, `CORS_ORIGIN`, rate limiting, dan `SuperAdminGuard` di sisi UI.
- **Bot WhatsApp (`wa-bot-riset`, Opsional):** Notifikasi otomatis berbasis Baileys (tanpa headless browser) dengan autentikasi fail-closed dan antrean anti-ban.
- **Antarmuka Dual-Mode & Aksesibilitas:** Halaman login *split-card*, *design tokens* dual-mode dengan `next/font`, serta penyesuaian kontras warna WCAG.

---

## Arsitektur & Struktur Direktori

Dirancang **Free-Tier Friendly (tanpa Redis / BullMQ)** sehingga hemat memori dan mudah dijalankan di mesin lokal maupun cloud gratis:

```text
Next.js 14 App Router Dashboard (Port 3000)
  ├── app/(dashboard)/       # 15 route tipis dalam 1 DashboardShell + polling 15 detik
  ├── features/<domain>/     # UI, types, mapper, dan API client per domain fitur
  └── shared/                # AuthContext, MonitoringStore, api-client, helper WIB, UI bersama
        │ Bearer JWT (sessionStorage)
        ▼
Express 5 Modular API + In-Process Workers (Port 3001)
  ├── backend/src/modules/   # 11 modul seragam: routes -> controller -> service (+ validator)
  ├── backend/src/shared/    # Prisma, auth/RBAC, urlGuard, chromiumPool, storage, notifier, utils WIB
  └── backend/workers/
        ├── uptimeWorker.js      (HTTP/HTTPS validator, due-based per intervalSeconds)
        ├── sslWorker.js         (TLS check IP-safe + 24h alert cooldown)
        ├── monitoringWorker.js  (opsional Playwright screenshot -> WebP -> local/Supabase)
        └── retentionWorker.js   (P95 rollup harian + purge log + auto-cleanup screenshot 14/30 hari)
        │
        ├──► PostgreSQL 15–18 (Lokal / Supabase Free)
        └──► wa-bot-riset     (Opsional, Port 3005, Baileys WebSocket)
```

---

## Prasyarat Sistem (Fresh Setup)

Pastikan perangkat Anda sudah memasang:

1. **Node.js `>= 20`** (direkomendasikan **Node.js 22 LTS**) beserta `npm`.
   ```powershell
   node -v
   npm -v
   ```
2. **PostgreSQL `15` – `18`** yang aktif dan dapat diakses (mis. servis Windows `postgresql-x64-18` atau PostgreSQL lokal di port `5432`).
3. **Git** (`git --version`).
4. *(Opsional)* **Docker Desktop** jika ingin menjalankan stack via Docker Compose.
5. *(Opsional)* RAM minimal 2 GB tersedia bila mengaktifkan fitur screenshot otomatis Playwright (`SCREENSHOTS_ENABLED=true`).

---

## Tutorial Lengkap Setup dari Awal (Fresh Install)

Ikuti langkah berikut secara berurutan jika Anda baru melakukan clone ulang dan ingin memulai dari **database kosong yang benar-benar bersih**.

### Langkah 1 — Clone Repository

Pilih salah satu metode (HTTPS atau SSH):

```powershell
# Menggunakan HTTPS
git clone [https://github.com/HisyamSamAm/Monitoring_System_APTIKA_Tools.git](https://github.com/HisyamSamAm/Monitoring_System_APTIKA_Tools.git)
cd Monitoring_System_APTIKA_Tools

# Atau menggunakan SSH (jika SSH key GitHub sudah dikonfigurasi)
git clone git@github.com:HisyamSamAm/Monitoring_System_APTIKA_Tools.git
cd Monitoring_System_APTIKA_Tools
```

---

### Langkah 2 — Buat (atau Drop & Buat Ulang) Database PostgreSQL Lokal

Buat database kosong bernama `monitoring-system` (atau nama lain sesuai preferensi Anda).

**Opsi A — Via terminal `psql`:**
```powershell
psql -U postgres -h 127.0.0.1 -p 5432
```
Di dalam prompt `psql`:
```sql
-- Jika sebelumnya sudah ada database lama dan ingin memulai fresh dari nol:
DROP DATABASE IF EXISTS "monitoring-system";

-- Buat database baru yang kosong:
CREATE DATABASE "monitoring-system";

-- Keluar dari psql:
\q
```

**Opsi B — Via pgAdmin 4:**
1. Buka **pgAdmin 4** → konek ke server PostgreSQL lokal (`127.0.0.1:5432`).
2. Jika database `monitoring-system` sudah ada dan ingin dihapus, klik kanan → **Delete/Drop** (centang *Force* bila ada koneksi lama).
3. Klik kanan **Databases** → **Create** → **Database...** → isi nama `monitoring-system` → **Save**.

---

### Langkah 3 — Konfigurasi Environment Variable

#### 3.1 Backend (`backend/.env`) — **Wajib**

Salin template `.env.example` menjadi `.env`:

```powershell
# Windows PowerShell
Copy-Item backend\.env.example backend\.env

# Linux / macOS (Bash)
cp backend/.env.example backend/.env
```

Buat nilai `JWT_SECRET` acak (minimal 32 karakter) menggunakan Node.js:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Buka `backend/.env` dan sesuaikan isinya:

```dotenv
# Ganti PASSWORD_POSTGRES sesuai password user postgres lokal Anda
DATABASE_URL="postgresql://postgres:PASSWORD_POSTGRES@127.0.0.1:5432/monitoring-system?schema=public"

# Tempel hasil random hex 64 karakter dari perintah node di atas (WAJIB >= 32 karakter)
JWT_SECRET="TEMPEL_HASIL_RANDOM_HEX_DI_SINI"

PORT=3001
NODE_ENV=development

# Origin frontend Next.js yang diizinkan mengakses API
CORS_ORIGIN="http://localhost:3000,[http://127.0.0.1:3000](http://127.0.0.1:3000)"

# Konfigurasi worker & retensi
CHECK_CONCURRENCY=25
LOG_RETENTION_HOURS=72
SCREENSHOTS_ENABLED=false
SCREENSHOTS_DIR=./storage/screenshots
SCREENSHOT_INTERVAL_HOURS=24
SCREENSHOT_RETENTION_DAYS=14
STORAGE_PROVIDER=local

# Keamanan SSRF (biarkan false; ubah true hanya untuk uji target localhost/LAN)
ALLOW_PRIVATE_TARGETS=false

# Bot WhatsApp (biarkan false jika belum menjalankan wa-bot-riset)
WA_ALERTS_ENABLED=false
WA_BOT_URL="[http://127.0.0.1:3005](http://127.0.0.1:3005)"
WA_BOT_API_KEY="CHANGE_ME_MATCH_BOT_API_KEY"
WA_ALERT_TARGETS=""
WA_ALERT_MODE=summary
WA_ALERT_MAX_APPS=100
WA_SSL_WARN_DAYS=14
```

**Ringkasan variabel penting `backend/.env`:**

| Variabel | Wajib | Keterangan |
| --- | :---: | --- |
| `DATABASE_URL` | Ya | Connection string PostgreSQL (`schema=public` untuk lokal) |
| `JWT_SECRET` | Ya | Kunci tanda tangan JWT & signed URL screenshot (min. 32 karakter acak) |
| `PORT` | Tidak | Port backend API (default `3001`) |
| `CORS_ORIGIN` | Ya | Daftar origin frontend dipisah koma (default `http://localhost:3000`) |
| `SCREENSHOTS_ENABLED` | Tidak | Set `false` agar hemat RAM saat awal; set `true` setelah install Chromium Playwright |
| `STORAGE_PROVIDER` | Tidak | `local` (simpan di `backend/storage/screenshots`) atau `supabase` |
| `SCREENSHOT_RETENTION_DAYS` | Tidak | Retensi auto-cleanup screenshot: `14` atau `30` hari |
| `LOG_RETENTION_HOURS` | Tidak | Retensi log pengecekan mentah dalam jam (default `72`; rollup harian tetap disimpan) |
| `WA_ALERTS_ENABLED` | Tidak | Set `true` hanya jika `wa-bot-riset` dijalankan dan `WA_ALERT_TARGETS` diisi |

#### 3.2 Frontend (`.env.local` di root repo) — **Opsional**

Secara default frontend sudah mengarah ke `http://localhost:3001`. Buat file `.env.local` di root folder **hanya jika** backend Anda berjalan di host/port berbeda:

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:3001
```

---

### Langkah 4 — Install Dependency (Frontend & Backend)

Jalankan dari **root repository** (`Monitoring_System_APTIKA_Tools`):

```powershell
# 1. Install dependency Frontend (Next.js)
npm ci

# 2. Install dependency Backend (Express + Prisma)
npm --prefix backend ci
```

*(Jika `npm ci` mengalami kendala lockfile di environment tertentu, gunakan `npm install` dan `npm --prefix backend install`.)*

#### *(Opsional)* Install Browser Chromium Playwright untuk Fitur Screenshot
Lewati langkah ini jika `SCREENSHOTS_ENABLED=false`. Jika Anda menyetel `SCREENSHOTS_ENABLED=true`, jalankan:

```powershell
Push-Location backend
npx playwright install chromium
Pop-Location
```

---

### Langkah 5 — Migrasi Database & Inisialisasi Data Awal

Masuk ke folder `backend`, generate Prisma Client, lalu terapkan seluruh migrasi schema ke database PostgreSQL kosong Anda:

```powershell
cd backend
npm run prisma:generate
npx prisma migrate deploy --schema prisma/schema.prisma
```

Pastikan output menampilkan semua migrasi berhasil diterapkan (`All migrations have been successfully applied`).

Selanjutnya, pilih **salah satu** metode pengisian data awal berikut:

#### Opsi A — Setup Lokal Lengkap dengan Katalog Aplikasi & OPD Jabar *(Direkomendasikan untuk Fresh Dev / Demo)*

Skrip `prisma/seed.js` akan mengisi **4 role kanonik**, **node monitoring utama**, **1 akun Super Admin (`admin@diskominfo.go.id`)**, dan **katalog awal aplikasi & OPD Provinsi Jawa Barat**. Demi keamanan, password admin tidak di-hardcode sehingga wajib diberikan lewat variabel `SEED_ADMIN_PASSWORD` (minimal 8 karakter).

**Windows PowerShell:**
```powershell
$env:SEED_ADMIN_PASSWORD="PasswordAdminKuat123!"
npx prisma db seed
```

**Linux / macOS (Bash):**
```bash
SEED_ADMIN_PASSWORD="PasswordAdminKuat123!" npx prisma db seed
```

*(Opsional)* Jika Anda juga ingin mengimpor daftar aplikasi tambahan dari `backend/prisma/data/applications-import.json` (aman dijalankan berulang / *idempotent*):
```powershell
node prisma/importApplications.js
```

#### Opsi B — Setup Minimal / Production-Safe *(Hanya Role + 1 Akun Super Admin, Tanpa Data Aplikasi Contoh)*

Gunakan `scripts/bootstrap-admin.js` (idempotent, aman dijalankan ulang, tidak menghapus data eksisting; password wajib minimal **10 karakter**):

**Windows PowerShell:**
```powershell
$env:ADMIN_EMAIL="admin@jabarprov.go.id"
$env:ADMIN_PASSWORD="PasswordSuperAdmin123!"
node scripts/bootstrap-admin.js
```

**Linux / macOS (Bash):**
```bash
ADMIN_EMAIL="admin@jabarprov.go.id" ADMIN_PASSWORD="PasswordSuperAdmin123!" node scripts/bootstrap-admin.js
```

> **Tip Reset Cepat DB Lokal di Lain Waktu:**
> Jika suatu saat Anda ingin menghapus semua tabel dan mengulang migrasi + seed tanpa drop DB manual:
> ```powershell
> cd backend
> $env:SEED_ADMIN_PASSWORD="PasswordAdminKuat123!"
> npx prisma migrate reset --schema prisma/schema.prisma
> ```

---

### Langkah 6 — Menjalankan Backend & Frontend

Buka **2 terminal terpisah** di folder root repository:

**Terminal 1 — Backend API & Workers (Port `3001`):**
```powershell
npm --prefix backend run dev
```
Tunggu hingga muncul log bahwa server Express berjalan di port `3001` beserta status worker (`uptimeWorker`, `sslWorker`, `retentionWorker`, dan opsional `monitoringWorker`).

**Terminal 2 — Frontend Dashboard Next.js (Port `3000`):**
```powershell
npm run dev
```
Tunggu hingga muncul `Ready in ...` pada `http://localhost:3000`.

---

### Langkah 7 — Verifikasi Aplikasi & Login Pertama

1. **Cek Liveness Backend:** buka `http://127.0.0.1:3001/api/health/live`
   Harus mengembalikan JSON:
   ```json
   {"status":"ok","service":"monitoring-api"}
   ```
2. **Cek Readiness Database:** buka `http://127.0.0.1:3001/api/health/ready`
   Harus mengembalikan status `200 OK` dengan `database: "ok"`.
3. **Buka Dashboard Frontend:** kunjungi `http://localhost:3000`.
4. **Login dengan akun Super Admin** yang Anda buat pada Langkah 5:
   - Jika memakai **Opsi A (`seed.js`)**: email `admin@diskominfo.go.id` + password dari `SEED_ADMIN_PASSWORD`.
   - Jika memakai **Opsi B (`bootstrap-admin.js`)**: email dari `ADMIN_EMAIL` + password dari `ADMIN_PASSWORD`.
5. **Verifikasi Menu Utama (15 Route App Router):**
   - Monitoring Utama: `/` (Dashboard), `/applications`, `/status`, `/ssl`, `/response-time`
   - Perangkat Daerah: `/opd`, `/opd/[code]`
   - Laporan: `/reports/uptime`, `/reports/disruptions`, `/reports/export`
   - Notifikasi: `/notifications`
   - Khusus Super Admin (`ADMIN`): `/users`, `/integrations`, `/audit-trail`, `/settings`
6. *(Tips Awal)* Pada database yang benar-benar baru, data historis 24 jam / 7 hari pada grafik Response Time & Laporan Uptime akan mulai terisi otomatis setelah siklus pertama `uptimeWorker` selesai mencatat hasil pengecekan ke PostgreSQL.

**Ringkasan Hak Akses 4 Peran (RBAC):**

| Role DB | Label UI | Hak Akses |
| --- | --- | --- |
| `ADMIN` | Super Admin | Akses penuh semua OPD, kelola aplikasi, status, user/role, integrasi, audit trail, dan pengaturan sistem |
| `ADMIN_OPD` | Admin OPD | Kelola aplikasi & catatan status khusus untuk Perangkat Daerah (OPD) miliknya |
| `OPERATOR` | Operator | Pemantauan & pembaruan catatan status operasional lintas OPD (tanpa menu administrasi) |
| `PIMPINAN` | Eksekutif Viewer | Akses **hanya-baca** (*read-only*) seluruh dashboard, laporan, dan ekspor; tombol mutasi disembunyikan |

---

### Langkah 8 *(Opsional)* — Setup Bot WhatsApp (`wa-bot-riset`)

Jalankan bagian ini hanya jika Anda ingin mengaktifkan notifikasi alert & chatbot WhatsApp secara lokal.

1. **Install dependency & buat `.env` bot:**
   ```powershell
   npm --prefix wa-bot-riset ci
   Copy-Item wa-bot-riset\.env.example wa-bot-riset\.env
   ```
2. **Edit `wa-bot-riset/.env`:**
   - Isi `BACKEND_URL=http://127.0.0.1:3001`
   - Isi `ADMIN_NUMBERS` dengan nomor WhatsApp admin format `628...`
   - Isi `API_KEY` dengan kunci acak panjang (dan samakan nilainya ke `WA_BOT_API_KEY` di `backend/.env`).
3. **Aktifkan di `backend/.env`:**
   ```dotenv
   WA_ALERTS_ENABLED=true
   WA_BOT_URL="[http://127.0.0.1:3005](http://127.0.0.1:3005)"
   WA_BOT_API_KEY="KUNCI_YANG_SAMA_DENGAN_API_KEY_BOT"
   WA_ALERT_TARGETS="628xxxxxxxxxx"
   ```
   *(Restart backend setelah mengubah `backend/.env`.)*
4. **Jalankan bot di Terminal 3:**
   ```powershell
   npm --prefix wa-bot-riset start
   ```
   Scan QR code yang tampil di terminal lewat WhatsApp (*Linked Devices*), atau isi `WA_PAIRING_NUMBER` di `wa-bot-riset/.env` untuk pairing kode angka.

> **Penting:** Folder `wa-bot-riset/auth_info/` berisi kredensial sesi WhatsApp (setara password) — **jangan pernah di-commit ke Git**.

---

### Langkah 9 *(Alternatif)* — Setup Cepat Menggunakan Docker Compose

Jika tidak ingin memasang PostgreSQL secara manual di host, Anda dapat menjalankan PostgreSQL 18 + Backend (dan opsional WA Bot) menggunakan [docker-compose.yml](docker-compose.yml):

1. Buat file `.env` di **root repository** berisi minimal:
   ```dotenv
   JWT_SECRET=GANTI_DENGAN_RAHASIA_ACAK_MIN_32_KARAKTER
   POSTGRES_PASSWORD=postgres
   ```
2. Jalankan kontainer:
   ```powershell
   # PostgreSQL + Backend saja
   docker compose up --build

   # Atau sertakan WhatsApp Bot
   docker compose --profile wa-bot up --build
   ```
3. Pada terminal terpisah, jalankan migrasi & bootstrap/seed ke kontainer backend (atau ke `127.0.0.1:5432`), lalu jalankan frontend `npm ci` + `npm run dev` di root repo.

---

## Verifikasi, Pengujian, & Build Produksi

Gunakan rangkaian perintah ini untuk memastikan seluruh test, tipe TypeScript, linter, dan build produksi lulus 100%:

```powershell
# 1. Frontend (unit/regression/boundary tests, TypeScript, ESLint, Production Build)
node --test tests/*.test.mjs
npx tsc --noEmit
npm run lint
npm run build

# 2. Backend (validasi Prisma schema + seluruh unit & integration tests)
Push-Location backend
npx prisma validate --schema prisma/schema.prisma
npm test
Pop-Location

# 3. WhatsApp Bot (non-live unit & mock tests — pastikan npm ci di wa-bot-riset sudah dijalankan)
Push-Location wa-bot-riset
npm test
Pop-Location
```

---

## Troubleshooting Umum saat Fresh Setup

| Gejala / Error | Penyebab | Solusi |
| --- | --- | --- |
| `Environment variable not found: DATABASE_URL` | `backend/.env` belum dibuat atau perintah Prisma dijalankan dari root repo tanpa masuk ke folder `backend/` | Pastikan `backend/.env` ada, lalu jalankan perintah Prisma dari dalam folder `backend/` |
| `P1003: Database does not exist` | Database `monitoring-system` belum dibuat di PostgreSQL lokal | Buat database terlebih dahulu sesuai **Langkah 2** (`CREATE DATABASE "monitoring-system";`) |
| `JWT_SECRET` error / gagal start backend | `JWT_SECRET` kosong di `backend/.env` | Isi `JWT_SECRET` dengan minimal 32 karakter acak (lihat **Langkah 3.1**) |
| `Setel SEED_ADMIN_PASSWORD (minimal 8 karakter)` | Menjalankan `prisma db seed` tanpa env `SEED_ADMIN_PASSWORD` | Set `$env:SEED_ADMIN_PASSWORD="..."` (PowerShell) atau prefix `SEED_ADMIN_PASSWORD=...` (Bash) sebelum seed |
| `ADMIN_PASSWORD wajib diisi minimal 10 karakter` | Password untuk `scripts/bootstrap-admin.js` kurang dari 10 karakter | Gunakan password minimal 10 karakter pada `$env:ADMIN_PASSWORD` |
| Error `browserType.launch` / Chromium not found | `SCREENSHOTS_ENABLED=true` tetapi binary Playwright belum diunduh | Set `SCREENSHOTS_ENABLED=false` di `backend/.env`, **atau** jalankan `npx playwright install chromium` di folder `backend/` |
| Frontend gagal memanggil API (CORS error) | Origin frontend tidak ada di `CORS_ORIGIN` `backend/.env` | Tambahkan URL frontend (mis. `http://localhost:3000`) ke `CORS_ORIGIN`, lalu restart backend |
| Port `3000` atau `3001` sudah dipakai (`EADDRINUSE`) | Proses Node sebelumnya masih berjalan di latar | Hentikan proses lama atau ubah `PORT` di `backend/.env` (dan samakan `NEXT_PUBLIC_API_URL` di `.env.local`) |
| `wa-bot-riset` error `Cannot find package 'express'` | Dependency di folder `wa-bot-riset` belum di-install | Jalankan `npm --prefix wa-bot-riset ci` |

---

## Live Deployment (Railway)

- **Frontend Dashboard:** https://frontend-production-9f80d1e2.up.railway.app/
- **Backend API (Health Check):** https://backend-production-98b2bda2.up.railway.app/api/health/live

> Untuk akses akun uji/operasional, silakan hubungi pengelola repositori. Jangan mencantumkan kredensial pada dokumentasi publik.

---

## Referensi Dokumentasi Lainnya

- [Panduan Setup Lokal Ringkas (Windows & Docker)](docs/setup-lokal.md)
- [Variabel Environment & Deployment Free-Tier](docs/deployment-env.md)
- [Dokumentasi Backend API](backend/README.md)
- [Dokumentasi WhatsApp Bot](wa-bot-riset/README.md)
- [Spesifikasi Arsitektur & Clean Code Refactoring (2026-12-15)](docs/superpowers/specs/2026-12-15-architecture-clean-code-refactoring-design.md)
