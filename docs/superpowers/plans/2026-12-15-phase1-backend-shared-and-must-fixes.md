# Phase 1: Backend Shared Foundation & Critical Must-Fix Bugs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membangun fondasi `backend/src/config/` dan `backend/src/shared/`, menghapus dependency tak terpakai `express-validator`, menuntaskan bug kritis pada `sslWorker`, menyatukan seluruh penggunaan Playwright Chromium ke satu pool berantrean dengan SSRF redirect guard, serta memisahkan `audit` dan `settings` menjadi module service mandiri.

**Architecture:** Memindahkan infrastruktur lintas-domain (`db`, `middlewares`, `security`, `storage`, `checker`, `notifier`, `health`) ke `backend/src/shared/` tanpa mengubah kontrak API publik apa pun. Seluruh worker (`sslWorker`, `monitoringWorker`, `uptimeWorker`, `retentionWorker`) dan route yang masih bertahan sementara diperbarui import-nya agar `npm test` selalu hijau pada setiap commit.

**Tech Stack:** Node.js `>= 20`, Express `5.1`, Prisma `6.16`, Playwright `1.63`, Sharp `0.35`, Node built-in test runner (`node:test`).

**Spec:** [2026-12-15-architecture-clean-code-refactoring-design.md](../specs/2026-12-15-architecture-clean-code-refactoring-design.md)

## Global Constraints

- Runtime Node.js `>= 20`, Express `5.1`, Prisma `6.16`; **0 dependency baru** boleh ditambahkan; hapus `express-validator` dari `backend/package.json`.
- Target infrastruktur Free Tier: single-instance backend `<= 512 MB RAM`, tanpa Redis, maksimal **1 proses Chromium aktif** dalam proses backend.
- `backend/prisma/schema.prisma` **tidak boleh dimodifikasi**.
- Seluruh pemformatan stempel waktu `"WIB"` dan bucket harian/bulanan wajib memakai timezone `Asia/Jakarta` (UTC+7), bukan timezone lokal server.
- `backend/src/shared/` **dilarang** mengimpor dari `backend/src/modules/` atau `backend/workers/`.
- `wa-bot-riset/` tidak dimodifikasi.

## Review Focus

- **IPv4 & IPv6 literal di `sslWorker`:** Target seperti `https://103.122.5.250` atau `https://[2001:4860:4860::8888]` tidak boleh mengirim `servername` (SNI) dan tidak boleh melempar synchronous exception yang mematikan chunk `Promise.all` (diuji di Task 2).
- **SSRF via HTTP 302 redirect di Playwright:** Target publik yang melakukan redirect ke `http://127.0.0.1` atau `http://169.254.169.254` wajib diblokir di `page.route("**/*")` sebelum response termuat (diuji di Task 3).
- **Outage storm (30+ aplikasi turun bersamaan):** `enqueueOutageCapture` wajib membatasi concurrency global maksimal 2 dan menduplikasi-filter `applicationId` yang sudah berada di antrean agar RAM tidak meledak (diuji di Task 3).
- **Pergantian hari & bulan pada batas UTC vs WIB (00:30 WIB = 17:30 UTC hari sebelumnya):** Helper waktu `shared/utils/time.js` wajib menghasilkan tanggal/bulan WIB yang benar meski `TZ=UTC` (diuji di Task 1).
- **Fallback `settings.service.js` saat tabel `system_settings` kosong atau DB gagal baca:** Wajib kembali ke nilai default konstanta (`14`, `72`, `300`, `99.5`) tanpa crash (diuji di Task 4).

---

### Task 1: Bangun `config/`, `shared/utils/`, Pindahkan Infrastruktur ke `shared/`, & Hapus `express-validator`

