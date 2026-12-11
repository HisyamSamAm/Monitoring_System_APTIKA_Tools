# Phase 2: Real-Time Application Checker, Custom Intervals & Screenshot Auto-Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task, applying `/ponytail` (`full` mode) discipline: smallest complete diff, built-in Node primitives (`undici`/`fetch`), zero over-engineering. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the naive ping/axios checker with an accurate, non-overlapping real-time HTTP/HTTPS response validator (resolving false negatives on SSO, PSTR Jabar, Sitenor, DIBA PKLK, and WJYIP), enable per-website check intervals in seconds, and implement 14-day/30-day physical + DB screenshot auto-cleanup with free-tier storage support.

**Architecture:** Build `backend/src/checker/httpValidator.js` on Node's built-in `undici` keep-alive pool with clean headers, manual redirect inspection, Cloudflare WAF/auth response classification, `expectedKeyword` body checks, and 2-step retry dampening; drive checks through a 5-second due-based non-overlapping scheduler honoring `Application.intervalSeconds`; decouple `Screenshot` storage (`local` disk + optional native-fetch `supabase` Storage adapter) with short-lived HMAC-signed image URLs and a 14/30-day file+DB retention sweeper; and unify frontend polling into one visibility-aware `MonitoringDataProvider`.

**Tech Stack:** Node.js 22+ built-in `undici` / `fetch`, Express 5, Prisma 6, Playwright Chromium (lazy launch + auto-close), Sharp (WebP q70), React Context (`MonitoringDataProvider`).

