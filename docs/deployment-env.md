# Variabel Environment & Panduan Deployment Free-Tier

Konfigurasi ini mengacu pada branch tunggal `master` setelah refactoring arsitektur **tanpa Redis/BullMQ**:
- **Frontend:** Railway (Next.js / Railpack, root directory `/`)
- **Backend API & Workers:** Railway (`backend/Dockerfile`, root directory `/backend`)
- **Database & Storage:** Supabase PostgreSQL Free (500 MB, schema privat `aptika`) + Supabase Storage Free (1 GB, bucket privat `screenshots`)
- **Bot WhatsApp (Opsional):** Layanan Railway terpisah (`wa-bot-riset/Dockerfile`) dengan volume `/data`

---

## 1. Supabase PostgreSQL

- Ambil connection string **Session Pooler** (port `5432`) atau direct connection dengan `sslmode=require` dan schema yang sesuai (`?schema=aptika&sslmode=require` atau `?schema=public&sslmode=require`).
- Jalankan migrasi secara aman melalui pre-deploy command di folder `backend/`:
  ```bash
  npx prisma migrate deploy
  ```
- Buat akun Super Admin produksi pertama menggunakan `node scripts/bootstrap-admin.js` (JANGAN jalankan `prisma/seed.js` di produksi).
- Audit target URL bermasalah (IP privat/typo) sebelum menyalakan worker penuh:
  ```bash
  node scripts/reconcile-production.js           # dry-run
  node scripts/reconcile-production.js --apply   # terapkan perubahan aman
  ```

---

## 2. Backend (`backend/Dockerfile`)

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | Ya | Connection string PostgreSQL (Rahasia). |
| `JWT_SECRET` | Ya | Rahasia acak minimal 32 karakter untuk signing JWT HS256 & URL screenshot HMAC. Tidak ada fallback default. |
| `CORS_ORIGIN` | Ya (Prod) | Daftar origin frontend dipisah koma, mis. `https://frontend-production-xxxx.up.railway.app`. |
| `NODE_ENV` | Ya (Prod) | `production` |
| `PORT` | Opsional | Default `3001` (Railway menyuntikkan otomatis). |
| `SCREENSHOTS_ENABLED` | Opsional | Default `false` pada Dockerfile free-tier (hemat RAM <= 100 MB). Set `true` hanya jika build dengan `--build-arg INSTALL_PLAYWRIGHT=true` pada host >= 1 GB RAM. |
| `STORAGE_PROVIDER` | Opsional | `local` (default, menyimpan ke `SCREENSHOTS_DIR`) atau `supabase` (mengunggah WebP ke Supabase Storage via native `fetch`). |
| `SCREENSHOTS_DIR` | Opsional | Default `/data/screenshots` di container Docker. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` | Jika `STORAGE_PROVIDER=supabase` | Kredensial bucket privat Supabase Storage (Rahasia). |
| `SCREENSHOT_RETENTION_DAYS` | Opsional | Default `14` (pilihan valid: `14` hari / 2 minggu atau `30` hari / 1 bulan; juga dapat diubah dari dashboard Super Admin). |
| `LOG_RETENTION_HOURS` | Opsional | Default `72` jam (rollup `maxResponseMs`/`p95ResponseMs` disimpan ke `uptime_daily_summaries` sebelum log mentah dihapus). |
| `WA_ALERTS_ENABLED` | Opsional | Default `false`; ubah ke `true` setelah bot WhatsApp siap. |
| `WA_BOT_URL` | Jika WA aktif | URL privat layanan `wa-bot-riset`, mis. `http://wa-bot.railway.internal:3005`. |
| `WA_BOT_API_KEY` | Jika WA aktif | Harus identik dengan `API_KEY` & `BACKEND_API_KEY` pada layanan bot. |
| `WA_ALERT_TARGETS` | Jika WA aktif | Nomor pribadi / JID grup (`@g.us`) dipisah koma. |
| `WA_ALERT_MODE` | Opsional | `summary` (default) atau `each`. |
| `WA_SSL_WARN_DAYS` | Opsional | Default `14` hari sebelum SSL kedaluwarsa (cooldown 24 jam). |

---

## 3. Frontend Next.js (Railway)

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Ya | Origin HTTPS backend tanpa trailing `/api`, mis. `https://backend-production-xxxx.up.railway.app`. Di-bake saat `next build`. |

---

## 4. Bot WhatsApp Opsional (`wa-bot-riset/Dockerfile`)

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `NODE_ENV` | Ya (Prod) | `production` |
| `HOST` | Ya | `0.0.0.0` (diperlukan untuk akses antar-service Railway/Docker). |
| `PORT` | Opsional | Default `3005`. |
| `AUTH_DIR` | Ya | `/data/auth_info` (pasang Persistent Volume di `/data`). |
| `BACKEND_URL` | Ya | URL internal/publik backend monitoring. |
| `API_KEY` | Ya (Prod) | Wajib terisi bila `HOST` bukan loopback (fail-closed HTTP 503 bila kosong). Diverifikasi dengan `crypto.timingSafeEqual`. |
| `BACKEND_API_KEY` | Ya | Dikirim sebagai header `x-bot-api-key` saat bot membaca `GET /api/applications/status-bot` (default mengikuti `API_KEY`). |
| `ADMIN_NUMBERS` | Ya | Daftar nomor admin dipisah koma (fail-closed: jika kosong, bot menolak seluruh perintah chatbot masuk). |
| `SEND_TIMEOUT_MS` | Opsional | Default `30000` ms — mencegah deadlock antrean ketika socket Baileys hang. |
| `CORS_ORIGIN` | Opsional | Origin yang diizinkan (tanpa fallback ke origin asing). |

---

## 5. Checklist Verifikasi Pasca-Deploy

1. `GET /api/health/live` -> `200 OK`
2. `GET /api/health/ready` -> `200 OK` (`dependencies.database: "ok"`, tanpa Redis)
3. `GET /api/applications` tanpa token -> `401 Unauthorized`
4. Login akun Super Admin -> dashboard memuat data real-time, halaman **Laporan Uptime Layanan** menampilkan rincian SLA tanpa *Total Downtime* dan *Uptime Terendah* aktual.
5. (Opsional) Jika WA Bot aktif: `GET /health` -> `state: "open"`, uji kirim via menu **Integrasi** (Super Admin).