**Files:**
- Create: `backend/src/config/constants.js`
- Create: `backend/src/config/env.js`
- Create: `backend/src/shared/utils/id.js`
- Create: `backend/src/shared/utils/time.js`
- Create: `backend/src/shared/utils/chunk.js`
- Create: `backend/src/shared/utils/sanitize.js`
- Create: `backend/src/shared/middlewares/rateLimiter.js`
- Move:
  - `backend/src/db/prisma.js` -> `backend/src/shared/db/prisma.js`
  - `backend/src/health/readiness.js` -> `backend/src/shared/health/readiness.js`
  - `backend/src/middlewares/auth.js` -> `backend/src/shared/middlewares/auth.js`
  - `backend/src/middlewares/rbac.js` -> `backend/src/shared/middlewares/rbac.js`
  - `backend/src/security/urlGuard.js` -> `backend/src/shared/security/urlGuard.js`
  - `backend/src/storage/screenshotStorage.js` -> `backend/src/shared/storage/screenshotStorage.js`
  - `backend/src/checker/httpValidator.js` -> `backend/src/shared/checker/httpValidator.js`
  - `backend/src/notifier/whatsappNotifier.js` -> `backend/src/shared/notifier/whatsappNotifier.js`
- Modify: `backend/package.json` (hapus `express-validator`), seluruh import di `backend/src/app.js`, `backend/src/server.js`, `backend/src/routes/*.js`, `backend/src/controllers/*.js`, `backend/workers/*.js`, dan seluruh file di `backend/test/*.test.js`
- Test: `backend/test/sharedUtils.test.js`

**Interfaces:**
- Consumes: Node built-in `node:crypto`, `express-rate-limit`
- Produces:
  - `backend/src/config/constants.js`: `ALLOWED_SCREENSHOT_RETENTION_DAYS = [14, 30]`, `DEFAULT_SCREENSHOT_RETENTION_DAYS = 14`, `DEFAULT_LOG_RETENTION_HOURS = 72`, `DEFAULT_INTERVAL_SECONDS = 300`, `DEFAULT_SLA_TARGET = 99.5`, `AT_RISK_MARGIN = 0.5`, `SLA_FORMULA = "(Cek Berhasil / Total Cek) × 100%"`
  - `backend/src/config/env.js`: `buildCorsOptions(env = process.env)`
  - `backend/src/shared/utils/id.js`: `parseIntId(raw) -> number | null`
  - `backend/src/shared/utils/time.js`:
    - `formatWibDateTime(dateInput) -> string` (format `id-ID` + `timeZone: "Asia/Jakarta"` + `" WIB"`)
    - `formatWibTime(dateInput) -> string` (`HH.mm WIB` dalam `Asia/Jakarta`)
    - `getWibDateKey(dateInput) -> string | null` (`"YYYY-MM-DD"` dalam WIB)
    - `getWibMonthKey(dateInput) -> { key: string, label: string } | null` (`{ key: "YYYY-MM", label: "Mei 2026" }` dalam WIB)
    - `getWibStartDate(daysBack, nowMs = Date.now()) -> Date` (UTC midnight dari tanggal WIB `daysBack - 1` hari lalu)
    - `computeWibDateBucket(now = new Date()) -> Date`
    - `formatDurationMinutes(startedAt, endedAt) -> string`
  - `backend/src/shared/utils/chunk.js`: `runInChunks(items, size, worker) -> Promise<void>`
  - `backend/src/shared/utils/sanitize.js`: `sanitizeSegment(value, fallback, maxLen = 60) -> string`
  - `backend/src/shared/middlewares/rateLimiter.js`: `createLoginLimiter()`, `createScreenshotLimiter()`

- [ ] **Step 1: Inventarisasi seluruh file test di `backend/test/` sebelum memindahkan folder**

Run: `Get-ChildItem backend/test -Name` (PowerShell) atau `ls backend/test`
Expected: Daftar lengkap semua file `*.test.js` agar tidak ada import test yang terlewat saat memindahkan folder ke `backend/src/shared/`.

- [ ] **Step 2: Write the failing test `backend/test/sharedUtils.test.js`**

