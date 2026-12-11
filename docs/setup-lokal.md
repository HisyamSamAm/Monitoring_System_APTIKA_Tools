# Setup Lokal Monitoring System APTIKA

Panduan ini memakai branch tunggal `master`. Seluruh layanan berjalan lokal di Windows (Node.js 22+ LTS & PostgreSQL 18) **tanpa Redis/BullMQ**.

| Komponen | Alamat Lokal | Keterangan |
| --- | --- | --- |
| PostgreSQL 18 | `127.0.0.1:5432` | Database `monitoring-system` (`schema=public`) |
| Backend Express 5 + Workers | `http://127.0.0.1:3001` | API, HTTP checker, SSL, retensi |
| Frontend Next.js 14 | `http://127.0.0.1:3000` | Dashboard monitoring |
| Bot WhatsApp (opsional) | `http://127.0.0.1:3005` | `wa-bot-riset` (Baileys) |

## 1. Siapkan Database PostgreSQL

Pastikan servis `postgresql-x64-18` aktif dan database `monitoring-system` tersedia (via pgAdmin 4 atau `psql`).

## 2. Konfigurasi `backend/.env`

Salin `backend/.env.example` menjadi `backend/.env` dan sesuaikan nilainya:

```dotenv
DATABASE_URL="postgresql://postgres:GANTI_PASSWORD@127.0.0.1:5432/monitoring-system?schema=public"
JWT_SECRET="GANTI_DENGAN_RAHASIA_ACAK_MIN_32_KARAKTER"
PORT=3001
CORS_ORIGIN="http://localhost:3000,http://127.0.0.1:3000"
STORAGE_PROVIDER="local"
SCREENSHOTS_ENABLED="false"
SCREENSHOT_RETENTION_DAYS="14"
LOG_RETENTION_HOURS="72"
WA_ALERTS_ENABLED="false"
```

> Ubah `SCREENSHOTS_ENABLED="true"` hanya jika Anda sudah memasang Chromium Playwright (`npx playwright install chromium` di folder `backend/`) dan memiliki RAM mencukupi.

## 3. Migrasi Database & Bootstrap Super Admin

Registrasi publik ditutup demi keamanan. Buat akun Super Admin pertama dengan script `bootstrap-admin.js` yang aman (idempotent, tidak menghapus data):

```powershell
cd D:\monitoring-magang\backend
npm ci
npm run prisma:generate
npx prisma migrate deploy

$env:BOOTSTRAP_ADMIN_EMAIL="admin@jabarprov.go.id"
$env:BOOTSTRAP_ADMIN_PASSWORD="GantiPasswordKuat123!"
node scripts/bootstrap-admin.js
```

Jika ingin mengisi data katalog contoh pada database kosong lokal (non-production):

```powershell
$env:SEED_ADMIN_PASSWORD="GantiPasswordKuat123!"
node prisma/seed.js
```

## 4. Jalankan Backend & Frontend

**Terminal 1 (Backend):**
```powershell
cd D:\monitoring-magang\backend
npm run dev
```

**Terminal 2 (Frontend):**
```powershell
cd D:\monitoring-magang
npm ci
npm run dev
```

## 5. Verifikasi Lokal

1. Liveness: `http://127.0.0.1:3001/api/health/live` -> `{"service":"monitoring-api","status":"ok"}`.
2. Readiness: `http://127.0.0.1:3001/api/health/ready` -> `{"dependencies":{"database":"ok"},"status":"ok"}` (tanpa Redis).
3. Buka `http://localhost:3000` dan login menggunakan akun Super Admin dari langkah 3.
4. Di menu **Pengaturan**, Super Admin dapat mengubah kebijakan **Auto-Cleanup Screenshot (14 Hari / 30 Hari)**, default interval pengecekan, dan target SLA.
5. Di menu **Daftar Aplikasi & Uptime**, setiap website dapat diatur interval pengecekan spesifik (`30`–`86400` detik) dan mode `Pemeliharaan`.

## 6. Opsi Docker Compose Lokal

```powershell
# Siapkan .env di root repo berisi minimal JWT_SECRET=...
docker compose up --build

# Atau sertakan profil wa-bot bila ingin menjalankan bot WhatsApp:
docker compose --profile wa-bot up --build
```

## 7. Opsi Bot WhatsApp (`wa-bot-riset`)

Jika ingin mengaktifkan notifikasi WhatsApp secara lokal, siapkan `wa-bot-riset/.env` (`API_KEY`, `BACKEND_API_KEY`, `ADMIN_NUMBERS`), lalu jalankan:

```powershell
cd D:\monitoring-magang\wa-bot-riset
npm ci
npm start
```

Pastikan `WA_BOT_API_KEY` di `backend/.env` sama dengan `API_KEY` dan `BACKEND_API_KEY` di `wa-bot-riset/.env`. Untuk menguji bot tanpa nomor WhatsApp aktif, cukup jalankan `npm test`.