**Spec:** `docs/superpowers/specs/2026-12-11-monitoring-aptika-refactoring-design.md` (Mandatory Revisions **1a, 1b, 1c, 2b** + Builder Decisions #2, #3, #5)

## Global Constraints

- Development and verification run locally on Windows (`Node.js 22+/26 LTS`, `PostgreSQL 18`) first.
- Free-Tier Friendly: 0 Redis commands, <= 512 MB RAM (Playwright Chromium closes after batch/idle), raw `monitoring_logs` retained 72h default, `uptime_daily_summaries` rolled up with `avgResponseMs`/`maxResponseMs`/`p95ResponseMs`, WebP screenshots q70 auto-deleted after 14 or 30 days.
- Never solve or bypass CAPTCHA/Cloudflare Turnstile challenges; classify `cf-mitigated: challenge` / `401` / `403` honestly as `ONLINE` (`isWafProtected: true`) with diagnostic guidance for sanctioned IP/header whitelisting.
- Follow `/ponytail` (`full`): reuse `AddApplicationModal` as unified Create/Edit modal, reuse built-in `undici` instead of adding new HTTP packages.

## Review Focus

1. **SSO redirect & Keycloak clean-header regression (Mandatory 1a):** `https://sso.digitalservice.jabarprov.go.id` must NOT receive spoofed Chrome `Accept-Language` headers that trigger HTTP 500, and `https://smartjabar.jabarprov.go.id` (`302 -> /login -> external OIDC`) must be evaluated as `ONLINE` on valid origin redirect rather than following cookie-less OIDC into HTTP 500 (pinned in Task 1).
2. **Cloudflare WAF `403` vs Origin Down `520–526` (Mandatory 1a):** `403` with `server: cloudflare` + `cf-mitigated: challenge` (PSTR Jabar, Sitenor, DIBA PKLK, WJYIP) must return `ONLINE` (`isWafProtected: true`), while Cloudflare `521`/`522`/`523`/`524`/`525`/`526` or `502`/`503` MUST return `OFFLINE` (pinned in Task 1).
3. **Per-website `intervalSeconds` boundary enforcement (Mandatory 1c):** Values `< 30` or `> 86400` or non-integers must be rejected with HTTP `400`; apps with `intervalSeconds: 30` must be re-checked after 30s without prematurely re-checking apps configured at `300s` (pinned in Tasks 2 & 3).
4. **Screenshot auto-cleanup deletes BOTH disk/remote files AND DB rows without path traversal (Mandatory 2b):** Setting retention to `14` or `30` days must delete expired `Screenshot` DB rows, unlink matching `.webp` files in `SCREENSHOTS_DIR`, sweep expired orphan `.webp` files, and refuse to delete any path resolving outside `SCREENSHOTS_DIR` (pinned in Task 5).
5. **No Chromium zombie leak & safe RAM release:** 5 concurrent capture calls on cold start must spawn exactly **1** Chromium instance (shared promise) and close it cleanly once batch finishes (pinned in Task 4).

---

## File Structure

- **Checker & Scheduler (Backend):**
  - Create: `backend/src/checker/httpValidator.js` (actual HTTP/HTTPS application response validator using built-in `undici` + SSRF check + 2-step retry)
  - Modify: `backend/workers/uptimeWorker.js` (due-based non-overlapping 5s tick scheduler honoring `Application.intervalSeconds`, concurrency pool 25, WIB daily `upsert` rolling average, auto-recovery of Non-Aktif events, event-driven screenshot trigger on transition to `OFFLINE`, remove conflicting 12h log delete)
  - Modify: `backend/workers/sslWorker.js` (add 24h alert cooldown dedup + null-safe `Date` handling to prevent `getTime()` crash seen on 2026-12-05)
- **Screenshot Storage, Signed Serving & Auto-Cleanup (Backend):**
  - Create: `backend/src/storage/screenshotStorage.js` (`local` disk + optional native-fetch `supabase` Storage adapter, HMAC-SHA256 15-min signed URL generator & verifier)
  - Create: `backend/src/routes/screenshot.routes.js` (`GET /api/screenshots/:id/file?exp=...&sig=...` signed serving + protected on-demand `GET /api/screenshot` with semaphore `max=1`)
  - Modify: `backend/workers/monitoringWorker.js` (fix 4-browser race with shared launch promise, WebP q70, timestamped filenames, auto-close Chromium after batch, decoupled `Screenshot.applicationId` persistence, expose `captureSingleApp(app)` for outage transitions)
  - Modify: `backend/workers/retentionWorker.js` (P95/Max daily rollup into `uptime_daily_summaries` before purging `monitoring_logs` > `LOG_RETENTION_HOURS`, plus **14/30-day screenshot DB + physical file + orphan disk auto-cleanup**)
  - Create: `backend/src/routes/settings.routes.js` (`GET/PUT /api/settings/retention` — Super Admin only; validates `screenshotRetentionDays` in `[14, 30]`)
- **Frontend Per-Website Interval & Unified Real-Time Store:**
  - Create: `lib/monitoring-store.tsx` (single visibility-aware 15s polling provider for applications, status events, and notifications — replaces 5 redundant polls)
  - Modify: `components/dashboard/AddApplicationModal.tsx` (evolve into unified Create/Edit modal with **Interval Pengecekan (detik)** presets `30d/60d/300d/600d/custom`, `expectedKeyword`, `followRedirects`, `slaTargetPercent`, `status: MAINTENANCE` toggle)
  - Modify: `components/dashboard/UptimeList.tsx` (show per-website interval badge, live `lastLatencyMs`, real `sslExpiryDays`, WAF-protected indicator, and Edit button opening the unified modal)

---

### Task 1: Application-Layer HTTP/HTTPS Response Validator (Mandatory Revision 1a)

**Files:**
- Create: `backend/src/checker/httpValidator.js`
- Test: `backend/test/httpValidator.test.js`

**Interfaces:**
- Consumes: `assertSafeTargetUrl` from `backend/src/security/urlGuard.js`
- Produces:
  - `validateApplicationResponse(app, options?) -> Promise<CheckResult>` where:
    - `app`: `{ url, expectedKeyword?, acceptedStatuses?, followRedirects?, warningThresholdMs? }`
    - `CheckResult`: `{ isUp: boolean, status: "ONLINE" | "WARNING" | "OFFLINE", statusCode: number | null, responseTimeMs: number, isWafProtected: boolean, reason: string, finalUrl: string }`
  - `classifyHttpResponse({ statusCode, headers, bodySnippet, responseTimeMs, app }) -> CheckResult` (pure function for exhaustive unit testing)

- [ ] **Step 1: Write failing unit tests in `backend/test/httpValidator.test.js`**

Write tests covering every empirical case discovered during audit:
1. `200 OK` HTML with fast response (`180ms`) → `{ isUp: true, status: "ONLINE", isWafProtected: false }`.
2. `200 OK` with `responseTimeMs: 6200` (> `5000`) → `{ isUp: true, status: "WARNING" }`.
3. **SSO Digital Services case:** verifies clean default headers (`User-Agent: APTIKA-Monitor/2.0`, no spoofed Chrome `Accept-Language`) return `ONLINE` on `200 OK`.
4. **SSO SmartJabar case:** hop 1 returns `302` to `/login` or external `/realms/ssojabar/...` (cross-origin auth redirect) → stops redirect chain safely and returns `{ isUp: true, status: "ONLINE" }`.
5. **PSTR Jabar / Sitenor / DIBA PKLK / WJYIP case:** `403` with `server: "cloudflare"` and `cf-mitigated: "challenge"` → returns `{ isUp: true, status: "ONLINE", isWafProtected: true }` (NOT false `OFFLINE`).
6. **True Cloudflare Origin Down:** `521`, `522`, `523`, `524`, `525`, `526` with `server: "cloudflare"` → returns `{ isUp: false, status: "OFFLINE" }`.
7. **Keyword check:** `200 OK` with `expectedKeyword: "Portal Jabar"` missing in body → `{ isUp: false, status: "OFFLINE" }`.
8. **Flap dampening retry:** mock transport fails once (`ETIMEDOUT`) then succeeds (`200 OK`) on retry → returns `{ isUp: true, status: "ONLINE" }` after 2 attempts; fails twice → `{ isUp: false, status: "OFFLINE" }`.
9. **SSRF protection:** private IP `http://10.200.26.24/` rejected before socket open (unless `allowPrivate: true`).

- [ ] **Step 2: Run test to verify it fails**

Run: `Push-Location backend; npm test -- --test-name-pattern="httpValidator"; Pop-Location`
Expected: FAIL (`MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `backend/src/checker/httpValidator.js`**

Use Node's built-in `undici` (`Agent` with `keepAliveTimeout: 10_000`, `connections: 30`, `connect: { rejectUnauthorized: false }` for availability probes while `sslWorker` validates certificates separately). Read at most `32 * 1024` bytes of response body before aborting stream; support optional sanctioned header (`MONITOR_BYPASS_HEADER_NAME` / `MONITOR_BYPASS_HEADER_VALUE`); follow same-origin non-auth redirects up to 5 hops with `assertSafeTargetUrl` on every hop; retry once after `2000ms` (configurable `retryDelayMs` for fast tests) on network/5xx failure.

- [ ] **Step 4: Run tests to verify pass**

Run: `Push-Location backend; npm test -- --test-name-pattern="httpValidator"; Pop-Location`
Expected: All 9+ cases PASS.

- [ ] **Step 5: Commit**

```powershell
git add backend/src/checker/httpValidator.js backend/test/httpValidator.test.js
git commit -m "feat(checker): implement application-layer HTTP validator preventing WAF and SSO false negatives"
```

---

### Task 2: Non-Overlapping Real-Time Due-Based Scheduler & Auto-Recovery (Mandatory Revisions 1b & 1c)

**Files:**
- Modify: `backend/workers/uptimeWorker.js`
- Modify: `backend/workers/sslWorker.js`
- Test: `backend/test/uptimeWorker.alerts.test.js`

**Interfaces:**
- Consumes: `validateApplicationResponse` (`httpValidator.js`), `captureSingleApp` (`monitoringWorker.js`, optional injected hook), `prisma` singleton, `createWhatsAppNotifier`
- Produces:
  - `isAppDueForCheck(app, nowMs) -> boolean` (true when `app.isActive && app.status !== "MAINTENANCE"` and `!app.lastCheckedAt || nowMs - new Date(app.lastCheckedAt).getTime() >= (app.intervalSeconds || 300) * 1000`)
  - `computeWibDateBucket(now) -> Date` (UTC midnight Date representing current `Asia/Jakarta` calendar day for `UptimeDailySummary.date`)
  - `computeRollingAverage(prevAvg, prevCount, nextValue) -> number`
  - `runDueChecks(deps?) -> Promise<{ checked: number, newlyInactive: number, autoRecovered: number }>`
  - `startUptimeWorker()` (5-second tick with `isTickRunning` overlap lock, `CONCURRENCY = Number(process.env.CHECK_CONCURRENCY || 25)`)

- [ ] **Step 1: Write failing tests extending `backend/test/uptimeWorker.alerts.test.js`**

Add tests asserting:
1. **Per-website interval scheduling:** App A (`intervalSeconds: 30`, checked 35s ago) IS checked; App B (`intervalSeconds: 300`, checked 60s ago) is SKIPPED; App C (`status: "MAINTENANCE"`) is SKIPPED.
2. **Overlap lock:** Calling `runDueChecks()` concurrently while a tick is already active immediately returns `{ skipped: true }` without double-checking.
3. **Accurate rolling `avgResponseMs`:** Two successful checks (`200ms`, `400ms`) produce `avgResponseMs: 300` via atomic `upsert` (not `400`).
4. **Auto-recovery:** When an app with an open Non-Aktif incident returns `ONLINE`, the worker sets `status: "resolved"`, sets `resolvedAt`, appends an auto-recovery timeline entry, and does NOT send a down alert.
5. **No 12-hour log deletion inside `uptimeWorker`:** Verify `prisma.monitoringLog.deleteMany` is NOT called during `runDueChecks` (retention belongs solely to `retentionWorker`).
6. **SSL worker cooldown & Date guard:** `sslWorker` skips re-sending WA alert for the same app within 24 hours and handles invalid `cert.valid_to` without throwing `getTime()`.

- [ ] **Step 2: Run test to verify it fails**

Run: `Push-Location backend; npm test -- --test-name-pattern="uptimeWorker|sslWorker"; Pop-Location`
Expected: FAIL.

- [ ] **Step 3: Refactor `uptimeWorker.js` and `sslWorker.js`**

- Replace `axios.get` with `validateApplicationResponse` (update `backend/test/uptimeWorker.alerts.test.js` to inject/stub `validateApplicationResponse` instead of `axios`, and remove now-unused `axios` from `backend/package.json` + refresh lockfile).
- Persist `lastCheckedAt`, `lastLatencyMs`, `lastStatusCode`, `lastCheckReason`, `isWafProtected`, and `status` on `Application`.
- Update `UptimeDailySummary` using WIB date bucket, atomic `upsert`, and true rolling average.
- Implement auto-recovery on `OFFLINE → ONLINE/WARNING` transitions and trigger non-blocking `captureSingleApp(app)` on `ONLINE/WARNING → OFFLINE` transitions when `SCREENSHOTS_ENABLED !== "false"`.
- Remove the 12-hour `monitoringLog.deleteMany` block completely.
- Add in-memory 24h cooldown Map (`// shortcut: in-memory SSL alert cooldown per process`) and `Number.isNaN(validTo.getTime())` guard in `sslWorker.js`.

- [ ] **Step 4: Run backend test suite**

Run: `Push-Location backend; npm test; Pop-Location`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```powershell
git add backend/workers/uptimeWorker.js backend/workers/sslWorker.js backend/test/uptimeWorker.alerts.test.js
git commit -m "feat(worker): implement non-overlapping due-based real-time checker, custom intervals, and auto-recovery"
```

---

### Task 3: Per-Website Interval Validation in Applications API & Unified Frontend Modal (Mandatory Revision 1c)

**Files:**
- Modify: `backend/src/controllers/application.controller.js`, `backend/src/routes/application.routes.js`
- Modify: `components/dashboard/AddApplicationModal.tsx`, `components/dashboard/UptimeList.tsx`
- Test: `backend/test/application-interval.test.js`

**Interfaces:**
- Consumes: `Application` schema (`intervalSeconds`, `slaTargetPercent`, `expectedKeyword`, `followRedirects`, `acceptedStatuses`, `status`)
- Produces:
  - `POST /api/applications` & `PUT /api/applications/:id` validating `intervalSeconds` (`integer`, `30 <= n <= 86400`, default `300`), `slaTargetPercent` (`90 <= n <= 100`, default `99.5`), `expectedKeyword` (optional string <= 100 chars), `followRedirects` (boolean), `acceptedStatuses` (string[] of 3-digit HTTP codes), and optional `status: "MAINTENANCE" | "ONLINE"`.
  - Unified `AddApplicationModal` accepting optional `editingApp?: ApplicationItem | null` prop so both Create and Edit share one component.

- [ ] **Step 1: Write failing API validation test `backend/test/application-interval.test.js`**

Assert:
- `POST /api/applications` with `intervalSeconds: 10` returns `400`; `intervalSeconds: 100000` returns `400`; `intervalSeconds: 45` succeeds (`201`) and persists `intervalSeconds: 45`.
- `PUT /api/applications/:id` updates `intervalSeconds` to `60`, `slaTargetPercent` to `99.9`, and supports toggling `status: "MAINTENANCE"`.

- [ ] **Step 2: Run test to verify it fails**

Run: `Push-Location backend; npm test -- --test-name-pattern="application-interval"; Pop-Location`
Expected: FAIL.

- [ ] **Step 3: Implement backend validation and frontend Create/Edit interval UI**

1. Add strict validation in `application.controller.js` for `intervalSeconds` (`30–86400`), `slaTargetPercent`, `expectedKeyword`, `followRedirects`, `acceptedStatuses`, and `status`.
2. Extend `components/dashboard/AddApplicationModal.tsx` with `editingApp` support and form controls for **Interval Pengecekan (detik)** (preset chips `30d`, `60d`, `300d`, `600d` + numeric input), **Target SLA (%)**, **Keyword Validasi (opsional)**, and **Mode Pemeliharaan**.
3. Update `components/dashboard/UptimeList.tsx` to display `intervalSeconds` (e.g., `Tiap 60d`), real `lastLatencyMs`, real `sslValidTo` remaining days, WAF badge (`WAF`), and an Edit button opening `AddApplicationModal` with `editingApp`.

- [ ] **Step 4: Run verification**

Run: `Push-Location backend; npm test; Pop-Location; npx tsc --noEmit; npm run lint`
Expected: All PASS.

- [ ] **Step 5: Commit**

```powershell
git add backend/src/controllers/application.controller.js backend/src/routes/application.routes.js backend/test/application-interval.test.js components/dashboard/AddApplicationModal.tsx components/dashboard/UptimeList.tsx
git commit -m "feat(applications): add customizable per-website check interval (seconds) in API and UI"
```

---

### Task 4: Decoupled Screenshot Storage Adapter (`local` + `supabase`), Signed Image Serving & Lazy Playwright Fix

**Files:**
- Create: `backend/src/storage/screenshotStorage.js`
- Create: `backend/src/routes/screenshot.routes.js`
- Modify: `backend/workers/monitoringWorker.js`, `backend/src/app.js`, `backend/src/server.js`
- Test: `backend/test/screenshot-storage.test.js`

**Interfaces:**
- Produces:
  - `createScreenshotStorage(config?) -> { save(relativeKey, webpBuffer), delete(relativeKey), readStream(relativeKey), listExpiredLocalFiles(cutoffMs), provider }`
    - `local` mode: confines all paths inside `SCREENSHOTS_DIR` (`path.resolve` prefix check — prevents traversal!)
    - `supabase` mode: uses built-in `fetch` against `${SUPABASE_URL}/storage/v1/object/${SUPABASE_STORAGE_BUCKET}/${key}` with `SUPABASE_SERVICE_ROLE_KEY` (0 extra npm packages!)
  - `signScreenshotUrl(screenshotId, { secret, ttlSeconds = 900 }) -> string` & `verifyScreenshotSignature(id, exp, sig, secret) -> boolean` (HMAC-SHA256 + `crypto.timingSafeEqual`)
  - `GET /api/screenshots/:id/file?exp=...&sig=...` (serves WebP with `Cache-Control: private, max-age=300`)
  - `captureSingleApp(app)` exported from `monitoringWorker.js` (uses shared `browserLaunchPromise` to prevent 4-zombie Chromium leak; closes idle browser after 30s or batch completion; stores timestamped `<opd>/<slug>-<YYYYMMDD-HHmm>.webp` with `applicationId` + optional `monitoringLogId`)

- [ ] **Step 1: Write failing tests in `backend/test/screenshot-storage.test.js`**

Assert:
1. `local` storage saves & deletes WebP inside a temp dir and throws on `../escape.webp` traversal attempts.
2. `signScreenshotUrl` + `verifyScreenshotSignature` accepts valid unexpired signature, rejects expired `exp`, and rejects tampered `id` or `sig`.
3. `monitoringWorker.getBrowser()` invoked 5 times concurrently via `Promise.all` calls `chromium.launch` **exactly once** (proving zombie-browser fix).
4. `supabase` mode sends expected `POST`/`DELETE` requests to mocked `fetch` with `Authorization: Bearer <key>`.

- [ ] **Step 2: Run test to verify it fails**

Run: `Push-Location backend; npm test -- --test-name-pattern="screenshot-storage"; Pop-Location`
Expected: FAIL.

- [ ] **Step 3: Implement storage adapter, signed route, and lazy Playwright worker**

1. Implement `backend/src/storage/screenshotStorage.js` and `backend/src/routes/screenshot.routes.js`.
2. Refactor `backend/workers/monitoringWorker.js`: shared `browserLaunchPromise`, `--no-sandbox --disable-dev-shm-usage`, Sharp WebP quality `70`, `SCREENSHOT_INTERVAL_HOURS` (default `24`), `CONCURRENCY=2`, auto-close browser after batch, persist `{ applicationId, monitoringLogId, filePath, storageProvider }`.
3. Mount `screenshot.routes.js` in `backend/src/app.js` (keeping on-demand `GET /api/screenshot` behind `authenticateToken` + `assertSafeTargetUrl` + `max=1` semaphore + `screenshotsEnabled` guard).

- [ ] **Step 4: Run backend tests**

Run: `Push-Location backend; npm test; Pop-Location`
Expected: All PASS.

- [ ] **Step 5: Commit**

```powershell
git add backend/src/storage backend/src/routes/screenshot.routes.js backend/workers/monitoringWorker.js backend/src/app.js backend/src/server.js backend/test/screenshot-storage.test.js
git commit -m "feat(screenshots): add decoupled storage adapter, signed image serving, and fix Chromium leak"
```

---

### Task 5: Auto-Cleanup Screenshot (14 / 30 Hari), P95/Max Rollup & Retention Settings API (Mandatory Revision 2b)

**Files:**
- Modify: `backend/workers/retentionWorker.js`
- Create: `backend/src/routes/settings.routes.js`
- Modify: `backend/src/app.js`
- Test: `backend/test/retentionWorker.test.js`

**Interfaces:**
- Consumes: `screenshotStorage`, `prisma` singleton, `SystemSetting` table
- Produces:
  - `ALLOWED_SCREENSHOT_RETENTION_DAYS = [14, 30]`
  - `getEffectiveRetentionPolicy(prisma, env) -> Promise<{ screenshotRetentionDays: 14 | 30, logRetentionHours: number }>`
  - `rollupLatencyPercentiles(prisma, cutoffDate) -> Promise<number>` (computes `MAX(response_time_ms)` and `PERCENTILE_CONT(0.95)` per `(application_id, date)` into `uptime_daily_summaries` BEFORE deleting old raw `monitoring_logs`)
  - `runCleanup(deps?) -> Promise<{ rolledUpDays: number, deletedLogs: number, deletedScreenshotRows: number, deletedFiles: number, deletedOrphanFiles: number }>`
  - `GET /api/settings/retention` (all authenticated) & `PUT /api/settings/retention` (`super_admin` only; rejects `screenshotRetentionDays` not in `[14, 30]`)

- [ ] **Step 1: Write failing tests in `backend/test/retentionWorker.test.js`**

Assert:
1. With `screenshotRetentionDays: 14`: screenshots aged 15 days have BOTH their physical file unlinked (in temp dir) AND DB row deleted; screenshots aged 13 days remain untouched on disk and DB.
2. With `screenshotRetentionDays: 30`: screenshots aged 29 days remain untouched; screenshots aged 31 days are deleted from disk and DB.
3. Orphan `.webp` file on disk aged 20 days (not in DB) is swept and unlinked under 14-day policy; non-`.webp` files or paths outside `SCREENSHOTS_DIR` are never touched.
4. `rollupLatencyPercentiles` runs BEFORE `monitoringLog.deleteMany` so P95/Max daily summaries are preserved before 72h raw logs purge.
5. `PUT /api/settings/retention` accepts `{ screenshotRetentionDays: 14 }` and `{ screenshotRetentionDays: 30 }`, rejects `{ screenshotRetentionDays: 7 }` (`400`) and rejects non-`super_admin` (`403`).

- [ ] **Step 2: Run test to verify it fails**

Run: `Push-Location backend; npm test -- --test-name-pattern="retention"; Pop-Location`
Expected: FAIL.

- [ ] **Step 3: Implement `retentionWorker.js` and `settings.routes.js`**

Implement rollup + log purge + screenshot DB/file/orphan auto-cleanup in `backend/workers/retentionWorker.js` (with `isRunning` lock, every 6h + startup), and mount `/api/settings` in `backend/src/app.js`.

- [ ] **Step 4: Run backend tests**

Run: `Push-Location backend; npm test; Pop-Location`
Expected: All PASS.

- [ ] **Step 5: Commit**

```powershell
git add backend/workers/retentionWorker.js backend/src/routes/settings.routes.js backend/src/app.js backend/test/retentionWorker.test.js
git commit -m "feat(retention): implement 14/30-day physical+DB screenshot auto-cleanup and latency P95/max rollup"
```

---

### Task 6: Unified Visibility-Aware Real-Time Frontend Data Store (`MonitoringDataProvider`)

**Files:**
- Create: `lib/monitoring-store.tsx`
- Modify: `app/page.tsx`, `components/dashboard/MonitoringSidebar.tsx`, `components/dashboard/UptimeList.tsx`, `components/dashboard/IncidentTable.tsx`, `components/dashboard/MonitoringHeader.tsx`, `components/dashboard/SslMonitorView.tsx`
- Test: `tests/monitoring-store.test.mjs`

**Interfaces:**
- Consumes: `apiFetch` (`lib/api-client.ts`), `useAuth` (`lib/auth-context.tsx`)
- Produces:
  - `MonitoringDataProvider` & `useMonitoringData()` returning `{ applications, statusEvents, notifications, unreadCount, lastUpdatedAt, isLoading, error, refreshAll }`
  - Single 15-second interval (paused automatically when `document.visibilityState !== "visible"`, immediate refresh on tab focus or mutation — eliminates 5 duplicate 30s polls!)

- [ ] **Step 1: Write failing test `tests/monitoring-store.test.mjs`**

Test the pure polling/visibility controller helper (`shouldPoll(visibilityState, isAuthenticated)`) and response normalizer (correctly handles `{ data: [...] }` or `[...]`, counts `unreadCount` from real notifications, and handles `department === null` without throwing).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/monitoring-store.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Implement `lib/monitoring-store.tsx` and wire existing dashboard widgets**

Create `lib/monitoring-store.tsx` (with `// shortcut: single visibility-aware 15s polling loop instead of SSE/WebSocket to avoid free-tier proxy idle disconnects; upgrade to SSE if sub-5s push is needed`). Connect `app/page.tsx`, `MonitoringSidebar`, `MonitoringHeader` (replacing mock notifications!), `TopUptimeWidget`, `UptimeList`, `DashboardIncidentList`, and `SslMonitorView` to `useMonitoringData()`.

- [ ] **Step 4: Run full Phase 2 verification gate**

Run:
```powershell
node --test tests/monitoring-store.test.mjs tests/auth-and-api-client.test.mjs
npx tsc --noEmit
npm run lint
npm run build
Push-Location backend; npm test; Pop-Location
```
Expected: Every command exits `0`.

- [ ] **Step 5: Commit**

```powershell
git add lib/monitoring-store.tsx app/page.tsx components/dashboard tests/monitoring-store.test.mjs
git commit -m "perf(frontend): replace 5 parallel polling loops with shared visibility-aware real-time MonitoringDataProvider"
```