```js
const assert = require("node:assert/strict");
const test = require("node:test");

const { parseIntId } = require("../src/shared/utils/id");
const {
  formatWibDateTime,
  getWibDateKey,
  getWibMonthKey,
  formatDurationMinutes,
} = require("../src/shared/utils/time");
const { sanitizeSegment } = require("../src/shared/utils/sanitize");
const { runInChunks } = require("../src/shared/utils/chunk");

test("parseIntId accepts strictly positive integer strings and rejects floats/junk", () => {
  assert.equal(parseIntId("42"), 42);
  assert.equal(parseIntId(7), 7);
  assert.equal(parseIntId("0"), null);
  assert.equal(parseIntId("-5"), null);
  assert.equal(parseIntId("12abc"), null);
  assert.equal(parseIntId("3.14"), null);
});

test("WIB time helpers stay on Asia/Jakarta across UTC midnight and month boundary", () => {
  // 2026-04-30T18:30:00Z === 2026-05-01 01:30 WIB
  const boundary = new Date("2026-04-30T18:30:00Z");
  assert.equal(getWibDateKey(boundary), "2026-05-01");
  assert.deepEqual(getWibMonthKey(boundary), { key: "2026-05", label: "Mei 2026" });
  const formatted = formatWibDateTime(boundary);
  assert.match(formatted, /01.*Mei.*2026.*01[.:]30.*WIB/i);
});

test("formatDurationMinutes formats minutes and hours cleanly", () => {
  const start = new Date("2026-05-01T00:00:00Z");
  assert.equal(formatDurationMinutes(start, new Date("2026-05-01T00:00:10Z")), "1 mnt");
  assert.equal(formatDurationMinutes(start, new Date("2026-05-01T01:25:00Z")), "1 jam 25 mnt");
  assert.equal(formatDurationMinutes(start, new Date("2026-05-01T02:00:00Z")), "2 jam");
});

test("sanitizeSegment strips unsafe chars and runInChunks respects batch size", async () => {
  assert.equal(sanitizeSegment("../Diskominfo Jabar!", "misc"), "diskominfo-jabar");
  assert.equal(sanitizeSegment("", "misc"), "misc");
  const order = [];
  await runInChunks([1, 2, 3, 4, 5], 2, async (n) => {
    order.push(n);
  });
  assert.deepEqual(order, [1, 2, 3, 4, 5]);
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `node --test backend/test/sharedUtils.test.js`
Expected: FAIL dengan `Cannot find module '../src/shared/utils/id'`.

- [ ] **Step 4: Implement `config/`, `shared/utils/`, `shared/middlewares/rateLimiter.js`, pindahkan folder shared lama, dan hapus `express-validator`**

- Buat `backend/src/config/constants.js`, `backend/src/config/env.js`, `backend/src/shared/utils/{id,time,chunk,sanitize}.js`, dan `backend/src/shared/middlewares/rateLimiter.js` sesuai blok **Interfaces**.
- Pindahkan file dari `src/{db,health,middlewares,security,storage,checker,notifier}` ke `src/shared/...` dan hapus direktori kosong lama. Perbaiki import internal relatif (mis. `httpValidator.js` -> `../security/urlGuard` tetap sama di dalam `shared/`).
- Perbarui seluruh `require(...)` di `backend/src/app.js`, `backend/src/server.js`, `backend/src/routes/*.js`, `backend/src/controllers/*.js`, `backend/workers/*.js`, dan seluruh `backend/test/*.test.js` agar mengarah ke `src/shared/*` dan `src/config/*`.
- Hapus `"express-validator"` dari `backend/package.json` (`npm --prefix backend uninstall express-validator`).

- [ ] **Step 5: Run entire backend test suite to verify everything passes**

Run: `npm --prefix backend test`
Expected: PASS — seluruh test lama + `sharedUtils.test.js` hijau (0 failure).

- [ ] **Step 6: Commit**

```bash
git add backend/package.json backend/package-lock.json backend/src backend/workers backend/test
git commit -m "refactor(backend): establish src/config and src/shared foundation and remove express-validator"
```

---

### Task 2: Fix Synchronous IP-Literal SNI Crash di `sslWorker.js`

**Files:**
- Modify: `backend/workers/sslWorker.js`
- Test: `backend/test/sslWorker.test.js`

**Interfaces:**
- Consumes: `node:net`, `node:tls`, `backend/src/shared/utils/chunk.js` (`runInChunks`), `backend/src/shared/security/urlGuard.js`
- Produces:
  - `backend/workers/sslWorker.js`: export tambahan `buildTlsConnectOptions(hostname, port) -> object`, `checkCertificate(hostname, port, deps?) -> Promise<{ validTo, issuer, protocol } | { error }>`

- [ ] **Step 1: Write the failing test `backend/test/sslWorker.test.js`**

```js
const assert = require("node:assert/strict");
const test = require("node:test");

const {
  buildTlsConnectOptions,
  checkCertificate,
  checkOne,
} = require("../workers/sslWorker");

test("buildTlsConnectOptions omits SNI servername for IPv4 and IPv6 literals", () => {
  const ipv4Opts = buildTlsConnectOptions("103.122.5.250", 443);
  assert.equal(ipv4Opts.host, "103.122.5.250");
  assert.equal("servername" in ipv4Opts, false);

  const ipv6Opts = buildTlsConnectOptions("2001:4860:4860::8888", 443);
  assert.equal("servername" in ipv6Opts, false);

  const domainOpts = buildTlsConnectOptions("jabarprov.go.id", 443);
  assert.equal(domainOpts.servername, "jabarprov.go.id");
});

test("checkCertificate catches synchronous tls.connect errors without rejecting", async () => {
  const result = await checkCertificate("103.122.5.250", 443, {
    tlsConnect: () => {
      throw new TypeError("ERR_INVALID_ARG_VALUE: simulated sync throw");
    },
  });
  assert.match(result.error, /ERR_INVALID_ARG_VALUE/);
});

test("checkOne updates DB for valid domain and skips cleanly on IP error without throwing", async () => {
  const updated = [];
  const fakePrisma = {
    application: {
      update: async (args) => {
        updated.push(args);
      },
    },
  };
  await checkOne(
    { id: 1, name: "IP App", url: "https://103.122.5.250" },
    [],
    {
      prisma: fakePrisma,
      checkCertificate: async () => ({ error: "ECONNREFUSED" }),
    }
  );
  assert.equal(updated.length, 0);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test backend/test/sslWorker.test.js`
Expected: FAIL (`buildTlsConnectOptions is not a function`).

- [ ] **Step 3: Implement `buildTlsConnectOptions` and synchronous `try/catch` in `backend/workers/sslWorker.js`**

- Tambahkan `const net = require("node:net");` dan ganti `runInChunks` lokal dengan `require("../src/shared/utils/chunk")`.
- Buat `buildTlsConnectOptions(hostname, port)`: strip kurung `[...]` untuk IPv6, hanya set `servername: cleanHost` bila `net.isIP(cleanHost) === 0`.
- Di `checkCertificate(hostname, port, deps = {})`: bungkus `const socket = (deps.tlsConnect || tls.connect)(buildTlsConnectOptions(hostname, port), ...)` di dalam `try { ... } catch (err) { finish({ error: err.message }); }`.
- Ekspor `buildTlsConnectOptions` dan `checkCertificate` pada `module.exports`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test backend/test/sslWorker.test.js`
Expected: PASS (3/3 test hijau).

- [ ] **Step 5: Commit**

```bash
git add backend/workers/sslWorker.js backend/test/sslWorker.test.js
git commit -m "fix(ssl-worker): omit SNI servername for IP literals and catch sync TLS errors"
```

---

### Task 3: Satukan Chromium ke `shared/browser/chromiumPool.js` (Queue Concurrency ≤ 2 + Dedup Outage + SSRF Redirect Guard)

**Files:**
- Create: `backend/src/shared/browser/chromiumPool.js`
- Modify: `backend/workers/monitoringWorker.js` (hapus browser singleton lokal, gunakan `chromiumPool`)
- Modify: `backend/workers/uptimeWorker.js` (ganti fan-out `onOutageCapture(app)` langsung dengan `chromiumPool.enqueueOutageCapture` atau bounded queue callback; pakai `shared/utils/time.js` `computeWibDateBucket` & `formatDurationMinutes`)
- Modify: `backend/src/app.js` (hapus `globalBrowser`/`browserLaunchPromise`/`sanitizeSegment` lokal & delegasikan `GET /api/screenshot` ke `chromiumPool.captureUrl`)
- Modify: `backend/src/server.js` (panggil `chromiumPool.closeBrowserNow()` pada `shutdown`)
- Test: `backend/test/chromiumPool.test.js`

**Interfaces:**
- Consumes: `playwright` (lazy `require`), `sharp`, `backend/src/shared/security/urlGuard.js` (`assertSafeTargetUrl`)
- Produces (`backend/src/shared/browser/chromiumPool.js`):
  - `MAX_CONCURRENCY = 2`
  - `isRequestUrlAllowed(rawUrl, options?) -> Promise<boolean>` (hanya `http:`/`https:` publik yang lulus `assertSafeTargetUrl(..., { resolveDns: true })`, izinkan `data:`/`blob:`/`about:blank` agar halaman tidak rusak, blokir selainnya)
  - `captureUrl(targetUrl, options?) -> Promise<Buffer>` (mengembalikan WebP buffer; menjalankan job dalam antrean concurrency maks. 2; opsi `{ failFastIfBusy?: boolean, navTimeoutMs?: number, waitMs?: number, launch?: Function, assertSafe?: Function }`; memasang `page.route("**/*", ...)` SSRF guard pada setiap halaman)
  - `enqueueOutageCapture(appId, taskFn) -> boolean` (returns `false` jika `appId` sudah dalam antrean/berjalan, `true` jika diterima ke antrean bounded concurrency maks. 2)
  - `closeBrowserNow() -> Promise<void>`
  - `getStats() -> { active: number, queued: number, hasBrowser: boolean }`
  - `_resetForTest() -> void`

