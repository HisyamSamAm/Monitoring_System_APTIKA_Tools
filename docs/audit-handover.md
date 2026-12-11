# Audit handover Monitoring System APTIKA Tools

- **Tanggal pemeriksaan** 2 Desember 2026 WIB
- **Baseline pengembangan** `master` pada `d033ecc`
- **Pembanding** `frontend` pada `7e290cd`

## Ringkasan

Sistem ini membantu APTIKA/Diskominfo Jawa Barat memantau aplikasi Perangkat Daerah (OPD). Operator dapat melihat aplikasi yang bermasalah, mencatat penanganan insiden, dan menerima pemberitahuan. Audit mengasumsikan penggunaan oleh tim operasional dengan beberapa pengguna, serta ratusan target pemantauan. Dataset impor di `master` berisi 329 entri.

Gunakan **`master` sebagai dasar handover lokal**. Cabang ini memiliki dashboard yang terhubung ke API, migrasi PostgreSQL yang dapat dijalankan dari database kosong, dan worker. `frontend` berguna sebagai referensi UI demo. Prioritas dari audit ialah memastikan kesiapan API, menetapkan otorisasi di server, dan memberi penanda yang jelas pada laporan yang masih memakai data contoh.

Superpowers dipakai untuk membagi pemeriksaan riwayat Git, frontend, dan backend, serta memverifikasi hasil dengan build, tes, dan smoke test lokal. Pemeriksaan keamanan dilakukan melalui pembacaan kode. Tautan di bawah mengacu ke commit yang diaudit.

## 1. Tujuan, pengguna, dan modul

| Modul | Kegunaan | Sumber dan kondisi di `master` |
| --- | --- | --- |
| Dashboard dan ringkasan OPD | Melihat aplikasi online, peringatan, offline, serta sebarannya per OPD | Status terkini membaca katalog API. Grafik tren menyintesis titik historis dari keadaan terkini. Detail OPD adalah rute `/opd/[id]` dengan fetch terpisah. |
| Daftar Aplikasi & Uptime | Mencari, memfilter, dan mengelola aplikasi yang dipantau | Daftar terkini membaca API. Riwayat uptime pada tampilan daftar mengisi hari sebelumnya dengan angka 100%. Form tambah aplikasi memiliki masalah pemetaan OPD. |
| Insiden | Melihat gangguan, riwayat tindakan, dan mengubah status penanganan | Daftar membaca PostgreSQL via API. Worker membuat insiden otomatis saat cek gagal. Handler detail dan ubah status memiliki masalah tipe ID. |
| SSL dan screenshot | Melihat masa berlaku sertifikat serta bukti visual gangguan | Worker SSL mengisi metadata sertifikat di aplikasi. Modal insiden memakai endpoint screenshot. Detail OPD masih menampilkan placeholder screenshot dan rekap tanggal tetap. |
| Response time dan laporan | Membandingkan latensi, uptime, kejadian gangguan, dan periode layanan | Layar mengambil katalog nyata, lalu menyimulasikan sebagian metrik, grafik, dan histori. |
| Ekspor laporan | Memilih jenis, OPD, periode, dan mengunduh laporan | Riwayat tersimpan di browser. Ekspor membuat ringkasan metadata, opsi PDF membuka dialog cetak, dan opsi Excel menghasilkan HTML berekstensi `.xls`. |
| Notifikasi | Melihat pemberitahuan dan menandai sudah dibaca | Pusat notifikasi membaca dan mengubah data melalui API. Jumlah dan pratinjau di header masih memakai fixture. |
| Pengguna, integrasi, audit, pengaturan | Mengelola akun, menyiapkan koneksi, dan meninjau aktivitas | Daftar/buat pengguna terhubung ke API. Sebagian operasi pengguna dan integrasi belum tersambung. Audit trail memakai fixture. Pengaturan memakai state lokal. |
| Bot WhatsApp | Menerima alert, menjawab permintaan status, dan mencatat metrik pengiriman | Layanan Baileys terpisah membaca status aplikasi melalui API Express dan menerima permintaan pengiriman dari notifier. |

