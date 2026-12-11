# Backend API & Workers — Monitoring System APTIKA

Backend Express 5 + Prisma 6 (PostgreSQL 18) yang menjalankan REST API terautentikasi dan in-process background workers **tanpa membutuhkan Redis/BullMQ** agar hemat RAM dan ramah free-tier.

## Prasyarat Lokal

- Node.js 22+ LTS
- PostgreSQL 16/18 berjalan pada `127.0.0.1:5432` (database `monitoring-system`)

## Setup & Menjalankan

```powershell
Copy-Item .env.example .env   # isi DATABASE_URL dan JWT_SECRET (min 32 karakter)
npm ci
npm run prisma:generate
npx prisma migrate deploy

# Buat akun Super Admin pertama (idempotent, tanpa menghapus data)
$env:BOOTSTRAP_ADMIN_EMAIL="admin@jabarprov.go.id"
$env:BOOTSTRAP_ADMIN_PASSWORD="GantiPasswordKuat123!"
node scripts/bootstrap-admin.js

npm run dev
```

API aktif pada `http://127.0.0.1:3001`.

> **Catatan:** Jangan jalankan `prisma/seed.js` pada database production karena script tersebut menghapus data katalog dan menolak berjalan saat `NODE_ENV=production`. Gunakan `scripts/reconcile-production.js` (default dry-run, `--apply` untuk menulis) guna menonaktifkan URL privat/malformed dengan aman.

## Workers In-Process

- `workers/uptimeWorker.js` — Scheduler jatuh tempo setiap 5 detik menghormati `Application.intervalSeconds` (30–86.400 dtk), validasi respons HTTP/HTTPS aktual (`src/checker/httpValidator.js`), rolling average harian WIB, dan auto-recovery status Non-Aktif.
- `workers/sslWorker.js` — Pemeriksaan masa berlaku sertifikat TLS/HTTPS harian dengan cooldown alert 24 jam.
- `workers/monitoringWorker.js` — Opsional (`SCREENSHOTS_ENABLED=true`), mengambil tangkapan layar WebP melalui satu instance Playwright Chromium dan menyimpannya via `local` atau `supabase` storage.
- `workers/retentionWorker.js` — Rollup harian `maxResponseMs`/`p95ResponseMs`, pembersihan log mentah (`LOG_RETENTION_HOURS`, default 72 jam), dan auto-cleanup screenshot melewati `SCREENSHOT_RETENTION_DAYS` (`14` atau `30` hari).

## Healthcheck

- `GET /api/health/live` — Liveness proses Express (`200 OK`).
- `GET /api/health/ready` — Readiness koneksi PostgreSQL (`SELECT 1`, `200 OK` / `503 Service Unavailable`).

## Pengujian (Tanpa Membutuhkan DB Aktif)

```powershell
npx prisma validate --schema prisma/schema.prisma
npm test
```