- [ ] **Step 1: Write the failing test `backend/test/chromiumPool.test.js`**

```js
const assert = require("node:assert/strict");
const test = require("node:test");

const pool = require("../src/shared/browser/chromiumPool");

test("isRequestUrlAllowed blocks redirected loopback/metadata URLs and allows public https", async () => {
  assert.equal(await pool.isRequestUrlAllowed("http://127.0.0.1:3001/secret"), false);
  assert.equal(await pool.isRequestUrlAllowed("http://169.254.169.254/latest/meta-data/"), false);
  assert.equal(await pool.isRequestUrlAllowed("file:///etc/passwd"), false);
  assert.equal(await pool.isRequestUrlAllowed("data:image/png;base64,AAAA"), true);
  assert.equal(
    await pool.isRequestUrlAllowed("https://jabarprov.go.id/", {
      dnsLookup: async () => [{ address: "103.122.5.10" }],
    }),
    true
  );
});

test("enqueueOutageCapture deduplicates same appId and caps concurrency at MAX_CONCURRENCY (2)", async () => {
  pool._resetForTest();
  let running = 0;
  let peak = 0;
  const executed = [];

  const makeJob = (id) => async () => {
    running += 1;
    peak = Math.max(peak, running);
    await new Promise((r) => setTimeout(r, 25));
    executed.push(id);
    running -= 1;
  };

  assert.equal(pool.enqueueOutageCapture(101, makeJob(101)), true);
  assert.equal(pool.enqueueOutageCapture(101, makeJob(101)), false); // deduplicated
  assert.equal(pool.enqueueOutageCapture(102, makeJob(102)), true);
  assert.equal(pool.enqueueOutageCapture(103, makeJob(103)), true);
  assert.equal(pool.enqueueOutageCapture(104, makeJob(104)), true);

  await new Promise((r) => setTimeout(r, 140));
  assert.equal(peak <= 2, true, `Peak concurrency ${peak} must be <= 2`);
  assert.deepEqual(executed.sort((a, b) => a - b), [101, 102, 103, 104]);
});

test("captureUrl enforces page.route SSRF guard before navigation and returns WebP buffer", async () => {
  pool._resetForTest();
  const routeDecisions = [];
  const fakePng = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64"
  );

  let registeredRouteHandler = null;
  const fakePage = {
    route: async (_pattern, handler) => {
      registeredRouteHandler = handler;
    },
    goto: async () => {
      // Simulate a redirect/subresource trying to reach cloud metadata
      await registeredRouteHandler({
        request: () => ({ url: () => "http://169.254.169.254/latest/meta-data/" }),
        abort: async (reason) => routeDecisions.push(["abort", reason]),
        continue: async () => routeDecisions.push(["continue"]),
      });
    },
    waitForTimeout: async () => {},
    screenshot: async () => fakePng,
  };
  const fakeBrowser = {
    isConnected: () => true,
    newContext: async () => ({ newPage: async () => fakePage, close: async () => {} }),
    close: async () => {},
  };

  const webp = await pool.captureUrl("https://jabarprov.go.id/", {
    launch: async () => fakeBrowser,
    assertSafe: async () => true,
    waitMs: 0,
  });

  assert.equal(Buffer.isBuffer(webp), true);
  assert.equal(webp.subarray(0, 4).toString("ascii"), "RIFF");
  assert.deepEqual(routeDecisions, [["abort", "blockedbyclient"]]);
  await pool.closeBrowserNow();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test backend/test/chromiumPool.test.js`
