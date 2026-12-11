# Variabel deployment Monitoring System APTIKA

Konfigurasi ini mengikuti deployment dari branch `master`. Railway menjalankan backend, worker, dan bot di dua layanan. Vercel menjalankan dashboard. Supabase menyediakan PostgreSQL, Upstash menyediakan Redis, dan screenshot direncanakan tetap di volume backend Railway.

## Supabase PostgreSQL

- Proyek `monitoring-system`, region Singapura (`ap-southeast-1`), project ref `rqokjvkhqbomvkhfwmtk`. [Dashboard proyek](https://supabase.com/dashboard/project/rqokjvkhqbomvkhfwmtk)
- Prisma memakai database `postgres` dengan schema aplikasi `aptika`. Ambil connection string dari **Connect → Session pooler** di dashboard Supabase, lalu tambahkan `schema=aptika` dan `sslmode=require` ke query string. Salin host dan username dari dashboard. Simpan URL lengkap hanya di variabel Railway. [Koneksi Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres#shared-pooler-session-mode) · [Parameter Prisma PostgreSQL](https://www.prisma.io/docs/orm/v6/overview/databases/postgresql)
- Migrasi `20260918063316_init` sudah diterapkan pada 2 Desember 2026. Skema dan riwayat awal dibuat dengan Prisma, diuji melalui pemulihan di PostgreSQL sementara, lalu diimpor ke proyek baru lewat Supabase. Pemeriksaan di Supabase mengonfirmasi 13 tabel aplikasi, 12 foreign key, riwayat Prisma tercatat, dan role Data API `anon` serta `authenticated` tidak memiliki akses ke schema `aptika`.
- Data awal dari `prisma/seed.js` sudah dimasukkan ke Supabase melalui impor yang tidak menghapus data. Hasil verifikasi mencatat 329 aplikasi, 46 OPD, tiga role aplikasi, dan satu node monitoring. Dua target dengan alamat IP privat berstatus nonaktif hingga akses dari Railway terverifikasi. Pengujian ulang impor tidak menambah duplikat. Akun production masih perlu dibuat dengan kredensial tersendiri. [Sumber data seed](../backend/prisma/seed.js)
- Prisma membaca `DATABASE_URL` saja. `DIRECT_URL`, URL proyek Supabase, dan API key Supabase tidak digunakan oleh backend ini. Model login tetap memakai Express, JWT, dan tabel pengguna aplikasi. [Schema Prisma](../backend/prisma/schema.prisma) · [Login](../backend/src/controllers/auth.controller.js#L11)
- Di Railway, gunakan `npx prisma migrate deploy` sebagai pre-deploy command dari direktori `backend/`. Jalankan `prisma/seed.js` hanya untuk database lokal yang memang akan direset. Script itu menghapus data lalu membuat akun bawaan. [Pre-deploy Railway](https://docs.railway.com/deployments/pre-deploy-command) · [Seed lokal](../backend/prisma/seed.js#L7)

## Railway · backend dan worker

| Variabel | Nilai atau sumber | Kapan digunakan |
| --- | --- | --- |
| `DATABASE_URL` | URL PostgreSQL Supabase Session pooler dengan `schema=aptika&sslmode=require` | Wajib untuk backend, worker, dan migrasi Prisma. Rahasia. |
| `JWT_SECRET` | Nilai acak khusus production dari pengelola rahasia | Wajib untuk login dan verifikasi token. Rahasia. |
| `REDIS_URL` | URL koneksi TCP/TLS Upstash yang diawali `rediss://` | Dipakai pemeriksaan readiness pada implementasi lokal. Rahasia. |
| `NODE_ENV` | `production` | Pengaturan proses production. |
| `PORT` | Port dari Railway atau port yang ditetapkan pada layanan | Backend memakai `3001` bila variabel kosong. URL privat harus memakai port yang sama. |
| `LOG_RETENTION_DAYS` | Default `7` | Opsional. Periode penyimpanan log monitoring dan baris screenshot terkait di database. |
| `CHROME_EXECUTABLE_PATH` | Path browser jika perlu menimpa pilihan bawaan Playwright | Opsional. Dibaca oleh worker screenshot berkala. |
| `SCREENSHOTS_DIR` | Rencana `/data/screenshots` pada volume `/data` | Perlu perubahan worker dan endpoint sebelum variabel ini bisa dipakai. Saat ini path masih `public/screenshots/`. |
| `WA_ALERTS_ENABLED` | `false` saat pengujian awal | Aktifkan setelah bot terhubung dan satu pengiriman diuji. |
| `WA_BOT_URL` | URL privat layanan bot Railway beserta portnya | Diperlukan saat alert diaktifkan. |
| `WA_BOT_API_KEY` | Nilai yang sama dengan `API_KEY` di layanan bot | Diperlukan untuk akses gateway production. Rahasia. |
| `WA_ALERT_TARGETS` | Daftar nomor atau ID grup tujuan, dipisah koma | Isi penerima bila alert diaktifkan. Simpan sebagai konfigurasi privat. |
| `WA_ALERT_PERSONAL`, `WA_ALERT_GROUPS` | Daftar tujuan pribadi atau grup tambahan | Alternatif atau tambahan untuk `WA_ALERT_TARGETS`. Simpan sebagai konfigurasi privat. |
| `WA_ALERT_MODE` | Default `summary`. Opsi lain `each`. | Opsional. Rekap per siklus atau satu alert per aplikasi. |
| `WA_ALERT_MAX_APPS` | Default `100` | Opsional. Jumlah maksimum aplikasi yang dirinci di rekap. |
| `WA_BOT_TIMEOUT_MS` | Default `60000` | Opsional. Batas waktu permintaan backend ke gateway. |
| `WA_SSL_WARN_DAYS` | Default `14` | Opsional. Ambang peringatan sebelum sertifikat SSL habis. |

Set `REDIS_URL` di Railway setelah perubahan lokal pada pemeriksaan readiness masuk ke revisi yang dideploy. Variabel `CORS_ORIGIN` belum dibaca oleh backend Express dan hanya tersedia di bot. `VERCEL` ditetapkan oleh platform untuk runtime Vercel. [Startup backend](../backend/src/server.js#L14) · [Readiness Redis](../backend/src/health/readiness.js#L1) · [Alert WhatsApp](../backend/src/notifier/whatsappNotifier.js#L106) · [Dokumentasi Upstash](https://upstash.com/docs/redis/quickstarts/express)

## Vercel · dashboard

| Variabel | Nilai atau sumber | Kapan digunakan |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | URL HTTPS publik backend, misalnya `https://<backend-domain>` | Isi untuk environment **Production** sebelum build. Gunakan origin tanpa akhiran `/api`. Nilai ini dapat dibaca di browser. |

Halaman detail OPD dan modal tambah aplikasi masih memiliki pemanggilan backend ke `localhost`. Tombol uji WhatsApp juga masih mengarah langsung ke gateway lokal. Perbaiki alur tersebut sebelum verifikasi dashboard production. [Konfigurasi frontend](../lib/api.ts#L1) · [Modal aplikasi](../components/dashboard/AddApplicationModal.tsx#L34) · [Tombol uji WhatsApp](../components/integrations/IntegrationsView.tsx#L50)

## Railway · bot WhatsApp

| Variabel | Nilai atau sumber | Kapan digunakan |
| --- | --- | --- |
| `HOST` | Dockerfile menetapkan `0.0.0.0` | Pastikan proses dapat dijangkau melalui jaringan privat di environment Railway yang dipilih. |
| `PORT` | Dockerfile menetapkan `3005`. Selaraskan dengan port layanan Railway. | Pakai port ini di `WA_BOT_URL` backend. |
| `BACKEND_URL` | URL backend yang bisa dijangkau bot, beserta portnya jika privat | Dipakai bot ketika mengambil status aplikasi. |
| `API_KEY` | Nilai yang sama dengan `WA_BOT_API_KEY` backend | Rahasia. Mengaktifkan autentikasi gateway. |
| `AUTH_DIR` | `/data/auth_info` | Pasang volume sesi bot di `/data`. |
| `ADMIN_NUMBERS` | Daftar nomor petugas yang berwenang | Isi di production. Daftar kosong saat ini mengizinkan semua pengirim perintah. Simpan sebagai konfigurasi privat. |
| `WA_PAIRING_NUMBER` | Nomor akun bot | Opsional jika memakai kode pairing. Biarkan kosong untuk alur QR. |
| `CORS_ORIGIN` | Daftar origin, dipisah koma | Opsional. Susunan production memakai jalur backend ke gateway melalui jaringan privat. |

Opsi bot lain yang memiliki nilai bawaan adalah `COMMAND_PREFIXES` (`!,/`), `SEND_MIN_DELAY_MS=1200`, `SEND_JITTER_MS=600`, `QUEUE_MAX=1000`, `CONNECT_WAIT_MS=60000`, `MAX_MESSAGE_LEN=3500`, `MAX_PARTS=20`, `LOG_LEVEL=info`, `BAILEYS_LOG_LEVEL=warn`, `RECONNECT_BASE_MS=1000`, dan `RECONNECT_MAX_MS=30000`. `SEND_TIMEOUT_MS=30000` dibaca saat startup dan belum digunakan dalam alur pengiriman. [Konfigurasi bot](../wa-bot-riset/src/config.js#L15) · [Dockerfile bot](../wa-bot-riset/Dockerfile#L9) · [Jaringan privat Railway](https://docs.railway.com/networking/private-networking)

## Sumber nilai dan verifikasi

Ambil kredensial PostgreSQL dari Supabase, URL Redis dari **Connect → TCP** di Upstash, dan buat rahasia JWT serta key gateway khusus untuk production. Isi semuanya di **Variables** pada layanan Railway yang memakainya. Pakai variabel terpisah untuk preview atau pengembangan.

Setelah layanan Railway dan Vercel dibuat, verifikasi `GET /api/health/ready`, login dashboard, dan persistensi screenshot setelah redeploy. Untuk bot, periksa `state: "open"` pada `GET /health`, lalu verifikasi satu alert diterima sebelum penggunaan rutin.