Rujukan modul [tab dashboard](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/app/page.tsx#L165), [detail OPD](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/app/opd/%5Bid%5D/page.tsx#L40), [pusat notifikasi](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/components/notifications/NotificationsView.tsx#L37), [ekspor](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/components/reports/ExportReportView.tsx#L110), dan [bot WhatsApp](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/wa-bot-riset/README.md#L30).

UI mengenali empat peran. **Super admin** dapat mengelola pengguna, pengaturan, dan insiden. **Admin OPD** dimaksudkan dapat mengubah insiden milik OPD-nya. **Operator** dapat mengubah insiden berdasarkan aturan UI saat ini. **Eksekutif** berperan sebagai pemantau. Aturan tersebut terlihat di React Context. Penegakan hak akses API perlu ditangani di server. [Pemetaan peran dan izin di UI](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/lib/auth-context.tsx#L113).

## 2. Pemeriksaan branch

| Aspek | `master` | `frontend` |
| --- | --- | --- |
| Commit yang diaudit | `d033eccd3045e17adc2b6b00257e32aa0246b2ef`, 1 Desember 2026 | `7e290cd915b12466da99c30e4d9e5f2f6c7b85e6`, 7 September 2026 |
| UI | Login berbasis API, polling, sejumlah modul membaca database lewat Express | Demo berbasis fixture, akun demo disimpan di `localStorage`, dan UI belum memanggil backend |
| API | Autentikasi, aplikasi, pengguna, insiden, notifikasi, screenshot, dan health check | Kerangka autentikasi, aplikasi, serta health check. Router aplikasi memiliki middleware JWT dan peran admin untuk mutasi. |
| Pemantauan | Worker uptime, screenshot, SSL, retensi, dan alert WhatsApp | Tidak ada worker aktif pada startup. Modul antrean berada di tahap fondasi. |
| Migrasi database | `20260918063316_init`, beberapa migrasi lama tersimpan sebagai cadangan | `20260902044037_init`, skema masih merujuk model `Ticket` yang tidak didefinisikan |
| Deployment dan artefak | Backend memiliki entry Vercel. Bot punya paket dan Dockerfile sendiri. Ada 410 file screenshot terlacak. | Tidak ada konfigurasi deploy tersebut. Tidak ada file screenshot terlacak. `tsconfig.tsbuildinfo` ikut terlacak. |

Kedua remote memiliki pasangan SHA yang sama. `origin` di workspace menunjuk ke mirror milik HisyamSamAm. `git merge-base master origin/frontend` keluar dengan kode 1 pada clone lengkap. Git menghitung 68 commit di sisi `master` dan satu commit akar di sisi `frontend`. Perbandingan pohon `frontend` ke `master` mencakup 508 file, dengan 16.097 baris ditambah dan 1.889 baris dihapus.

Pohon `components/` di `frontend` identik dengan commit `c7e8f65` di riwayat `master`, sehingga komponen snapshot sudah masuk ke jalur utama. Ada gitlink tanpa `.gitmodules` pada masing-masing cabang, yaitu `Monitoring_System_APTIKA_Tools` pada `frontend` dan `wa-bot-lama` pada `master`. Riwayat yang terpisah membuat integrasi ulang seluruh cabang berisiko menduplikasi pekerjaan. [Upstream](https://github.com/velchan15/Monitoring_System_APTIKA_Tools), [mirror](https://github.com/HisyamSamAm/Monitoring_System_APTIKA_Tools), [commit snapshot](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/commit/7e290cd915b12466da99c30e4d9e5f2f6c7b85e6), dan [commit integrasi komponen](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/commit/c7e8f65).

## 3. Arsitektur dan teknologi

| Lapisan | Implementasi |
| --- | --- |
| Frontend | Next.js App Router 14.2.35, React 18.3.1, TypeScript 5.9.3, Tailwind CSS 3.4.19, Recharts 3.10.1, Lucide, `clsx`, dan `tailwind-merge`. Versi tersebut berasal dari lockfile. State memakai React hooks dan Context. Fetch browser dijalankan di komponen, dengan polling 30 detik di sejumlah layar. |
| Backend | Node.js 20+ menurut manifest, Express 5.2.1 dan Prisma Client 6.19.3 pada lockfile `master`. Bcrypt memeriksa kata sandi dan `jsonwebtoken` membuat JWT. Axios mengecek HTTP, TLS bawaan Node memeriksa sertifikat, dan Playwright 1.63.0 menjalankan Chromium. |
| Database | PostgreSQL melalui `DATABASE_URL`. Riwayat commit menyebut migrasi dari Railway ke Supabase. Next.js memanggil Express, sedangkan Express dan worker mengakses PostgreSQL dengan Prisma. |
| Antrean | Redis/ioredis 5.11.1 dan BullMQ 5.81.4 masih tercantum. Worker yang aktif memakai timer dalam proses Node. Modul scheduler BullMQ dan checker tidak menjadi jalur pemantauan utama. |
| Integrasi | Baileys 7.0.0-rc14 pada bot WhatsApp. Nodemailer dan pengujian webhook tersedia di router integrasi yang belum dipasang. Endpoint status bot dan format permintaan pengiriman menyediakan titik sambung untuk layanan lain. |
| Distribusi | Next.js di root, Express di `backend/`, dan bot di `wa-bot-riset/` dengan lockfile terpisah. Entry Vercel menjalankan API saja. Proses monitoring kontinu memerlukan layanan persisten. Dockerfile bot menyediakan volume `/data` untuk sesi. |

Rujukan [dependensi Next.js](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/package.json), [dependensi backend](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/package.json), [skema Prisma](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/prisma/schema.prisma), [riwayat Supabase](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/commit/b6904fb), dan [entry Vercel](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/api/index.js).

### Relasi data utama

- `Department` mengelompokkan `Application` dan `User`. Setiap pengguna mempunyai `Role` dan dapat mempunyai departemen.
- `MonitoringNode` dan `Application` terhubung ke `MonitoringLog`. Log menyimpan kode HTTP, waktu respons, dan keberhasilan. `Screenshot` terhubung ke satu log dan menyimpan referensi file.
- `UptimeDailySummary` unik per aplikasi dan tanggal. `Incident` terhubung ke aplikasi. `Notification` dan `IncidentUpdate` terhubung ke insiden.
- Skema juga memiliki `MaintenanceSchedule` dan `AuditLog`. Keberadaan tabel belum membuktikan adanya alur UI dan API untuk setiap model. Skema `frontend` juga mendefinisikan `SchedulerHeartbeat`.

Rujukan [model dan relasi master](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/prisma/schema.prisma#L11) dan [model frontend](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/7e290cd915b12466da99c30e4d9e5f2f6c7b85e6/backend/prisma/schema.prisma#L182).

## 4. Alur kerja antarlapisan

```mermaid
flowchart LR
    UI["Browser / Next.js"] -->|"Login dan permintaan data"| API["Express"]
    API -->|"Prisma"| DB[("PostgreSQL")]
    Worker["Worker uptime, SSL, screenshot, dan retensi"] -->|"Status, log, insiden, dan ringkasan"| DB
    Worker -->|"HTTP, TLS, Chromium"| Target["Aplikasi OPD aktif"]
    Worker --> File["File screenshot"]
    Worker --> Notifier["Notifier WhatsApp"]
    Notifier --> DB
    Notifier --> Bot["Bot Baileys"]
    Bot -->|"Status aplikasi"| API
    Bot --> WA["WhatsApp"]
```

1. **Login dan sesi.** UI root mengirim email dan kata sandi ke `/api/auth/login`. Controller mengambil akun dan peran dari PostgreSQL, memeriksa hash bcrypt, lalu mengembalikan JWT dan profil. Gate root membaca keberadaan token di `sessionStorage`. React Context membaca profil dari penyimpanan yang sama. Sebagian pemanggil API masih membaca `localStorage`. Rute detail OPD memakai entry point tersendiri. [Login UI](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/app/page.tsx#L304) dan [controller](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/controllers/auth.controller.js#L9).
2. **Dashboard dan manajemen.** Komponen memanggil Express sesuai `NEXT_PUBLIC_API_URL`. Katalog dimuat bersama departemen lewat Prisma. Dashboard menghitung agregat status dari respons, lalu memperbarui daftar secara periodik. Aplikasi dan insiden memiliki handler perubahan data dan pusat notifikasi memiliki handler tandai baca. [Fetch dashboard](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/app/page.tsx#L98) dan [route Express](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/app.js#L44).
3. **Uptime dan insiden.** Worker memilih aplikasi aktif, memeriksa URL dalam batch 20 dengan timeout 15 detik, dan mencatat satu log per cek. Respons lambat di atas lima detik menjadi `WARNING`. Gagal cek menjadi `OFFLINE` dan dapat membuka satu insiden jika cek tidak menemukan insiden aktif. Ringkasan harian dihitung dari jumlah cek dan jumlah sukses. Saat aplikasi pulih, worker memperbarui status aplikasi tanpa menutup insiden. [Worker uptime](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/workers/uptimeWorker.js#L40).
4. **SSL, screenshot, dan retensi.** Pemeriksaan SSL dijadwalkan setiap enam jam. Worker screenshot menjalankan batch setelah jeda awal, lalu setiap 12 jam. Ia menulis gambar ke `public/screenshots` dan mencatat referensi pada log terbaru bila ada. Endpoint screenshot juga memiliki jalur capture sesuai permintaan. Worker uptime menghapus log yang lebih lama dari 12 jam, sementara worker retensi terpisah memakai konfigurasi default tujuh hari. [SSL](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/workers/sslWorker.js#L9), [screenshot](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/workers/monitoringWorker.js#L8), dan [retensi](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/workers/retentionWorker.js#L6).
5. **Alert WhatsApp.** Insiden baru dikumpulkan per siklus dan dikirim secara asinkron ke notifier, yang dapat mengirim per aplikasi atau sebagai rekap. Bot memiliki antrean pengiriman, retry, dan metrik. Perintah chatbot seperti `!status`, `!down`, dan `!cek` memakai endpoint status bot di Express. [Notifier](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/notifier/whatsappNotifier.js#L158) dan [klien bot](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/wa-bot-riset/src/backendClient.js#L1).

## 5. Temuan awal dan risiko

### Prioritas sebelum penggunaan operasional

1. **Otorisasi API longgar.** Router `master` memasang operasi aplikasi, insiden, akun, dan notifikasi tanpa guard yang setara dengan login UI. Pembuatan akun membaca peran dari input. Penghapusan aplikasi menghapus data terkait melalui cascade. Terapkan autentikasi, izin per tindakan, cakupan OPD, dan perlindungan penghapusan di server. [Route aplikasi](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/routes/application.routes.js#L45), [route insiden](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/routes/incidentRoutes.js#L9), dan [skema cascade](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/prisma/schema.prisma#L92).
2. **Pembatasan tujuan jaringan dan gateway bot.** Capture screenshot menerima URL dari klien. Worker membuka URL aplikasi tersimpan. Gateway bot hanya mewajibkan API key jika dikonfigurasi, dan pembatasan nomor pengirim melonggar jika daftar admin kosong. Batasi target ke aplikasi terdaftar, batasi trafik keluar worker, serta wajibkan identitas layanan dan daftar pengirim pada gateway. [Capture](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/app.js#L59), [guard bot](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/wa-bot-riset/src/server.js#L25), dan [aturan pengirim](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/wa-bot-riset/src/commands.js#L20).
3. **Seed menghapus data dan memuat nilai tetap.** `backend/prisma/seed.js` menghapus aplikasi, pengguna, departemen, peran, dan node sebelum mengisi data. Ada nilai kredensial yang tertulis di konfigurasi contoh dan seed, serta fallback JWT statis di kode. Untuk bootstrap handover, gunakan database baru dan data uji. Sebelum pemakaian riil, pindahkan rahasia keluar dari Git dan rotasi nilai yang pernah dipakai. Bukti ada di `backend/prisma/seed.js:4–39`, `backend/.env.example:2`, dan `backend/src/middlewares/auth.js:11`.
4. **Readiness dan startup memiliki ketergantungan yang salah sambung.** Prisma diekspor sebagai instance, sementara dua entry point membaca properti `prisma`. Modul Redis mengekspor `getRedisConnection`, sementara server dan modul antrean membaca `redisConnection`. Tes health dengan mock melewati masalah itu. Di Windows, startup juga memerlukan Chromium bawaan karena inisialisasi global tidak memakai `CHROME_EXECUTABLE_PATH`. [Ekspor Prisma](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/db/prisma.js#L11), [entry server](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/server.js#L4), dan [ekspor Redis](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/queues/connection.js#L18).
5. **Data laporan dapat memberi kesan akurat.** Uptime historis, durasi/jumlah gangguan, grafik latensi, dan tren memakai nilai sintetis. Riwayat audit bersumber dari fixture dan hasil ekspor berisi metadata. Gunakan log dan ringkasan nyata untuk pelaporan SLA, serta labeli layar yang masih simulasi. [Uptime](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/components/reports/UptimeReportView.tsx#L58), [gangguan](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/components/reports/DisruptionReportView.tsx#L36), [latensi](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/components/responsetime/ResponseTimeView.tsx#L71), dan [audit](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/components/audit/AuditTrailView.tsx#L116).

### Prioritas untuk stabilitas handover

6. **Timer ganda dan ringkasan rentan bentrok.** Factory `createApp()` dan callback `listen()` memulai worker SSL dan uptime. Dengan 329 target, 17 batch lambat dapat menghabiskan sekitar 255 detik dari timeout HTTP saja, melebihi interval uptime 60 detik. Ringkasan memakai baca-ubah-tulis dan menimpa `avgResponseMs` dengan hasil cek terbaru. Retensi 12 jam mengalahkan default tujuh hari dan tidak menghapus file screenshot. Satukan scheduler, cegah overlap, hitung agregat secara atomik, dan selaraskan retensi log dengan file. [Startup worker](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/app.js#L27), [worker uptime](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/workers/uptimeWorker.js#L97), dan [retensi](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/workers/retentionWorker.js#L6).
7. **Kontrak insiden dan aplikasi tidak selaras.** Handler detail serta pembaruan status meneruskan ID URL sebagai string ke kolom `Int`. Penyelesaian juga belum mengisi `resolvedAt`. Form tambah aplikasi mengirim `departmentCode`, tetapi controller mengambil `departmentId` dan bisa memilih OPD pertama. Seragamkan tipe ID, status, tanggal, dan kode OPD antara form, API, dan database. [Controller insiden](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/controllers/incidentController.js#L62), [form aplikasi](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/components/dashboard/AddApplicationModal.tsx#L60), dan [controller aplikasi](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/controllers/application.controller.js#L17).
8. **Sesi dan integrasi frontend punya jalur terputus.** Sebagian komponen masih membaca token dari `localStorage`, dan respons login tidak memberi `opdCode` yang dipakai untuk izin edit admin OPD. Detail OPD, tambah aplikasi, dan tes WA masih memakai `localhost` langsung. Endpoint `/api/roles`, perubahan pengguna, dan mount integrasi SMTP/webhook belum tersedia di alur yang dipanggil UI. Tetapkan satu kontrak sesi dan URL API, lalu cek setiap aksi melalui rute aslinya. [Sesi](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/lib/auth-context.tsx#L87), [klien pengguna](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/lib/data/users.ts#L46), [UI integrasi](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/components/integrations/IntegrationsView.tsx#L46), dan [mount Express](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/app.js#L44).
9. **Uji bot dan implementasi berbeda kontrak.** Pada Node 22, 12 dari 60 tes bot gagal. Contohnya perubahan status `queued` ke `QUEUED`, bentuk metrik, respons untuk pesan panjang, dan rute status/QR lama. Antrean dalam memori juga dapat hilang saat proses restart. Sepakati kontrak dengan konsumen bot dan uji siklus pengiriman sebelum mengandalkan notifikasi. [Handler bot](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/wa-bot-riset/src/server.js#L92) dan [tes kontrak](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/wa-bot-riset/test/server.test.js#L76).
10. **Instruksi deployment tertinggal.** README menyebut screenshot sekitar satu menit dan uptime 30 detik, sementara timer kode memakai 12 jam dan 60 detik. Dockerfile root memanggil `node index.js` padahal file tersebut tidak ada di root. Konfigurasi Vercel melewatkan worker dan belum membuktikan penyimpanan screenshot persisten. Kedua cabang belum memiliki workflow CI terlacak. Dokumentasikan entry point aktual, pemilik worker, tempat simpan file, serta konfigurasi lokal yang aman. [README](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/README.md#L97), [Dockerfile](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/Dockerfile#L24), dan [entry serverless](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/api/index.js).

## 6. Pemeriksaan deployment lokal

Pemeriksaan berlangsung di salinan commit sementara pada Windows. Data uji berisi satu pengguna, satu OPD, dan satu aplikasi sintetis yang dinonaktifkan agar worker tidak menghubungi target eksternal. PostgreSQL 18 diinisialisasi pada port terpisah `43102` dan Redis pada `43103`. Pemeriksaan browser membatasi koneksi ke loopback. Seed bawaan proyek tidak digunakan.

| Pemeriksaan | `master` | `frontend` |
| --- | --- | --- |
| Instalasi dependensi dari lockfile | `npm ci --ignore-scripts` berhasil pada root, backend, dan bot | Berhasil pada root dan backend |
| Build Next.js | Exit 0 pada Node 26.13.0. Ada tiga peringatan dependensi hook di `StatusTrendChart.tsx`. | Exit 0 pada Node 26.13.0 |
| Startup UI | HTTP 200 dan halaman login tampil | HTTP 200 dan dashboard demo tampil di Chrome |
| PostgreSQL | `prisma generate` berhasil. `prisma migrate deploy` menerapkan satu migrasi di database baru. `SELECT 1` berhasil. | `prisma generate` dan `prisma validate` gagal dengan `P1012` pada `schema.prisma:211`. Relasi `IncidentUpdate.ticket` merujuk model `Ticket` yang tidak ada. Proses backend keluar dengan kode 1 karena Prisma Client belum bisa dibuat. |
| Redis | `PING` menghasilkan `PONG` pada instance sementara | Backend terhenti di Prisma |
| Startup API | Percobaan awal berhenti karena Chromium bawaan belum ada. Setelah `playwright install chromium --only-shell`, entry point standar `node src/server.js` berjalan. Log startup mencatat uptime dan SSL masing-masing mulai dua kali. | Startup keluar dengan kode 1 karena Prisma Client belum bisa dibuat. |
| Browser → API → database → UI | Login dan katalog sama-sama HTTP 200 pada entry point standar dan entry serverless yang dibungkus HTTP lokal. Aplikasi dari PostgreSQL terlihat di UI. Browser mencatat nol error JavaScript selama alur itu. | UI demo tampil dari fixture |
| Health check | Kedua entry point mengembalikan `live` HTTP 200 dan `ready` HTTP 500 meski `SELECT 1` dan `PING` berhasil langsung. Stack menunjuk ke pembacaan `$queryRawUnsafe` dari Prisma yang `undefined`. | Startup backend tidak tercapai |
| Tes backend dan bot | Backend 16/16 lulus dengan `VERCEL=1` untuk menonaktifkan timer pada factory dan dependensi health tiruan. Bot pada Node 22.23.5 lulus 48/60. | Tes backend belum dijalankan penuh karena Prisma Client gagal dibuat |

Sumber kegagalan yang diuji [launch Chromium pada startup](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/server.js#L59), [implementasi readiness](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/health/readiness.js#L1), dan [relasi Ticket](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/7e290cd915b12466da99c30e4d9e5f2f6c7b85e6/backend/prisma/schema.prisma#L204).

### Urutan mulai dari nol

1. Gunakan `master`, Node LTS, dan database PostgreSQL baru untuk proyek ini. Siapkan `DATABASE_URL`, `PORT`, dan `JWT_SECRET` untuk proses backend. Gunakan kredensial lokal sendiri. Tetapkan `NEXT_PUBLIC_API_URL=http://localhost:3001` untuk Next.js sebelum build atau menjalankan mode development. Rincian Redis dan persyaratan versi ada di bagian 7.
2. Dari `backend/`, pasang dependensi dengan `npm ci`, jalankan `npm run prisma:generate`, lalu `npm exec -- prisma migrate deploy` ke database lokal yang kosong. Pasang browser bawaan dengan `npm exec -- playwright install chromium`. Chrome yang sudah terpasang dapat dipakai worker screenshot, tetapi startup API standar memerlukan browser bawaan Playwright.
3. Siapkan akun dan data uji di database terisolasi. Seed bawaan menghapus tabel inti dan memuat katalog target, sehingga smoke test ini memakai fixture kecil tanpa URL aktif.
4. Jalankan `npm run dev` dari `backend/`. Dari root jalankan `npm ci` dan `npm run dev` di terminal terpisah, lalu buka `http://localhost:3000`. Periksa `/api/health/live` dan `/api/health/ready` secara terpisah. Selanjutnya, coba login dan pastikan aplikasi uji muncul di dashboard. Siapkan bot dan WhatsApp saat pemeriksaan sudah mencakup pengiriman notifikasi.

**Batas pemeriksaan.** Konfigurasi produksi Vercel, Supabase, Railway, kebijakan RLS/Data API, pengiriman WhatsApp nyata, capture situs OPD, migrasi database lama, dan perilaku pada beban produksi belum diuji. Temuan tentang kontrol akses dan tujuan jaringan berasal dari pembacaan kode. Pemeriksaan lokal hanya memakai data sintetis dan layanan sementara.

## 7. Prasyarat lokal yang berlaku

Pemeriksaan pada 2 Desember 2026 untuk `master` di `d033ecc`. Berlaku untuk checkout di Windows x64. Untuk pembanding, UI `frontend` dapat berjalan sebagai demo, sedangkan backend-nya tertahan pada skema Prisma.

### Matriks prasyarat

| Tujuan | Yang perlu disiapkan |
| --- | --- |
| Membuka UI dan halaman login | Node.js LTS x64, npm, dependensi root dari lockfile, browser biasa, dan port UI `3000` yang tersedia. Halaman login dapat dirender sebelum API aktif. |
| Login dan membaca data PostgreSQL | Tambahkan dependensi lengkap dari `backend/`, Prisma Client hasil generate, database PostgreSQL terpisah dengan migrasi aktif, satu akun uji dengan hash kata sandi dan role yang valid, `JWT_SECRET`, dan API di port `3001`. Proses backend standar juga memerlukan Chromium bawaan Playwright sejak startup. |
| Pemantauan uptime dan screenshot | Jalankan backend standar secara persisten. Siapkan aplikasi dengan `isActive=true`, departemen, dan URL HTTP(S) yang dapat dijangkau dari backend. Pemeriksaan sertifikat memerlukan URL HTTPS. Proses membutuhkan izin tulis ke `public/screenshots/`. Untuk uji pertama, gunakan satu situs lokal yang Anda kendalikan. |
| Antrean BullMQ | Di checkout ini, alur login, katalog, uptime, dan screenshot sudah diuji tanpa Redis. Untuk menyiapkan antrean BullMQ, gunakan Redis 6.2 atau lebih baru. Wiring antrean dan readiness masih perlu ditangani di kode. |
| Bot WhatsApp | Pasang paket di `wa-bot-riset/`, siapkan port `3005`, koneksi keluar ke WhatsApp, dan perangkat WhatsApp untuk pairing. Pakai direktori `AUTH_DIR` yang dapat ditulis dan dipertahankan antar-restart. Atur koneksi ke API monitoring untuk chatbot dan target notifikasi untuk alert. |

Jalur Windows yang telah diuji tidak membutuhkan Docker, Laragon, PHP, ataupun MySQL sebagai komponen aplikasi. Laragon hanya salah satu cara menyediakan layanan yang sesuai. Instalasi awal memerlukan akses ke registry npm dan unduhan biner Prisma serta Playwright. Playwright mendokumentasikan Windows 11 dan Windows Server 2019+ untuk versi yang didukung. Di Linux, gunakan distribusi yang didukung dan pasang dependensi sistem browser, misalnya melalui `npm exec -- playwright install --with-deps chromium`. Prisma juga mendokumentasikan kebutuhan Visual C++ Redistributable 2015 atau lebih baru di Windows. [Persyaratan Playwright](https://playwright.dev/docs/intro#system-requirements), [dependensi browser](https://playwright.dev/docs/browsers#install-system-dependencies), dan [persyaratan Prisma](https://www.prisma.io/docs/orm/v6/reference/system-requirements).

### Versi Node.js dan npm

Pakai Node.js **26 LTS x64 yang sudah terpasang** beserta npm bawaannya. Node 24 LTS atau Node 22.13+ pada seri 22 juga memenuhi deklarasi engine yang diperiksa. Entri `next` 14.2.35 sendiri mengizinkan Node 18, tetapi Playwright 1.63.0 meminta Node 20+, Sharp meminta 20.9+, dan dependensi lint terkunci membatasi instalasi lengkap pada `^20.19.0 || ^22.13.0 || >=24`. Node 18 dan 20 telah mencapai EOL. Ketiga lockfile memakai format v3. Gunakan `npm ci` dan sertakan dependensi pengembangan untuk build atau bootstrap. Backend mengimpor `redis-memory-server` saat runtime walaupun paket dicantumkan di `devDependencies`. [Lockfile root](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/package-lock.json#L976), [manifest backend](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/package.json#L36), [ekspor koneksi Redis](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/queues/connection.js#L1), dan [status rilis Node.js](https://nodejs.org/en/about/previous-releases).

### Konfigurasi yang perlu diisi

| Lokasi | Variabel | Keterangan |
| --- | --- | --- |
| `backend/.env` | `DATABASE_URL` | Wajib untuk login dan data. Gunakan role yang mempunyai akses ke database uji, misalnya dengan memiliki database tersebut. PostgreSQL 18.6 sudah dipakai dalam uji migrasi. |
| `backend/.env` | `JWT_SECRET` | Wajib untuk login. Gunakan rahasia lokal sendiri. Variabel ini belum dicantumkan di `backend/.env.example`. |
| `backend/.env` | `PORT` | Default `3001`. Jika diubah, sesuaikan URL klien. Beberapa layar masih mengasumsikan localhost dan port default. |
| `.env.local` di root | `NEXT_PUBLIC_API_URL` | Default `http://localhost:3001`. Isi sebelum `next dev` atau build jika URL berbeda. Nilai `NEXT_PUBLIC_*` menjadi bagian dari bundle browser. |
| `backend/.env` | `CHROME_EXECUTABLE_PATH` | Opsional untuk worker screenshot terjadwal. Entry backend standar dan capture sesuai permintaan tetap memakai browser bawaan Playwright. |
| `backend/.env` | `REDIS_URL` | Ada di contoh, tetapi tidak dipakai untuk membentuk koneksi Redis pada startup standar. Entry serverless memeriksa keberadaan variabel ini. |
| `backend/.env` | `WA_ALERTS_ENABLED` | Pakai `false` selama smoke test awal agar worker tidak mengirim alert. Jika bot dipakai, atur `WA_BOT_URL`, `WA_ALERT_TARGETS`, dan `WA_BOT_API_KEY` sesuai konfigurasi bot. |
| `wa-bot-riset/.env` | `HOST`, `PORT`, `BACKEND_URL`, `AUTH_DIR`, `API_KEY`, `ADMIN_NUMBERS` | Default bind `127.0.0.1:3005` dan API `http://127.0.0.1:3001`. Cocokkan `API_KEY` dengan `WA_BOT_API_KEY`. Isi `ADMIN_NUMBERS` untuk membatasi pengirim perintah chatbot. |

Pada bot, pairing terjadi lewat QR terminal atau kode jika `WA_PAIRING_NUMBER` diisi. `GET /health` menampilkan status koneksi WhatsApp pada field `state`. Rute status sekarang `/api/status`. README bot masih menunjuk ke `/api/wa/status` dan halaman `/qr`. Uji kirim di dashboard juga masih memakai URL localhost langsung dan tidak mengikuti key gateway. Ini berbeda dari jalur alert backend yang dapat mengirim key. [Konfigurasi bot](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/wa-bot-riset/src/config.js#L15), [entry point bot](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/wa-bot-riset/index.js#L28), [rute bot](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/wa-bot-riset/src/server.js#L40), dan [notifier](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/notifier/whatsappNotifier.js#L107).

### Koreksi atas README

| Yang tertulis | Hasil audit |
| --- | --- |
| Frontend memakai Node 18.18+, backend dan bot Node 20+ | Gunakan rentang dari lockfile lengkap dan lini Node LTS yang masih didukung. Dockerfile root masih memakai Node 18 dan mencoba menjalankan file `index.js` yang tidak ada di root. |
| Contoh env backend belum tersedia | `backend/.env.example` terlacak, tetapi belum memuat `JWT_SECRET`. Panduan backend membuat role `monitoring`, sedangkan DSN contoh memakai role yang berbeda. Samakan `DATABASE_URL` dengan role, kata sandi, dan nama database uji yang benar. |
| PostgreSQL belum terpasang dan contoh mengarah ke versi 16 | Di mesin ini PostgreSQL 18.6 terpasang dan port 5432 sedang mendengarkan. Gunakan direktori executable versi aktual atau tambahkan ke PATH bila perlu. Status database aplikasi pada instance tersebut belum diperiksa. |
| Redis Laragon diperlukan untuk menjalankan monitoring | Uji aktif berhasil tanpa Redis. Redis Laragon yang tersedia adalah 5.0.14.1, di bawah Redis 6.2 yang didukung BullMQ. Pemasangan Redis tidak memperbaiki wiring Prisma dan Redis yang menyebabkan HTTP 500 pada `ready`. |
| Chrome yang terpasang dapat menggantikan browser unduhan | Hanya worker periodik membaca `CHROME_EXECUTABLE_PATH`. Backend standar tetap memanggil `chromium.launch()` saat startup. |
| Jalankan `migrate dev` lalu seed untuk setup | Untuk menerapkan migrasi yang sudah ada ke database baru, gunakan `prisma migrate deploy` dan generate client secara terpisah. `migrate dev` memerlukan shadow database dan izin tambahan pada konfigurasi default. Seed menghapus data inti serta dapat memuat target monitoring aktif. Satu akun ber-role, satu OPD, dan satu URL uji sudah cukup untuk verifikasi awal. |

Rujukan [Panduan root](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/README.md#L31), [panduan backend](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/README.md#L5), [startup Chromium](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/server.js#L59), [kompatibilitas BullMQ](https://docs.bullmq.io/quick-start), [shadow database Prisma](https://www.prisma.io/docs/orm/v6/prisma-migrate/understanding-prisma-migrate/shadow-database#shadow-database-user-permissions), dan [penerapan migrasi Prisma](https://www.prisma.io/docs/orm/v6/prisma-migrate/workflows/development-and-production#production-and-testing-environments).

### Pemeriksaan di mesin ini

- Windows 11 64-bit, Node 26.13.0, npm 11.20.0, PostgreSQL 18.6, dan Chrome sudah tersedia. Checkout utama belum memiliki tiga direktori `node_modules` atau file konfigurasi `.env` lokal. Chromium yang dipakai audit dipasang pada cache khusus sementara.
- Smoke test baru memakai Node 22.23.5, PostgreSQL 18 sementara, dan Chromium bawaan. `REDIS_URL` tidak diset dan tidak ada listener Redis pada port 6379 maupun port sementara yang sebelumnya dipakai. Login dan katalog HTTP 200, target sintetis berubah menjadi `ONLINE`, dua cek HTTP sukses tersimpan, dan satu screenshot WebP tersimpan di disk beserta baris database. `/api/health/live` HTTP 200 dan `/api/health/ready` HTTP 500.
- Target uji memakai HTTP, sehingga keberhasilan validasi sertifikat HTTPS belum dibuktikan. Pairing dan pengiriman WhatsApp belum diuji. Seluruh proses tambahan dihentikan sesudah pemeriksaan.

### Urutan setup yang bisa diikuti

1. Buat database PostgreSQL lokal khusus pengujian dan isi `backend/.env` dengan `DATABASE_URL`, `JWT_SECRET`, serta `WA_ALERTS_ENABLED=false`.
2. Dari `backend/`, jalankan perintah berikut di PowerShell.

   ```powershell
   npm.cmd ci
   npm.cmd run prisma:generate
   npm.cmd exec -- prisma migrate deploy
   npm.cmd exec -- playwright install chromium
   npm.cmd run dev
   ```

3. Dari root, di terminal terpisah, jalankan `npm.cmd ci` lalu `npm.cmd run dev`. Buka `http://localhost:3000`. Untuk database kosong, form **Daftarkan Akun** menggunakan jalur pembuatan akun uji dan membuat role `operator` bila belum ada. Audit smoke test memakai akun sintetis yang dibuat langsung di database sementara. [Form pendaftaran](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/app/page.tsx#L353) dan [pembuatan pengguna](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/blob/d033ecc/backend/src/routes/user.routes.js#L35).
4. Verifikasi `/api/health/live`, login, dan tampilan katalog. Untuk memeriksa worker, lihat apakah cek uptime dan screenshot tercatat untuk satu target yang Anda kendalikan. HTTP 500 di `ready` adalah temuan yang sudah dikonfirmasi pada commit ini.

## 8. Audit kode dan runtime bot WhatsApp

Pemeriksaan pada 2 Desember 2026 mencakup kode sumber, lockfile, entry point, Dockerfile, riwayat Git, pengujian otomatis, dan runtime yang dapat diakses. `master` pada commit `d033ecc` memakai **Baileys** di `wa-bot-riset/`. Implementasi dengan **whatsapp-web.js** juga terverifikasi di repositori bot lama. Versi yang sedang dijalankan oleh tim belum teridentifikasi.

### Jejak implementasi

| Sumber | Implementasi dan bukti |
| --- | --- |
| `velchan15/WebBotRiset` pada `0257180` | Manifest mendeklarasikan `whatsapp-web.js` (`^1.34.7`). `index.js` membuat `Client` dengan `LocalAuth` dan Puppeteer. Commit proyek monitoring `1a6e798` sebelumnya merujuk ke commit ini melalui gitlink `wa-bot-riset`. [Manifest bot lama](https://github.com/velchan15/WebBotRiset/blob/0257180943dd8d7109e1346d32ee4ba9e06ad7e7/package.json#L18) · [Kode startup](https://github.com/velchan15/WebBotRiset/blob/0257180943dd8d7109e1346d32ee4ba9e06ad7e7/index.js#L15-L20) |
| `master` pada `d033ecc` | Commit `96b8b12` mengganti gitlink dengan direktori berisi bot Baileys. `npm start` dan Docker menjalankan `index.js`, yang mengimpor `@whiskeysockets/baileys` versi `7.0.0-rc14`. `src/whatsapp.js` membuka koneksi lewat `makeWASocket`, memuat sesi dengan `useMultiFileAuthState`, dan mengirim lewat `sock.sendMessage`. [Commit migrasi](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/commit/96b8b12356a5e067da830bf3e87c4a66a3625cab) · [Entry point](../wa-bot-riset/index.js#L5) · [Koneksi WhatsApp](../wa-bot-riset/src/whatsapp.js#L127) |
| `wa-bot-lama` pada `master` | Commit `0b5eec9` menambahkan referensi ke commit bot lama yang sama. Git mencatatnya sebagai gitlink tanpa pemetaan `.gitmodules` pada `master`. Isinya diperiksa dari repositori `WebBotRiset`. [Commit penambahan referensi](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/commit/0b5eec991f9c1b51416013c150d4c948307c7eeb) |
| `frontend` pada `7e290cd` | Pohon Git branch ini tidak berisi `wa-bot-riset` ataupun `wa-bot-lama`. [Snapshot branch](https://github.com/velchan15/Monitoring_System_APTIKA_Tools/tree/7e290cd915b12466da99c30e4d9e5f2f6c7b85e6) |

Branch `main` pada repositori terpisah `velchan15/WebBotRiset` juga masih mendeklarasikan `whatsapp-web.js` pada saat audit. Startup di branch itu mengarah ke lokasi instalasi Chrome di Windows. Jika layanan tim memakai repositori tersebut, itulah implementasi yang perlu diperiksa untuk deployment. Path Chrome perlu disesuaikan bila dipindah ke Linux. [Manifest WebBotRiset](https://github.com/velchan15/WebBotRiset/blob/main/package.json#L18) · [Startup WebBotRiset](https://github.com/velchan15/WebBotRiset/blob/main/index.js#L15-L20)

### Alur integrasi

- **Alert keluar.** Worker uptime dan SSL memanggil notifier. Notifier mengirim `POST /api/send-wa` ke host dari `WA_BOT_URL`. Handler bot memanggil pengiriman lewat socket Baileys. Bot lama juga menyediakan `/api/send-wa`, sehingga nama endpoint atau respons HTTP saja tidak mengidentifikasi library yang sedang dipakai. HTTP 202 berarti pesan masuk antrean, sementara konfirmasi penerimaan perangkat memerlukan ACK. [Uptime](../backend/workers/uptimeWorker.js#L180) · [SSL](../backend/workers/sslWorker.js#L143) · [Notifier](../backend/src/notifier/whatsappNotifier.js#L122) · [Gateway](../wa-bot-riset/src/server.js#L92)
- **Perintah masuk.** Baileys menerima pesan melalui `messages.upsert`. Untuk permintaan seperti `!status`, bot memakai `BACKEND_URL` untuk membaca `GET /api/applications/status-bot`. [Penerimaan pesan](../wa-bot-riset/src/whatsapp.js#L154) · [Klien backend](../wa-bot-riset/src/backendClient.js#L7)
- **Runtime dan sesi.** Dockerfile bot menjalankan proses Node tersendiri dan menyimpan sesi di `/data/auth_info`. Baileys membuka socket dari proses Node. Versi lama menjalankan Chromium dengan Puppeteer dan menyimpan sesi lewat `LocalAuth`. Keduanya memerlukan proses aktif dan penyimpanan sesi yang bertahan saat restart. Jalur alert bot saat ini memakai antrean dalam memori. [Dockerfile bot](../wa-bot-riset/Dockerfile#L3) · [Antrean bot](../wa-bot-riset/src/bot.js#L9) · [Startup bot lama](https://github.com/velchan15/WebBotRiset/blob/0257180943dd8d7109e1346d32ee4ba9e06ad7e7/index.js#L15-L20)

### Bukti runtime dan hasil pengujian

- Port lokal frontend `3000` dan backend `3001` aktif saat pemeriksaan. Layanan WhatsApp pada port bawaan `3005` tidak merespons. Konfigurasi backend lokal menonaktifkan alert dan tidak memiliki penerima. Railway yang terhubung tidak menampilkan layanan bot yang dapat diperiksa. Runtime di luar workspace dan akun terhubung belum terverifikasi.
- Pengujian dari arsip bersih `d033ecc` dengan Node `26.13.0` dan dependensi dari lockfile menghasilkan **48 lulus, 12 gagal dari 60 tes bot**. Kegagalan mencakup aturan admin dan perbedaan kontrak respons. Contohnya tes ACK masih membaca `messageIds[0]`, sementara API mengembalikan `results[].messageId`. Tes notifier dan alert uptime backend lulus **12/12** menggunakan mock. Pairing nyata dan penerimaan pesan di WhatsApp belum diuji. [Tes ACK](../wa-bot-riset/test/e2e.test.js#L120) · [Respons gateway](../wa-bot-riset/src/server.js#L167)
- Bukti paling langsung untuk mencocokkan bot yang digunakan tim adalah repositori sumber, commit yang dideploy, direktori layanan, dan log startup dari instance tersebut. Pada bot Baileys ini, `/health` tetap merespons HTTP 200 saat sesi belum terhubung. Field `state` bernilai `open` menunjukkan koneksi sesi terbuka. [Health bot](../wa-bot-riset/src/server.js#L40)

### Temuan sebelum deployment

1. **Akses perintah dan gateway.** `ADMIN_NUMBERS` kosong mengizinkan seluruh pengirim, sementara pesan startup menyatakan chatbot tidak akan membalas. Pemeriksaan API key gateway hanya aktif jika `API_KEY` diisi. [Otorisasi perintah](../wa-bot-riset/src/commands.js#L20) · [Log startup](../wa-bot-riset/index.js#L45) · [API key](../wa-bot-riset/src/server.js#L26)
2. **Tombol tes dashboard.** Browser memanggil `http://localhost:3005/api/send-wa` langsung tanpa API key. Pada dashboard yang di-host, alamat tersebut menunjuk ke perangkat pengguna. Backend memiliki router untuk tes integrasi, tetapi aplikasi Express belum memasangnya. [Dashboard](../components/integrations/IntegrationsView.tsx#L50) · [Router integrasi](../backend/src/routes/integrations.routes.js#L58) · [Pendaftaran router](../backend/src/app.js#L50)
3. **Kesiapan alert.** Rute yang aktif untuk status sesi adalah `/api/status`. Rujukan ke `/api/wa/status` dan `/qr` masih tertinggal di dokumentasi dan tes. Backend pada Vercel melewati startup worker uptime dan SSL, sehingga alert otomatis memerlukan proses worker yang berjalan terus. `WA_BOT_URL` harus mengarah ke bot yang benar, dengan target alert dan key yang sesuai. [Rute bot](../wa-bot-riset/src/server.js#L40) · [Startup worker](../backend/src/app.js#L30) · [Konfigurasi notifier](../backend/src/notifier/whatsappNotifier.js#L106)