Expected: FAIL (`Cannot find module '../src/shared/browser/chromiumPool'`).

- [ ] **Step 3: Implement `backend/src/shared/browser/chromiumPool.js` and wire into `monitoringWorker.js`, `uptimeWorker.js`, `app.js`, `server.js`**

- Di `chromiumPool.js`: kelola satu `browserInstance` + `browserLaunchPromise` + idle-close timer (30 dtk, `.unref()`), antrean FIFO dengan `activeCount < MAX_CONCURRENCY`, `pendingOutageAppIds = new Set()`, dan `page.route("**/*", ...)` yang memanggil `isRequestUrlAllowed`.
- Di `monitoringWorker.js`: hapus `browserInstance`, `getBrowser`, `scheduleIdleClose`, `sanitizeSegment`, `runInChunks` lokal; gunakan `chromiumPool.captureUrl(...)`, `chromiumPool.closeBrowserNow()`, `shared/utils/sanitize.js`, dan `shared/utils/chunk.js`.
- Di `uptimeWorker.js`: bungkus pemanggilan outage capture memakai `chromiumPool.enqueueOutageCapture(app.id, () => captureSingleApp(app))` bila `deps.onOutageCapture` tidak di-override; ganti `computeWibDateBucket` dan `formatDurationMinutes` lokal dengan `shared/utils/time.js`.
- Di `app.js` & `server.js`: ganti `globalBrowser` di `GET /api/screenshot` dengan `chromiumPool.captureUrl(targetUrl, { failFastIfBusy: true })` (tangani error kode `BUSY` -> HTTP `429`), dan ganti `getGlobalBrowser()?.close()` di `server.js` dengan `chromiumPool.closeBrowserNow()`.

