# Phase 4: WhatsApp Bot Hardening, Integrations Proxy, Free-Tier Docker & Documentation Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task, applying `/ponytail` (`full` mode) discipline: smallest complete diff, fix root causes, zero bloat. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all 12 failing tests and P0 security regressions in `wa-bot-riset`, mount the authenticated SSRF-guarded `/api/integrations/*` proxy in backend, remove 410 tracked screenshot binaries from Git, standardize non-root Free-Tier Dockerfiles + local `docker-compose.yml`, synchronize `docs/` and `README.md`, and add automated CI checks.

**Architecture:** Restore fail-closed `ADMIN_NUMBERS` & `API_KEY` (`crypto.timingSafeEqual`), hyphen-safe `isGroupJid`, and `SEND_TIMEOUT_MS` protection in `wa-bot-riset` + `whatsappNotifier.js`; route dashboard WA/SMTP/Webhook test actions through Super-Admin-only backend endpoints; containerize `backend/` and `wa-bot-riset/` cleanly on `node:22-bookworm-slim` as `USER node` with healthchecks and zero Redis requirement; and verify everything end-to-end locally before any cloud rollout.

**Tech Stack:** Node.js 22+ LTS, Express 5, `@whiskeysockets/baileys`, Docker / Docker Compose, GitHub Actions CI, Node built-in `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-11-monitoring-aptika-refactoring-design.md` (Audits §1.6, Tech Stack §3, Builder Decisions #3, #6)

## Global Constraints

- Development and verification run locally on Windows (`Node.js 22+/26 LTS`, `PostgreSQL 18`) first.
- Free-Tier Friendly: `backend/Dockerfile` keeps `INSTALL_PLAYWRIGHT=false` by default (lightweight ~80 MB RAM image for Railway 512 MB; optional `INSTALL_PLAYWRIGHT=true` when host has >= 1 GB RAM or local Docker); `docker-compose.yml` runs Postgres 18 + Backend + optional `wa-bot` profile with **no Redis container**.
- Follow `/ponytail` (`full`): remove hardcoded personal phone numbers and unused packages (`cors`, `qrcode` in `wa-bot-riset`), keep integration utilities honest (no fake Telegram or Katalog Sync mocks).

## Review Focus

1. **Fail-closed `ADMIN_NUMBERS` & `API_KEY` in `wa-bot-riset`:** Empty `ADMIN_NUMBERS` MUST deny all incoming chatbot commands (`isAuthorized` returns `false`), empty `API_KEY` in production (`NODE_ENV=production` or `HOST=0.0.0.0`) MUST refuse startup or reject `/api/*` with `503`/`401`, and valid API keys MUST use `crypto.timingSafeEqual` (pinned in Task 1).
2. **Hyphenated phone numbers NOT misclassified as WhatsApp groups:** Both `wa-bot-riset/src/phone.js` and `backend/src/notifier/whatsappNotifier.js` MUST classify `"0812-3456-7890"` as personal JID `"6281234567890@s.whatsapp.net"`, and only classify real WhatsApp group IDs (`120363...@g.us` or `<digits>-<digits>`) as `@g.us` (pinned in Task 1).
3. **`SendQueue` deadlock protection via `SEND_TIMEOUT_MS`:** A hung `sock.sendMessage()` promise that never resolves MUST time out after `SEND_TIMEOUT_MS`, release `this.busy = false`, and allow subsequent queued alerts to proceed (pinned in Task 1).
4. **SSRF & spam-relay protection on `/api/integrations/*`:** Unauthenticated or non-`super_admin` callers MUST get `401`/`403`; `POST /api/integrations/test-webhook` and `test-smtp` MUST reject private/loopback targets via `assertSafeTargetUrl` (pinned in Task 2).
5. **Non-root Docker containers & zero secret leakage in Docker build context:** Neither `backend/Dockerfile` nor `wa-bot-riset/Dockerfile` may copy `.env`, `.env.*`, `.git`, or `auth_info`, and both must run as non-root `USER node` with `HEALTHCHECK` (pinned in Task 3).

---

## File Structure

- **WhatsApp Bot & Notifier:**
  - Modify: `wa-bot-riset/src/commands.js` (fail-closed `isAuthorized`, align status wording `Aktif` / `Non-Aktif` alongside `ONLINE`/`OFFLINE` icons)
  - Modify: `wa-bot-riset/src/phone.js` & `backend/src/notifier/whatsappNotifier.js` (fix `isGroupJid` regex, remove hardcoded personal phone `62823****7254`, pass `x-bot-api-key` header in `backendClient.js`)
  - Modify: `wa-bot-riset/src/server.js` (restore `crypto.timingSafeEqual`, fail-closed `API_KEY` when bound externally, fix CORS disallowing untrusted `Origin` + `Vary: Origin`, `app.disable("x-powered-by")`, JSON 404/error handler, enforce `MAX_PARTS` HTTP 400, align contract with tests)
  - Modify: `wa-bot-riset/src/sendQueue.js` & `wa-bot-riset/src/whatsapp.js` (enforce `SEND_TIMEOUT_MS` via `Promise.race` + cleanup timer, fix `#resolveVersion` leaked timer)
  - Modify: `wa-bot-riset/src/backendClient.js` (send `x-bot-api-key` from `BACKEND_API_KEY` env)
  - Modify: `wa-bot-riset/index.js` (remove dead `/qr` log reference, exit non-zero on `uncaughtException`)
  - Modify: `wa-bot-riset/package.json` (remove unused `cors` and `qrcode` deps)
  - Update: `wa-bot-riset/test/*.test.js` (verify all 60+ tests pass with zero skipped security assertions)
- **Integrations Proxy & UI:**
  - Modify: `backend/src/routes/integrations.routes.js` (add `authenticateToken`, `authorizeRoles("super_admin")`, `assertSafeTargetUrl` on SMTP/webhook, redact secret tokens from `/whatsapp/config`)
  - Modify: `backend/src/app.js` (mount `/api/integrations`)
  - Modify: `components/integrations/IntegrationsView.tsx` & `lib/data/integrations.ts` (call backend `/api/integrations/*` via `apiFetch`, remove `localhost:3005`, remove hardcoded phone `"6282315517254"`, remove unbacked Telegram/Katalog Sync mocks and fake Save)
- **Docker, Static Asset Cleanup, CI & Docs:**
  - Create/Modify: `backend/Dockerfile`, `backend/.dockerignore`, `wa-bot-riset/Dockerfile`, `wa-bot-riset/.dockerignore`, `docker-compose.yml`
  - Delete from Git tracking: `public/screenshots/**/*.webp` (410 binaries, ~47 MB; add `public/screenshots/` to `.gitignore` once stored screenshots serve via `/api/screenshots/:id/file`)
  - Create: `.github/workflows/ci.yml` (runs frontend `tsc`/`lint`/`build`, backend `npm test` + `prisma validate`, bot `npm test`)
  - Modify: `README.md`, `backend/README.md`, `wa-bot-riset/README.md`, `docs/setup-lokal.md`, `docs/deployment-env.md`

---

### Task 1: Harden `wa-bot-riset` & `whatsappNotifier.js` to 100% Passing Tests

**Files:**
- Modify: `wa-bot-riset/src/commands.js`, `wa-bot-riset/src/phone.js`, `wa-bot-riset/src/server.js`, `wa-bot-riset/src/sendQueue.js`, `wa-bot-riset/src/whatsapp.js`, `wa-bot-riset/src/backendClient.js`, `wa-bot-riset/index.js`, `wa-bot-riset/package.json`
- Modify: `backend/src/notifier/whatsappNotifier.js`
- Test: `wa-bot-riset/test/*.test.js`, `backend/test/whatsappNotifier.test.js`

**Interfaces:**
- Produces:
  - `isGroupJid(raw: string) -> boolean`: true ONLY for `...@g.us` (valid non-empty ID before `@g.us`) or numeric legacy group pattern `/^\d{8,}-\d{8,}$/` — NEVER matches `"0812-3456-7890"`!
  - `verifyApiKey(provided: string, expected: string) -> boolean` using SHA-256 + `crypto.timingSafeEqual`
  - `sendQueue.enqueue(job)` enforcing `config.sendTimeoutMs` per `sendFn` invocation so hung sockets reject with `SEND_TIMEOUT` and release `this.busy`
  - `backendClient.getApplications()` attaching `x-bot-api-key: config.backendApiKey` header (where `src/config.js` resolves `backendApiKey = env.BACKEND_API_KEY || env.API_KEY` so Railway shares one secret cleanly)

- [ ] **Step 1: Install `wa-bot-riset` dependencies locally and capture baseline test failures**

Run:
```powershell
Push-Location wa-bot-riset
npm ci
npm test
Pop-Location
```
Expected: Baseline confirms 48 pass / 12 fail (establishing exact red state before fixes).

- [ ] **Step 2: Add new failing security & timeout tests**

Add focused tests to `wa-bot-riset/test/phone-text-stats.test.js`, `wa-bot-riset/test/sendQueue.test.js`, and `backend/test/whatsappNotifier.test.js`:
- `toJid("0812-3456-7890") === "6281234567890@s.whatsapp.net"` and `toJid("120363012345678901@g.us") === "120363012345678901@g.us"`.
- `SendQueue` with `sendTimeoutMs: 50` and a never-resolving `sendFn` rejects job 1 with timeout and still delivers job 2 cleanly.
- `whatsappNotifier` rejects `"0812-3456-7890"` as a group and formats it as `"6281234567890"` (personal) with zero hardcoded phone fallback.

- [ ] **Step 3: Implement bot & notifier security/contract fixes**

1. `wa-bot-riset/src/commands.js:26`: restore fail-closed `adminSet.size > 0 && Boolean(number) && adminSet.has(number)`.
2. `wa-bot-riset/src/phone.js` & `backend/src/notifier/whatsappNotifier.js`: fix `isGroupJid` regex and remove hardcoded phone number `62823****7254`.
3. `wa-bot-riset/src/server.js`: restore `timingSafeEqual` auth, fail-closed when `API_KEY` missing on non-loopback host, omit `Access-Control-Allow-Origin` on disallowed `Origin` + set `Vary: Origin`, `app.disable("x-powered-by")`, return `400` when `parts.length > config.maxParts`, return `503` when disconnected on `/api/groups`, align response/route contracts cleanly with `test/server.test.js` & `test/e2e.test.js` (and `whatsappNotifier.js`).
4. `wa-bot-riset/src/sendQueue.js`: wrap `sendFn` with `SEND_TIMEOUT_MS` timeout race and clear timer in `finally`.
5. `wa-bot-riset/index.js`: remove dead `/qr` log, exit(1) on `uncaughtException`; remove unused `cors` & `qrcode` from `wa-bot-riset/package.json`.

- [ ] **Step 4: Run bot & backend tests to confirm 100% pass**

Run:
```powershell
Push-Location wa-bot-riset; npm test; Pop-Location
Push-Location backend; npm test; Pop-Location
```
Expected: `wa-bot-riset` **62+/62+ PASS (0 failures)**; `backend` all tests PASS.

- [ ] **Step 5: Commit**

```powershell
git add wa-bot-riset backend/src/notifier/whatsappNotifier.js backend/test/whatsappNotifier.test.js
git commit -m "fix(wa-bot): restore fail-closed auth, timing-safe key check, hyphen-safe JID, and send timeout"
```

---

### Task 2: Mount Protected `/api/integrations/*` Proxy & Clean `IntegrationsView`

**Files:**
- Modify: `backend/src/routes/integrations.routes.js`, `backend/src/app.js`
- Modify: `components/integrations/IntegrationsView.tsx`, `lib/data/integrations.ts`
- Test: `backend/test/integrations.test.js`

**Interfaces:**
- Consumes: `authenticateToken`, `authorizeRoles("super_admin")`, `assertSafeTargetUrl`, `createWhatsAppNotifier`
- Produces:
  - Protected `/api/integrations/whatsapp/config`, `/api/integrations/whatsapp/groups`, `/api/integrations/test-whatsapp`, `/api/integrations/test-smtp`, `/api/integrations/test-webhook` (all `super_admin` only, SSRF-guarded, secret keys redacted)

- [ ] **Step 1: Write failing tests in `backend/test/integrations.test.js`**

Assert:
- Unauthenticated calls return `401`; non-`super_admin` (`operator`, `admin_opd`, `executive`) return `403`.
- `POST /api/integrations/test-webhook` with `{ url: "http://127.0.0.1:3001/api/health/live" }` returns `400` (SSRF blocked).
- `POST /api/integrations/test-smtp` with `{ host: "127.0.0.1", port: 25 }` returns `400` (SSRF blocked).
- `GET /api/integrations/whatsapp/config` never exposes `WA_BOT_API_KEY` value (returns boolean `hasApiKey`).

- [ ] **Step 2: Run test to verify it fails**

Run: `Push-Location backend; npm test -- --test-name-pattern="integrations"; Pop-Location`
Expected: FAIL.

- [ ] **Step 3: Harden & mount `integrations.routes.js` and refactor `IntegrationsView.tsx`**

- Mount `/api/integrations` in `backend/src/app.js` with `authenticateToken` + `authorizeRoles("super_admin")`; validate webhook URL and SMTP hostname through `assertSafeTargetUrl`.
- Refactor `components/integrations/IntegrationsView.tsx` & `lib/data/integrations.ts`: load real WA status from `apiFetch("/api/integrations/whatsapp/config")`, send WA test via `apiFetch("/api/integrations/test-whatsapp")` (zero `localhost:3005`, zero hardcoded phone `"6282315517254"`), keep SMTP & Webhook as honest test-only utilities, and remove unbacked Telegram / Katalog Sync mock cards & no-op Save button.

- [ ] **Step 4: Verify tests, TypeScript & lint**

Run: `Push-Location backend; npm test; Pop-Location; npx tsc --noEmit; npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add backend/src/routes/integrations.routes.js backend/src/app.js backend/test/integrations.test.js components/integrations lib/data/integrations.ts
git commit -m "feat(integrations): mount Super-Admin SSRF-guarded integration proxy and remove frontend WA localhost calls"
```

---

### Task 3: Standardize Free-Tier Non-Root Dockerfiles, Local `docker-compose.yml` & Remove Tracked Screenshot Binaries

**Files:**
- Modify: `backend/Dockerfile`, `backend/.dockerignore`, `wa-bot-riset/Dockerfile`, `wa-bot-riset/.dockerignore`, `.gitignore`
- Create: `docker-compose.yml`
- Delete from Git index: `public/screenshots/` (410 `.webp` binaries)

**Interfaces:**
- Produces:
  - `backend/Dockerfile`: `node:22-bookworm-slim`, `ARG INSTALL_PLAYWRIGHT=false` (installs Chromium only when `true`), `npm ci --omit=dev` + `prisma generate`, creates `/data/screenshots` owned by `node:node`, switches to `USER node`, `HEALTHCHECK` calling `http://127.0.0.1:${PORT:-3001}/api/health/live`
  - `wa-bot-riset/Dockerfile`: `node:22-slim`, `ENV NODE_ENV=production`, creates `/data/auth_info` owned by `node:node`, `USER node`, `HEALTHCHECK` checking `/health`
  - `docker-compose.yml`: local dev stack with `postgres:18-alpine` (named volume) + `backend` + optional `--profile wa-bot` (`wa-bot-riset`), NO Redis service

- [ ] **Step 1: Update Dockerfiles, `.dockerignore` files, and create `docker-compose.yml`**

- Harden `backend/Dockerfile` & `backend/.dockerignore` (explicitly ignore `.env`, `.env.*`, `node_modules`, `test`, `storage`).
- Harden `wa-bot-riset/Dockerfile` & `wa-bot-riset/.dockerignore` (ignore `.env`, `.env.*`, `auth_info`, `node_modules`, `test`, `testutil`).
- Create `docker-compose.yml` at repo root using env variable substitution (no hardcoded secrets).

- [ ] **Step 2: Untrack 410 binary `.webp` files in `public/screenshots/`**

Run:
```powershell
git rm -r --cached public/screenshots
```
Ensure `.gitignore` includes `public/screenshots/` and `storage/screenshots/` so future captures never pollute Git history or Vercel static deploys. Update `IncidentScreenshotArchive.tsx` to read signed URLs from backend (`/api/screenshots/:id/file?...`) with clean empty state fallback when no screenshot exists yet.

- [ ] **Step 3: Verify Docker configs & Next.js build**

Run:
```powershell
if (Get-Command docker -ErrorAction SilentlyContinue) { docker compose config -q; Write-Output "COMPOSE_EXIT=$LASTEXITCODE" } else { Write-Output "DOCKER_CLI_NOT_INSTALLED" }
npx tsc --noEmit; npm run lint; npm run build
```
Expected: `docker compose config` exits `0` (if Docker installed); `tsc`, `lint`, `build` exit `0`.

- [ ] **Step 4: Commit**

```powershell
git add backend/Dockerfile backend/.dockerignore wa-bot-riset/Dockerfile wa-bot-riset/.dockerignore docker-compose.yml .gitignore components/incidents/IncidentScreenshotArchive.tsx
git commit -m "chore(docker): harden non-root Free-Tier Dockerfiles, add local compose, and untrack 47MB screenshot binaries"
```

---

### Task 4: Add GitHub Actions CI Workflow & Synchronize All Documentation (`docs/` & `README.md`)

**Files:**
- Create: `.github/workflows/ci.yml`
- Modify: `README.md`, `backend/README.md`, `wa-bot-riset/README.md`, `docs/setup-lokal.md`, `docs/deployment-env.md`

**Interfaces:**
- Produces:
  - `.github/workflows/ci.yml` executing on `push`/`pull_request` to `master`:
    1. Frontend job (`node 22`): `npm ci`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, `node --test tests/*.test.mjs`
    2. Backend job (`node 22`): `npm ci`, `npx prisma validate`, `npm run prisma:generate`, `npm test`
    3. WA Bot job (`node 22`): `npm ci`, `npm test`
  - Accurate, synchronized `README.md`, `backend/README.md`, `wa-bot-riset/README.md`, `docs/setup-lokal.md`, and `docs/deployment-env.md` reflecting:
    - Unified `master` branch (no split `deploy/railway-backend`)
    - Zero Redis/BullMQ requirement
    - 4 canonical RBAC roles + `bootstrap-admin.js`
    - Real-time HTTP/HTTPS validator, per-website `intervalSeconds`, `Aktif & Non-Aktif` terminology, 14/30-day screenshot auto-cleanup, and real SLA reports without Total Downtime
    - Free-Tier deployment checklist (Vercel Hobby `production` + `preview` env, Railway backend + optional WA Bot service, Supabase Postgres + optional Supabase Storage)

- [ ] **Step 1: Create `.github/workflows/ci.yml` and update all 5 documentation files**

Ensure root `README.md` is concise, accurate, links to `docs/setup-lokal.md`, `docs/deployment-env.md`, and `docs/superpowers/specs/2026-12-11-monitoring-aptika-refactoring-design.md`, and removes the unimplemented v2 spec bloat and broken anchors.

- [ ] **Step 2: Run complete end-to-end local verification gate (All 3 Subprojects)**

Run:
```powershell
npx tsc --noEmit
npm run lint
npm run build
node --test tests/*.test.mjs
Push-Location backend; npx prisma validate --schema prisma/schema.prisma; npm test; Pop-Location
Push-Location wa-bot-riset; npm test; Pop-Location
```
Expected: **Every single command exits `0` with 0 test failures and 0 lint warnings.**

- [ ] **Step 3: Commit**

```powershell
git add .github/workflows/ci.yml README.md backend/README.md wa-bot-riset/README.md docs/
git commit -m "docs(ci): add GitHub Actions CI workflow and sync docs with refactored architecture"
```
