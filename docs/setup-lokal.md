# Setup lokal Monitoring APTIKA di Windows

Gunakan branch `master`. Siapkan database lewat **pgAdmin 4** dan isi konfigurasi lewat editor. Setelah itu, jalankan perintah npm dari **Command Prompt**. pgAdmin, PostgreSQL 18, Node.js, dan Visual Studio Code sudah tersedia di mesin yang diperiksa.

| Komponen | Alamat lokal |
| --- | --- |
| PostgreSQL Windows | `127.0.0.1:5432`, database `monitoring-system` |
| Backend Express | `http://localhost:3001` |
| Frontend Next.js | `http://127.0.0.1:3000` |
| Redis lokal, opsional | `127.0.0.1:6379`, untuk menguji layanan Redis |
| Bot WhatsApp, opsional | `http://127.0.0.1:3005` |

Setup ini ditujukan untuk pemakaian lokal. Batasi akses jaringan masuk ke API melalui firewall karena entry point backend mendengarkan pada semua antarmuka. [Entry point backend](../backend/src/server.js#L59).

## 0. Persiapan awal

- **Folder proyek.** Buka checkout `master` di Visual Studio Code. Jika belum punya checkout, pasang Git dan gunakan **Git: Clone** di Command Palette dengan repo mirror Anda. Sesuaikan path pada blok Command Prompt jika foldernya berbeda dari `D:\monitoring-magang`. [Git untuk Windows](https://git-scm.com/install/windows) · [Visual Studio Code](https://code.visualstudio.com/download) · [Repository mirror](https://github.com/HisyamSamAm/Monitoring_System_APTIKA_Tools).
- **Node.js dan npm.** Gunakan Node.js LTS x64. Node 26 dan npm bawaannya sudah tersedia di mesin yang diperiksa. Buka Command Prompt baru setelah memasang Node jika menyiapkan komputer lain. [Installer Node.js](https://nodejs.org/en/download).
- **PostgreSQL dan pgAdmin.** Di Windows, keduanya tersedia melalui installer PostgreSQL. Pada mesin ini, servis `postgresql-x64-18` sudah berjalan di port `5432`. Siapkan kata sandi akun PostgreSQL yang biasa Anda gunakan. [Installer PostgreSQL untuk Windows](https://www.postgresql.org/download/windows/).
- **Akses internet untuk instalasi.** Siapkan akses ke registry npm serta unduhan Prisma dan Chromium. Bagian backend mencakup langkah pemasangannya.

Untuk setup inti, ikuti bagian 1–5. Redis dan WhatsApp memiliki langkah tersendiri yang dapat diikuti setelah dashboard berfungsi.

## 1. Buat database lewat pgAdmin

Buka **Start → PostgreSQL 18 → pgAdmin 4**. Gunakan server PostgreSQL lokal yang sudah terdaftar. Jika daftar **Servers** kosong, klik kanan **Servers → Register → Server…**, lalu isi:

| Tab | Pengaturan | Nilai |
| --- | --- | --- |
| General | Name | `PostgreSQL Lokal` |
| Connection | Host name/address | `127.0.0.1` |
| Connection | Port | `5432` |
| Connection | Maintenance database | `postgres` |
| Connection | Username | `postgres` atau akun admin PostgreSQL lokal Anda |
| Connection | Password | Kata sandi akun admin PostgreSQL yang sudah Anda miliki |

Setelah tersambung, klik kanan **Databases → Create → Database…**. Isi **Database** dengan `monitoring-system`, pilih akun PostgreSQL yang sedang Anda gunakan sebagai **Owner**, lalu klik **Save**.

Jika nama tersebut sudah ada, periksa bahwa database itu memang milik setup Monitoring APTIKA sebelum menggunakannya. [Pendaftaran server](https://www.pgadmin.org/docs/pgadmin4/9.17/server_dialog.html) · [Pembuatan database](https://www.pgadmin.org/docs/pgadmin4/9.17/database_dialog.html).

## 2. Isi konfigurasi backend lewat editor

Buka `D:\monitoring-magang` melalui **File → Open Folder** di Visual Studio Code. Periksa indikator branch di kiri bawah. Di Explorer VS Code, klik kanan folder **backend → New File** dan beri nama `.env`. Jika file sudah ada, buka file tersebut dan periksa isinya.

Salin pengaturan di bawah ini. Contoh memakai akun `postgres`. Jika Anda memakai akun PostgreSQL lain di pgAdmin, sesuaikan nama pengguna dan kata sandinya. Isi `JWT_SECRET` dengan rahasia acak panjang untuk login. Jika kata sandi PostgreSQL memuat karakter seperti `@`, `#`, atau `%`, gunakan bentuk URL-encoded di `DATABASE_URL`.

```dotenv
DATABASE_URL="postgresql://postgres:GANTI_PASSWORD@127.0.0.1:5432/monitoring-system?schema=public"
JWT_SECRET="GANTI_DENGAN_RAHASIA_ACAK_ANDA"
PORT=3001
WA_ALERTS_ENABLED=false
```

Simpan dengan **Ctrl+S**. Jika memakai Notepad, pilih **Save as type → All files** agar nama file benar-benar `.env`. Backend mengambil `JWT_SECRET` saat membuat token login. [Konfigurasi Prisma](../backend/prisma/schema.prisma#L1) · [Controller login](../backend/src/controllers/auth.controller.js#L24).

## 3. Siapkan backend

Buka **Command Prompt** dari menu Start. Jalankan baris berikut satu per satu dan lanjutkan setelah setiap perintah berhasil.

```bat
cd /d D:\monitoring-magang\backend
npm ci --include=dev
npm run prisma:generate
npm exec -- prisma migrate deploy
npm exec -- playwright install chromium
```

Berikut catatan untuk menyesuaikan urutan README dengan checkout saat ini.

- `npm install` bisa digunakan. Panduan memakai `npm ci` agar versi paket mengikuti lockfile yang sudah ada.
- `npm run prisma:migrate -- --name init` menjalankan `migrate dev`. Pakai itu saat mengembangkan skema dan sudah menyiapkan *shadow database* atau izin membuatnya. Untuk menerapkan migrasi yang sudah tersedia ke database baru, gunakan `migrate deploy`. Saat Prisma menampilkan datasource, pastikan nama database adalah `monitoring-system` di `127.0.0.1:5432`. [Alur migrasi Prisma](https://www.prisma.io/docs/orm/v6/prisma-migrate/workflows/development-and-production) · [Izin shadow database](https://www.prisma.io/docs/orm/v6/prisma-migrate/understanding-prisma-migrate/shadow-database).
- `node prisma/seed.js` bersifat opsional. Seed menghapus data inti dan mengisi katalog target aktif. Untuk uji pertama, buat akun dari dashboard dan tambahkan satu target lokal bila diperlukan. [Seed proyek](../backend/prisma/seed.js#L4).
- Chromium tetap perlu dipasang dari folder backend. Entry point Express menjalankan browser bawaan Playwright saat startup. [Instalasi browser Playwright](https://playwright.dev/docs/browsers#install-browsers) · [Startup backend](../backend/src/server.js#L59).

## 4. Jalankan aplikasi

Buka **Command Prompt kedua** untuk frontend.

```bat
cd /d D:\monitoring-magang
npm ci --include=dev
npm run dev -- --hostname 127.0.0.1 --port 3000
```

Buka [dashboard lokal](http://127.0.0.1:3000/) dan tunggu halaman login. Kemudian kembali ke **Command Prompt pertama** untuk menjalankan backend.

```bat
cd /d D:\monitoring-magang\backend
npm run dev
```

Biarkan kedua jendela terbuka. Tunggu log **Playwright Browser siap!** di jendela backend.

## 5. Verifikasi dari browser dan pgAdmin

1. Buka [liveness API](http://localhost:3001/api/health/live). Respons JSON seharusnya memuat `"status":"ok"`.
2. Buka kembali [dashboard](http://127.0.0.1:3000/). Pilih **Daftarkan Akun**, buat akun uji, lalu masuk. Database baru dapat memiliki katalog kosong. [Form pendaftaran](../app/page.tsx#L353).
3. Untuk uji uptime dan screenshot, klik database **monitoring-system** di pgAdmin lalu pilih **Tools → Query Tool**. Jalankan SQL di bawah ini dengan tombol **Execute**. Target yang ditambahkan adalah dashboard lokal sendiri.

```sql
INSERT INTO public.departments (code, name)
VALUES ('APTIKA-LOCAL', 'OPD Uji Lokal')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.applications (department_id, name, url, is_active, updated_at)
SELECT d.id, 'Dashboard Uji Lokal', 'http://127.0.0.1:3000/', true, CURRENT_TIMESTAMP
FROM public.departments AS d
WHERE d.code = 'APTIKA-LOCAL'
  AND NOT EXISTS (
    SELECT 1 FROM public.applications AS a
    WHERE a.department_id = d.id AND a.name = 'Dashboard Uji Lokal'
  );
```

Restart backend dengan **Ctrl+C** lalu `npm run dev`, sementara frontend tetap berjalan. Lihat **Daftar Aplikasi & Uptime** dan tunggu **Dashboard Uji Lokal** berstatus `ONLINE`. Batch screenshot pertama dimulai sekitar 10 detik setelah startup worker. File yang dihasilkan dapat dilihat di `public/screenshots/aptika-local/dashboard-uji-lokal.webp`. [Worker uptime](../backend/workers/uptimeWorker.js#L163) · [Worker screenshot](../backend/workers/monitoringWorker.js#L115).

Buka [readiness API](http://127.0.0.1:3001/api/health/ready) untuk memeriksa PostgreSQL dan Redis. Endpoint ini mengembalikan HTTP 200 saat kedua dependensi sehat dan HTTP 503 jika salah satunya bermasalah atau Redis belum dikonfigurasi. Untuk melihat hasil kedua pemeriksaan, gunakan `dependencies.database` dan `dependencies.redis` di respons JSON. Login, katalog, uptime, dan screenshot tetap dapat berjalan tanpa Redis. [Pemeriksaan readiness](../backend/src/health/readiness.js#L24) · [Hasil audit deployment](audit-handover.md#6-pemeriksaan-deployment-lokal).

## 6. Opsional — Redis lokal atau Upstash

Worker uptime dan screenshot berjalan dari proses backend dan menyimpan data melalui Prisma. Saat `/api/health/ready` dipanggil pada API lokal, backend membaca `REDIS_URL` dari konfigurasi startup, mengirim `PING` melalui ioredis, lalu menutup koneksi. [Startup lokal](../backend/src/server.js#L14) · [Pemeriksaan Redis](../backend/src/health/readiness.js#L3).

### Uji Redis lokal

Jika ingin menyiapkan layanan Redis terpisah, buka **Docker Desktop** dan tunggu engine aktif. Dari Command Prompt, jalankan blok berikut saat pertama kali membuat container. BullMQ mendukung Redis 6.2 atau lebih baru. [Docker Desktop untuk Windows](https://docs.docker.com/desktop/setup/install/windows-install/) · [Dokumentasi BullMQ](https://docs.bullmq.io/quick-start) · [Image Redis resmi](https://hub.docker.com/_/redis/tags?name=7-alpine).

```bat
docker run -d --name aptika-redis -p 127.0.0.1:6379:6379 redis:7-alpine
docker exec aptika-redis redis-cli ping
```

Respons `PONG` mengonfirmasi layanan Redis aktif. Jika memilih Redis lokal, atur `REDIS_URL=redis://127.0.0.1:6379` di `backend/.env` dan mulai ulang backend. Untuk penggunaan berikutnya, buka **Containers → aptika-redis** di Docker Desktop, lalu gunakan tombol **Start** atau **Stop**. [Tampilan Containers di Docker Desktop](https://docs.docker.com/desktop/use-desktop/container/).

### Jika deployment menggunakan Upstash

Pencarian di kedua branch dan riwayat Git yang tersedia tidak menemukan referensi Upstash. Provider Redis masih bisa ditentukan oleh environment variable di platform deployment. Konfigurasi milik deployment belum diperiksa.

Untuk klien ioredis, Upstash menyediakan koneksi **TCP/TLS** di **Upstash Console → database Redis → Connect → TCP**. Format URL-nya `rediss://default:KATA_SANDI@HOST:6379`. Masukkan URL TCP itu sebagai `REDIS_URL` di `backend/.env`, mulai ulang backend, lalu cek [readiness API lokal](http://127.0.0.1:3001/api/health/ready). URL dan token REST digunakan oleh SDK Upstash yang berbasis HTTP. [Koneksi Upstash untuk Express/ioredis](https://upstash.com/docs/redis/quickstarts/express).

## 7. Opsional — bot WhatsApp

Selesaikan pemeriksaan dashboard dahulu. Dari VS Code, buat atau buka `wa-bot-riset/.env` dan isi pengaturan berikut.

```dotenv
HOST=127.0.0.1
PORT=3005
BACKEND_URL=http://127.0.0.1:3001
AUTH_DIR=./auth_info
API_KEY=GANTI_DENGAN_NILAI_ACAK
ADMIN_NUMBERS=GANTI_DENGAN_NOMOR_ADMIN
```

Buka **Command Prompt ketiga**.

```bat
cd /d D:\monitoring-magang\wa-bot-riset
npm ci
npm start
```

Di ponsel, buka WhatsApp → **Perangkat tertaut** dan pindai QR di terminal bot. Buka [status koneksi bot](http://127.0.0.1:3005/health) dan periksa bahwa `state` bernilai `open`. Untuk mengaktifkan alert, ganti `WA_ALERTS_ENABLED` di `backend/.env` menjadi `true`, lalu tambahkan tiga pengaturan berikut dan restart backend.

```dotenv
WA_BOT_URL=http://127.0.0.1:3005
WA_BOT_API_KEY=GANTI_DENGAN_API_KEY_BOT
WA_ALERT_TARGETS=GANTI_DENGAN_NOMOR_TUJUAN_UJI
```

Samakan `WA_BOT_API_KEY` dengan `API_KEY` bot. Gunakan nomor WhatsApp yang Anda kendalikan. [Panduan bot](../wa-bot-riset/README.md#L19) · [Konfigurasi alert](../backend/src/notifier/whatsappNotifier.js#L107).

## Berhenti dan menjalankan kembali

Tekan **Ctrl+C** pada jendela aplikasi yang ingin dihentikan. Berikutnya, gunakan kembali `npm run dev` di root dan di folder backend. Database `monitoring-system` tetap tersimpan di PostgreSQL Windows. Jalankan ulang instalasi atau migrasi saat dependensi atau skema berubah.

| Gejala | Yang diperiksa |
| --- | --- |
| pgAdmin gagal tersambung | Buka aplikasi **Services** dan periksa status servis `postgresql-x64-18`. Periksa kata sandi akun PostgreSQL di **Connection**. |
| Prisma gagal terhubung | Cocokkan nama pengguna, kata sandi, dan nama database di `DATABASE_URL` dengan yang ada di pgAdmin. |
| Prisma `P1012` menyebut model `Ticket` | Periksa indikator branch di VS Code. Setup ini memakai `master`. |
| Chromium executable tidak ditemukan | Jalankan kembali `npm exec -- playwright install chromium` dari folder backend. |
| Login menjawab HTTP 500 | Cek `JWT_SECRET` di `backend/.env` dan restart backend. |