- [ ] **Step 4: Run all backend tests to verify everything passes**

Run: `npm --prefix backend test`
Expected: PASS — `chromiumPool.test.js` dan seluruh test eksisting hijau.

- [ ] **Step 5: Commit**

```bash
git add backend/src/shared/browser/chromiumPool.js backend/workers/monitoringWorker.js backend/workers/uptimeWorker.js backend/src/app.js backend/src/server.js backend/test/chromiumPool.test.js
git commit -m "fix(screenshot): unify Chromium pool with bounded queue and Playwright SSRF redirect guard"
```

---

### Task 4: Ekstrak `modules/audit/` & `modules/settings/` (Putus Coupling Route-ke-Route & Route-ke-Worker)

**Files:**
- Create: `backend/src/modules/audit/audit.service.js`
- Create: `backend/src/modules/audit/audit.controller.js`
- Create: `backend/src/modules/audit/audit.routes.js`
- Create: `backend/src/modules/settings/settings.service.js`
- Create: `backend/src/modules/settings/settings.controller.js`
- Create: `backend/src/modules/settings/settings.routes.js`
- Delete: `backend/src/routes/audit.routes.js`, `backend/src/routes/settings.routes.js`
- Modify: `backend/src/app.js` (mount dari `modules/audit` & `modules/settings`), `backend/workers/retentionWorker.js` (impor `ALLOWED_SCREENSHOT_RETENTION_DAYS` dari `config/constants.js` & gunakan `settings.service.js`), dan seluruh file yang sebelumnya mengimpor `recordAuditLog` dari `routes/audit.routes` -> ubah ke `modules/audit/audit.service`
- Test: `backend/test/settingsAndAudit.test.js`

