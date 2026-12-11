# Monitoring System APTIKA — Provinsi Jawa Barat

Platform pemantauan ketersediaan (uptime), respons HTTP/HTTPS, sertifikat SSL/TLS, dan kepatuhan SLA layanan digital Pemerintah Provinsi Jawa Barat secara real-time.

## Fitur Utama

- **Validasi Respons HTTP/HTTPS Aktual:** Memeriksa status respons nyata server/aplikasi (bukan sekadar ping), mendukung proteksi Cloudflare WAF, pemeriksaan redirect aman (SSO/OIDC), validasi keyword opsional, serta *flap dampening* 2 tahap.
- **Interval Pengecekan Kustom per Website:** Scheduler non-overlapping berbasis jadwal jatuh tempo (`intervalSeconds` 30–86.400 detik per aplikasi).
- **Status Aktif & Non-Aktif:** Klasifikasi status layanan terpadu (*Aktif*, *Peringatan*, *Non-Aktif*, *Pemeliharaan*) dengan auto-recovery dan filter OPD dinamis.
- **Laporan Uptime & SLA Real-Time:** Agregasi langsung dari PostgreSQL (`uptime_daily_summaries`) menampilkan target SLA, rumus, selisih ketercapaian (`Selisih SLA`), status SLA (*Sesuai SLA* / *Mendekati Batas* / *Melewati SLA* / *Belum Diukur*), dan *Uptime Terendah* yang akurat (tanpa metrik Total Downtime).
- **Retensi & Auto-Cleanup Screenshot (14 / 30 Hari):** Penyimpanan screenshot lokal atau Supabase Storage dengan URL bertanda tangan HMAC (masa berlaku 15 menit) dan pembersihan otomatis file/baris kedaluwarsa serta rollup P95 harian.
- **Keamanan & RBAC 4 Peran:** JWT strict HS256, `ADMIN` (Super Admin), `ADMIN_OPD` (terisolasi ke OPD masing-masing), `OPERATOR`, dan `PIMPINAN` (hanya-baca), proteksi SSRF, `helmet`, `CORS_ORIGIN`, dan rate limiting.
- **Bot WhatsApp (`wa-bot-riset`, Opsional):** Notifikasi otomatis berbasis Baileys (tanpa headless browser) dengan autentikasi fail-closed, `timingSafeEqual` API key, dan timeout antrean.

## Arsitektur (Free-Tier Friendly — Tanpa Redis)

```
Next.js 14 Dashboard (Vercel Hobby)
        │ Bearer JWT (sessionStorage)
        ▼
Express 5 API + In-Process Workers (Railway / Docker / Lokal)
  ├── uptimeWorker    (HTTP/HTTPS validator, due-based per intervalSeconds)
  ├── sslWorker       (TLS check + 24h alert cooldown)
  ├── monitoringWorker (opsional Playwright screenshot -> WebP -> local/Supabase)
  └── retentionWorker (P95 rollup + 72h log purge + 14/30d screenshot auto-cleanup)
        │
        ├──► PostgreSQL 18 (Lokal / Supabase Free)
        └──► wa-bot-riset  (Opsional, Baileys WebSocket)
```

## Quick Start Lokal

Lihat panduan lengkap di [docs/setup-lokal.md](docs/setup-lokal.md) dan variabel deployment di [docs/deployment-env.md](docs/deployment-env.md).

```powershell
# 1. Backend
cd backend
Copy-Item .env.example .env   # isi DATABASE_URL & JWT_SECRET
npm ci
npm run prisma:generate
npx prisma migrate deploy
$env:BOOTSTRAP_ADMIN_EMAIL="admin@jabarprov.go.id"
$env:BOOTSTRAP_ADMIN_PASSWORD="GantiPasswordKuat123!"
node scripts/bootstrap-admin.js
npm run dev

# 2. Frontend (terminal baru di root repo)
npm ci
npm run dev
```

## Verifikasi & Pengujian

```powershell
# Frontend
node --test tests/*.test.mjs
npx tsc --noEmit
npm run lint
npm run build

# Backend
Push-Location backend; npx prisma validate --schema prisma/schema.prisma; npm test; Pop-Location

# WhatsApp Bot (non-live unit & mock tests)
Push-Location wa-bot-riset; npm test; Pop-Location
```

## Referensi Dokumentasi

- [Panduan Setup Lokal (Windows & Docker)](docs/setup-lokal.md)
- [Variabel Environment & Deployment Free-Tier](docs/deployment-env.md)
- [Dokumentasi Backend API](backend/README.md)
- [Dokumentasi WhatsApp Bot](wa-bot-riset/README.md)
- [Spesifikasi Desain Refactoring](docs/superpowers/specs/2026-12-11-monitoring-aptika-refactoring-design.md)
