# WA Bot APTIKA (Baileys)

Chatbot + gateway notifikasi WhatsApp untuk Monitoring APTIKA. Pengganti bot lama berbasis
`whatsapp-web.js`: Baileys bicara langsung lewat WebSocket, **tanpa Chromium/Puppeteer**, jadi
RAM jauh lebih kecil (hanya Playwright di backend yang tersisa sebagai headless browser).

## Menjalankan

Butuh Node.js 20+.

```bash
cd wa-bot-riset
npm install
cp .env.example .env      # Windows PowerShell: Copy-Item .env.example .env
# edit .env -> isi ADMIN_NUMBERS dengan nomor WA kamu
npm start
```

### Menautkan nomor WhatsApp (sekali saja)

Pakai **nomor khusus bot** (bukan nomor pribadi) — Baileys library tidak resmi, jadi ada risiko nomor dibatasi WhatsApp.

1. Jalankan `npm start`. QR muncul di terminal (atau buka `http://localhost:3005/qr`).
2. Di HP: WhatsApp → **Perangkat tertaut** → **Tautkan perangkat** → scan QR.
   (Atau isi `WA_PAIRING_NUMBER` di `.env` untuk dapat kode angka.)
3. Log menampilkan `WhatsApp terhubung sebagai ...`. Sesi tersimpan di `auth_info/` — jangan di-commit.

Sesi lama `whatsapp-web.js` (`.wwebjs_auth`) **tidak bisa dipakai**; hapus saja dan tautkan ulang.

## Perintah chatbot

Hanya dibalas untuk nomor di `ADMIN_NUMBERS` (chat pribadi maupun grup). Prefix `!` atau `/`.

| Perintah | Fungsi |
|---|---|
| `!status` | Ringkasan online / warning / offline |
| `!down` | Daftar aplikasi OFFLINE |
| `!warning` | Daftar aplikasi lambat |
| `!cek <nama/url>` | Status aplikasi tertentu |
| `!id`, `!grup` | Cek JID chat/grup dan daftar grup yang diikuti bot |
| `!info` | Koneksi bot, RAM, CPU, antrean |
| `!help`, `!ping` | Bantuan / tes hidup |

Data diambil dari endpoint backend `GET /api/applications/status-bot` dengan header `x-bot-api-key` (`BACKEND_API_KEY` atau fallback `API_KEY`). Jika `ADMIN_NUMBERS` kosong, bot menolak seluruh perintah chatbot masuk (*fail-closed*).

## API HTTP (kontrak lama dipertahankan)

`POST /api/send-wa`
```json
{ "nomor": "081234567890", "pesan": "teks", "t0": 1793869021000, "async": false }
```
- `nomor`: nomor (08…/62…) atau JID grup (`…@g.us`). `pesan` panjang otomatis dipecah.
- `t0` (opsional): waktu gangguan terdeteksi (epoch ms) → dipakai untuk menghitung delay alerting.
- `async: true` → langsung balas `202`, pesan diproses antrean.
- Respons: `200 sent`, `202 queued`, `400` input salah / melebihi `MAX_PARTS`, `429` antrean penuh, `503` WA belum terhubung / `API_KEY` belum diisi pada host non-loopback, `502` gagal kirim.

Lainnya: `GET /health`, `GET /api/wa/status`, `GET /api/groups`, `GET /api/metrics`, `GET /qr`.
Jika `API_KEY` diisi (wajib bila `HOST` bukan loopback), semua endpoint kecuali `/health` memverifikasi `x-api-key` / `Authorization: Bearer` / `?key=` memakai `crypto.timingSafeEqual`.

## Data untuk paper: `GET /api/metrics`

- `process`: `rssMB`, `heapUsedMB`, `cpuPercent` (titik ukur A)
- `latencyMs.queueWaitMs`, `sendMs`: waktu antre dan waktu kirim ke server WhatsApp
- `latencyMs.alertSentMs`: t0 → pesan diterima server WhatsApp
- `latencyMs.alertDeliveredMs`: t0 → *delivery receipt* dari gawai (pendekatan **t1 − t0**), dengan `mean/p50/p95/p99`

Catatan metodologi: delivery receipt dicatat saat WhatsApp melaporkan pesan sampai ke perangkat penerima; itu
pendekatan yang baik untuk t1, tapi bukan jam di layar gawai. Jeda antar pesan (`SEND_MIN_DELAY_MS`) ikut
menambah delay pada skenario burst — laporkan nilainya di metodologi.

## Hubungan dengan backend

Backend (`backend/src/notifier/whatsappNotifier.js`, dipanggil dari `uptimeWorker.js`) mengirim alert saat insiden baru
terbentuk. Tambahkan ke `backend/.env`:

```
WA_ALERT_TARGETS=6281234567890          # nomor / JID grup, pisahkan koma
WA_BOT_URL=http://127.0.0.1:3005
# WA_BOT_API_KEY=...                    # kalau bot memakai API_KEY
# WA_ALERT_MODE=summary                 # summary (1 pesan rekap) | each (1 pesan per aplikasi, untuk uji burst)
```

## Tes

```bash
npm test      # 60 tes: antrean, koneksi/reconnect, perintah, API, end-to-end (tanpa jaringan)
```

## Troubleshooting

| Log | Arti & solusi |
|---|---|
| `kode 440 / connectionReplaced` | Sesi yang sama dipakai proses lain (bot dobel / bot lama masih jalan). Matikan yang lain. |
| `kode 401 / loggedOut` | Perangkat dihapus dari HP. Bot menghapus sesi & minta QR baru otomatis. |
| `kode 403` | Nomor ditolak/dibatasi WhatsApp. Tidak di-reconnect otomatis. |
| `kode 405` / `outdated` | Versi WhatsApp Web usang; bot otomatis mengambil versi terbaru saat start. Update Baileys bila berlanjut. |
| `Port 3005 sudah dipakai` | Bot `whatsapp-web.js` lama masih berjalan. Matikan dulu. |