**Interfaces:**
- Consumes: `backend/src/shared/db/prisma.js`, `backend/src/config/constants.js`, `backend/src/shared/middlewares/{auth,rbac}.js`
- Produces:
  - `backend/src/modules/audit/audit.service.js`:
    - `recordAuditLog(db, { userId, action, target, details }) -> Promise<AuditLog | null>`
    - `listAuditLogs({ limit }, db = prisma) -> Promise<Array<FormattedAuditLog>>`
  - `backend/src/modules/settings/settings.service.js`:
    - `getSettings(db = prisma, env = process.env) -> Promise<{ screenshotRetentionDays: number, logRetentionHours: number, defaultIntervalSeconds: number, defaultSlaTarget: number }>`
    - `updateSettings(payload, userId, db = prisma) -> Promise<SettingsObject>` (melempar `{ status: 400, message }` untuk input tidak valid; mencatat `UPDATE_RETENTION_SETTINGS` via `audit.service.js`)

- [ ] **Step 1: Write the failing test `backend/test/settingsAndAudit.test.js`**

```js
const assert = require("node:assert/strict");
const test = require("node:test");

const { getSettings, updateSettings } = require("../src/modules/settings/settings.service");
const { recordAuditLog } = require("../src/modules/audit/audit.service");

test("getSettings falls back to constants when system_settings table is empty or fails", async () => {
  const emptyDb = { systemSetting: { findMany: async () => [] } };
  const defaults = await getSettings(emptyDb, {});
  assert.deepEqual(defaults, {
    screenshotRetentionDays: 14,
    logRetentionHours: 72,
    defaultIntervalSeconds: 300,
    defaultSlaTarget: 99.5,
  });

  const brokenDb = {
    systemSetting: {
      findMany: async () => {
        throw new Error("table unavailable");
      },
    },
  };
  const fallback = await getSettings(brokenDb, { SCREENSHOT_RETENTION_DAYS: "30" });
  assert.equal(fallback.screenshotRetentionDays, 30);
});

test("updateSettings validates bounds, persists rows, and writes audit log", async () => {
  const saved = new Map();
  const audits = [];
  const fakeDb = {
    systemSetting: {
      findMany: async () => [...saved.entries()].map(([key, value]) => ({ key, value })),
      upsert: async ({ where, create }) => {
        saved.set(where.key, create.value);
      },
    },
    auditLog: {
      create: async ({ data }) => {
        audits.push(data);
        return data;
      },
    },
  };

  await assert.rejects(
    () => updateSettings({ screenshotRetentionDays: 7 }, 1, fakeDb),
    (err) => err.status === 400
  );

  const updated = await updateSettings(
    { screenshotRetentionDays: 30, defaultIntervalSeconds: 120, defaultSlaTarget: 99.9 },
    1,
    fakeDb
  );
  assert.equal(updated.screenshotRetentionDays, 30);
  assert.equal(updated.defaultIntervalSeconds, 120);
  assert.equal(updated.defaultSlaTarget, 99.9);
  assert.equal(audits.length, 1);
  assert.equal(audits[0].action, "UPDATE_RETENTION_SETTINGS");
});

test("recordAuditLog never throws when DB create fails", async () => {
  const result = await recordAuditLog(
    {
      auditLog: {
        create: async () => {
          throw new Error("db error");
        },
      },
    },
    { userId: 1, action: "TEST_ACTION", target: "X" }
  );
  assert.equal(result, null);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test backend/test/settingsAndAudit.test.js`
Expected: FAIL (`Cannot find module '../src/modules/settings/settings.service'`).

- [ ] **Step 3: Implement `modules/audit/` and `modules/settings/`, update callers & delete old route files**

- Implementasikan `audit.{service,controller,routes}.js` dan `settings.{service,controller,routes}.js` sesuai blok **Interfaces**.
- Perbarui `backend/workers/retentionWorker.js` untuk memanggil `getSettings(db, env)` (mempertahankan export `ALLOWED_SCREENSHOT_RETENTION_DAYS` dari `config/constants.js` agar kompatibel dengan `retentionWorker.test.js`).
- Perbarui semua import `recordAuditLog` di controller/route lain agar mengarah ke `../modules/audit/audit.service`, lalu hapus `backend/src/routes/audit.routes.js` dan `backend/src/routes/settings.routes.js`.

- [ ] **Step 4: Run entire backend test suite to verify everything passes**

Run: `npm --prefix backend test`
Expected: PASS — seluruh test lama + `settingsAndAudit.test.js` hijau.

- [ ] **Step 5: Commit**

```bash
git add backend/src backend/workers backend/test
git commit -m "refactor(backend): extract audit and settings into modular layered services"
```
