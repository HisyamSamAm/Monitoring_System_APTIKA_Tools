# Phase 1: Foundation, Git Consolidation, Database & Security Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task, applying `/ponytail` (`full` mode) discipline: smallest complete diff, zero speculative wrappers, deletion beats addition. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unify diverged Git branches into `master`, remove unused Redis/BullMQ bloat and leaked/stale artifacts, migrate PostgreSQL schema with 7 performance indexes and refactoring columns, and enforce end-to-end authentication, 4-role RBAC, SSRF protection, CORS, and XSS sanitization across backend and frontend.

**Architecture:** Consolidate `origin/master` (`2d9934e`) and `deploy/railway-backend` (`155e901`) onto one clean `master` branch, drop dead BullMQ/Redis and native `bcrypt` duplicates, evolve the Prisma schema non-destructively in `schema=aptika` (compatible with local PG 18 `schema=public`), and enforce server-side JWT + 4-role RBAC + OPD scoping backed by a single frontend `lib/api-client.ts` and shared `<AuthGuard>` covering `/` and `/opd/[id]`.

**Tech Stack:** Node.js 22+ LTS, Express 5, Prisma 6, PostgreSQL 18 / Supabase Free, `bcryptjs`, `jsonwebtoken`, `helmet`, `express-rate-limit`, `express-validator`, Next.js 14.2.35+, Node built-in `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-11-monitoring-aptika-refactoring-design.md`

## Global Constraints

- Development and verification run locally on Windows (`Node.js 22+/26 LTS`, `PostgreSQL 18`, PowerShell) before any cloud deployment.
- Every dependency and architectural decision must fit Free-Tier quotas (Supabase Free 500 MB DB + 1 GB Storage, Vercel Hobby 100 GB bandwidth, 0 required Upstash Redis commands, <= 512 MB backend RAM).
- Follow `/ponytail` (`full`): never cut trust-boundary validation, auth/RBAC, SSRF/XSS protection, or data-loss prevention; tag intentional single-instance limits with `// shortcut: <limit>, <when to upgrade>`.
- Zero existing feature loss (all 15 UI surfaces, backend APIs, workers, and WA bot integration contracts preserved or repaired).
- Never commit `.env` secrets, hardcoded passwords (`admin123`), or hardcoded personal phone numbers.

## Review Focus

1. **Non-destructive backfill of `Screenshot.applicationId` on live data:** Existing `screenshots` rows whose parent `monitoring_logs` were already deleted must not abort migration; orphan rows without a resolvable `application_id` are pruned cleanly before `SET NOT NULL` (pinned in Task 3).
2. **Legacy role & password compatibility during cutover:** Existing `OPERATOR_OPD` users in Supabase must map cleanly to `ADMIN_OPD` (`admin_opd`), existing `$2b$` hashes produced by native `bcrypt` must still verify under `bcryptjs`, and `PIMPINAN` must strictly receive `403` on all mutations (pinned in Tasks 3 & 4).
3. **DNS-rebinding & IPv6/IPv4-mapped SSRF inputs:** URLs such as `http://127.0.0.1`, `http://[::1]`, `http://[::ffff:127.0.0.1]`, `http://169.254.169.254`, `file:///etc/passwd`, and `http://service.railway.internal` must be rejected by `assertSafeTargetUrl` unless `ALLOW_PRIVATE_TARGETS=true` (pinned in Task 5).
4. **Cross-OPD mutation isolation for `ADMIN_OPD`:** An `ADMIN_OPD` belonging to `disdik` must be able to read all OPDs but receive `403` when attempting `PUT /api/applications/:id`, `DELETE /api/applications/:id`, or `PUT /api/incidents/:id/status` on a `diskominfo` resource (pinned in Task 6).
5. **Client token expiry & XSS payloads in PDF/Excel/CSV export:** Expired or tampered `sessionStorage` tokens on `/` and `/opd/[id]` must trigger logout to login screen via `GET /api/auth/me`, and `<script>alert(1)</script>` or `=CMD|'/C calc'!A0` in department/file names must render inert in export output (pinned in Tasks 7 & 8).

---

## File Structure

- **Cleanup & Config:**
  - Modify: `.gitignore` (restore tracking of `docs/audit-handover.md`, `docs/setup-lokal.md`, `docs/deployment-env.md`; ignore `storage/screenshots/`)
  - Delete: `backend-integration.patch`, `wa-bot-lama` (gitlink), `Dockerfile` (broken root Node 18 file), `backend/prisma/migrations_old_backup/`, `backend/monitor.js`, `backend/src/queues/` (dead BullMQ/Redis directory)
  - Modify: `package.json` (remove unused `playwright`, pin `"next": "^14.2.35"`), `backend/package.json` (remove `bcrypt`, `bullmq`, `ioredis`, `node-cron`, `redis-memory-server`; add `helmet`, `express-rate-limit`), `backend/.env.example` (sanitize password, document all required vars)
- **Database & CLI Scripts:**
  - Modify: `backend/prisma/schema.prisma`, `backend/prisma/seed.js` (production guard + `bcryptjs` only + remove hardcoded prod password)
  - Create: `backend/prisma/migrations/<timestamp>_refactor_foundation/migration.sql`
  - Create: `backend/scripts/bootstrap-admin.js` (idempotent 4-role + Super Admin env-driven CLI)
  - Create: `backend/scripts/reconcile-production.js` (`--dry-run` / `--reset-summaries` cleanup CLI)
- **Backend Security & Core API:**
  - Create: `backend/src/security/urlGuard.js` (scheme + private/internal IP SSRF validator)
  - Modify: `backend/src/health/readiness.js` (database-only readiness; optional Redis ping removed)
  - Modify: `backend/src/middlewares/auth.js` (remove `'secret_key_default'`, pin `HS256`, require `Bearer ` prefix, attach canonical user claims)
  - Modify: `backend/src/middlewares/rbac.js` (check `req.user.roleKey` / `roleId` + `requireDepartmentScope`)
  - Modify: `backend/src/controllers/auth.controller.js` (`bcryptjs`, full JWT payload with `roleId`/`roleKey`/`opdCode`, add `GET /api/auth/me`, lock `/register` to `ADMIN`)
  - Modify: `backend/src/app.js` (`helmet`, `CORS_ORIGIN`, `express-rate-limit`, centralized error handler hiding raw Prisma errors, mount protected routes, remove duplicate worker startup)
  - Modify: `backend/src/server.js` (remove dead `/api/screenshot` & idle Chromium, merge `deploy/railway-backend` singleton fixes)
  - Modify: `backend/src/routes/application.routes.js`, `backend/src/controllers/application.controller.js`, `backend/src/routes/incidentRoutes.js`, `backend/src/controllers/incidentController.js`, `backend/src/routes/user.routes.js`, `backend/src/routes/notification.routes.js`
  - Modify: `backend/api/index.js` (fix default `prisma` export & readiness contract)
- **Frontend Shared Auth, API Client & Security:**
  - Create: `lib/api-client.ts` (single `apiFetch` helper reading `sessionStorage` token, checking `res.ok`, emitting logout on `401`)
  - Create: `components/auth/AuthGuard.tsx` (verifies session via `GET /api/auth/me` for both `/` and `/opd/[id]`)
  - Modify: `lib/auth-context.tsx` (fix `PIMPINAN` → `executive`, map 4 canonical roles, populate `opdCode`, remove insecure `switchUser`)
  - Modify: `app/layout.tsx` (wrap app with `AuthProvider`), `app/page.tsx`, `app/opd/[id]/page.tsx` (use `AuthGuard` & `apiFetch`, remove `localhost:3001`)
  - Modify: `components/auth/LoginModal.tsx` (remove hardcoded `"admin123"`), `components/reports/ExportReportView.tsx` (replace `document.write` XSS with safe DOM/escaped template + CSV formula guard), `next.config.mjs` (add HTTP security headers)

---

### Task 1: Consolidate Git Branches, Clean Dead Artifacts & Slim Dependencies

**Files:**
- Modify: `.gitignore`, `package.json`, `backend/package.json`, `backend/.env.example`, `backend/src/health/readiness.js`, `backend/src/server.js`, `backend/api/index.js`
- Delete: `backend-integration.patch`, `wa-bot-lama`, `Dockerfile`, `backend/monitor.js`, `backend/src/queues/`, `backend/prisma/migrations_old_backup/`
- Test: `backend/test/health.test.js`

**Interfaces:**
- Consumes: `DATABASE_URL` env var, `backend/src/db/prisma.js` default export (`prisma`)
- Produces: `createReadinessCheck({ prisma }) -> async () => { database: "ok" | "error" }` (no required Redis dependency), clean unified `master` branch containing all 5 commits from `deploy/railway-backend` (`155e901`) and `origin/master` (`2d9934e`)

- [ ] **Step 1: Create backup tag & consolidate branches into local `master`**

Run in PowerShell at `d:\monitoring-magang`:
```powershell
git branch backup/pre-refactor-master
git checkout -- public/screenshots
git stash push -u -m "pre-refactor-local-edits" -- backend/src/health/readiness.js backend/src/server.js backend/test/health.test.js .gitignore
git pull --ff-only origin master
git merge --no-ff deploy/railway-backend -m "merge: integrate deploy/railway-backend fixes into master"
```
Expected: `master` contains `2d9934e` and `155e901` with zero merge conflicts (resolve `readiness.js`/`server.js` using `deploy/railway-backend` as base).

- [ ] **Step 2: Write failing readiness test confirming DB-only readiness without Redis**

Update `backend/test/health.test.js` so `GET /api/health/ready` asserts:
- Returns HTTP `200` and `{ status: "ok", dependencies: { database: "ok" } }` when `prisma.$queryRawUnsafe("SELECT 1")` resolves (no Redis client/URL required).
- Returns HTTP `503` and `{ status: "error", dependencies: { database: "error" } }` when `prisma.$queryRawUnsafe` throws synchronously or rejects.
- Also add a test importing `backend/api/index.js` and invoking `GET /api/health/live` to prove the Vercel entrypoint no longer crashes on `{ prisma }` destructuring.

- [ ] **Step 3: Run test to verify it fails**

Run: `Push-Location backend; npm test -- --test-name-pattern="health"; Pop-Location`
Expected: FAIL because `createReadinessCheck` still requires Redis and returns `503` without `REDIS_URL`.

- [ ] **Step 4: Remove dead artifacts, unused Redis/BullMQ/native-bcrypt dependencies, and simplify readiness**

1. Delete `backend-integration.patch`, `git rm -f wa-bot-lama`, `Dockerfile`, `backend/monitor.js`, `backend/src/queues/`, `backend/prisma/migrations_old_backup/`.
2. Update `.gitignore`: remove `setup-lokal.md` and `audit-handover.md`; add `storage/screenshots/`, `public/screenshots/*.tmp`, and `tsconfig.tsbuildinfo`.
3. Update root `package.json`: remove `"playwright"`, set `"next": "^14.2.35"`.
4. Update `backend/package.json`: remove `bcrypt`, `bullmq`, `ioredis`, `node-cron`, `redis-memory-server`; add `helmet` and `express-rate-limit`. Add `// shortcut: in-process scheduler & rate limiter for single-instance free tier; revisit if multi-node scaling needed` in `backend/src/server.js`.
5. Simplify `backend/src/health/readiness.js` to check `prisma.$queryRawUnsafe("SELECT 1")` only (removing `ioredis`), update `backend/src/app.js` ready check (`dependencies.database === "ok"`), and fix `backend/api/index.js` to import default `prisma = require("../src/db/prisma")` with `createReadinessCheck({ prisma })`.
6. Sanitize `backend/.env.example` (placeholder DB credentials, add `JWT_SECRET`, `CORS_ORIGIN`, `SCREENSHOTS_ENABLED`, `SCREENSHOTS_DIR`, `SCREENSHOT_RETENTION_DAYS`, `LOG_RETENTION_HOURS`, `STORAGE_PROVIDER`, `WA_ALERTS_ENABLED`, `WA_BOT_URL`, `WA_BOT_API_KEY`).
7. Run `npm install` in root and `backend/` to refresh lockfiles cleanly.

- [ ] **Step 5: Run tests to verify pass**

Run: `Push-Location backend; npm test; Pop-Location; npx tsc --noEmit`
Expected: All backend tests PASS, `tsc` exits `0`.

- [ ] **Step 6: Commit**

```powershell
git add -A
git commit -m "chore: consolidate branches, remove unused Redis/BullMQ bloat, and simplify DB readiness"
```

---

### Task 2: Database Schema Evolution, 7 Performance Indexes & Non-Destructive Backfill Migration

**Files:**
- Modify: `backend/prisma/schema.prisma`
- Create: `backend/prisma/migrations/<timestamp>_refactor_foundation/migration.sql`
- Test: `backend/test/schema.test.js`

**Interfaces:**
- Produces Prisma models & fields consumed by Phases 1–3:
  - `User`: add `isActive Boolean @default(true) @map("is_active")`, `lastLoginAt DateTime? @map("last_login_at")`
  - `Application`: keep `intervalSeconds Int @default(300)` & `expectedKeyword String?`; add `acceptedStatuses String[] @default([]) @map("accepted_statuses")`, `followRedirects Boolean @default(true) @map("follow_redirects")`, `slaTargetPercent Decimal @default(99.50) @db.Decimal(5, 2) @map("sla_target_percent")`, `lastCheckedAt DateTime? @map("last_checked_at")`, `lastLatencyMs Int? @map("last_latency_ms")`, `lastStatusCode Int? @map("last_status_code")`, `lastCheckReason String? @map("last_check_reason") @db.Text`, `isWafProtected Boolean @default(false) @map("is_waf_protected")`
  - `Screenshot`: add `applicationId Int @map("application_id")`, `storageProvider String @default("local") @map("storage_provider") @db.VarChar(20)`; make `monitoringLogId BigInt?` with `onDelete: SetNull`; add relation `application Application @relation(fields: [applicationId], references: [id], onDelete: Cascade)`
  - `UptimeDailySummary`: add `maxResponseMs Int? @map("max_response_ms")`, `p95ResponseMs Int? @map("p95_response_ms")`
  - New model `SystemSetting`: `key String @id @db.VarChar(100)`, `value String @db.Text`, `updatedAt DateTime @updatedAt @map("updated_at")`
  - Indexes:
    1. `applications(is_active, last_checked_at)` & `applications(department_id)`
    2. `monitoring_logs(checked_at)`
    3. `monitoring_logs(application_id, checked_at DESC)`
    4. `screenshots(created_at)` & `screenshots(application_id, created_at DESC)` & `screenshots(monitoring_log_id)`
    5. `incidents(application_id, status)` & `incidents(created_at DESC)`
    6. `notifications(is_read, created_at DESC)` & `notifications(incident_id)`
    7. `audit_logs(created_at DESC)`

- [ ] **Step 1: Write failing schema test asserting all new models, fields, and indexes**

Extend `backend/test/schema.test.js` to verify `prisma validate` exits `0` AND assert that `schema.prisma` contains `model SystemSetting`, `slaTargetPercent`, `acceptedStatuses`, `followRedirects`, `maxResponseMs`, `p95ResponseMs`, `Screenshot.applicationId` with `onDelete: SetNull` on `monitoringLog`, and all `@@index` declarations.

- [ ] **Step 2: Run test to verify it fails**

Run: `Push-Location backend; npm test -- --test-name-pattern="Prisma schema"; Pop-Location`
Expected: FAIL because new fields, `SystemSetting`, and indexes do not exist yet.

- [ ] **Step 3: Update `schema.prisma` and craft non-destructive backfill migration SQL**

Update `backend/prisma/schema.prisma` and create migration SQL that:
1. Adds columns with safe defaults (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS`).
2. Adds `screenshots.application_id` nullable first, executes `UPDATE screenshots s SET application_id = l.application_id FROM monitoring_logs l WHERE s.monitoring_log_id = l.id`, deletes unrecoverable orphan rows `WHERE application_id IS NULL`, sets `NOT NULL`, and alters `monitoring_log_id` FK to `ON DELETE SET NULL`.
3. Upserts the 4 canonical roles (`ADMIN`, `ADMIN_OPD`, `OPERATOR`, `PIMPINAN`) and migrates any existing `OPERATOR_OPD` role name to `ADMIN_OPD` cleanly without breaking `users.role_id` FKs.
4. Creates `system_settings` with defaults (`screenshot_retention_days='14'`, `log_retention_hours='72'`, `default_interval_seconds='300'`, `default_sla_target='99.50'`).
5. Creates all 7 index groups.

- [ ] **Step 4: Generate client, run migration locally, and verify tests pass**

Run:
```powershell
Push-Location backend
npm run prisma:generate
npm exec -- prisma migrate deploy
npm test -- --test-name-pattern="Prisma schema"
Pop-Location
```
Expected: Migration applies cleanly on local PostgreSQL 18 and schema tests PASS.

- [ ] **Step 5: Commit**

```powershell
git add backend/prisma/schema.prisma backend/prisma/migrations backend/test/schema.test.js
git commit -m "feat(db): add performance indexes, decoupled screenshots, SLA/rollup fields, and SystemSetting"
```

---

### Task 3: Idempotent Admin Bootstrap CLI, Safe Seed Guard & Production Reconciliation CLI

**Files:**
- Create: `backend/scripts/bootstrap-admin.js`
- Create: `backend/scripts/reconcile-production.js`
- Modify: `backend/prisma/seed.js`
- Test: `backend/test/scripts.test.js`

**Interfaces:**
- Produces:
  - `bootstrapAdmin({ prisma, env }) -> Promise<{ rolesUpserted: number, adminEmail: string }>` (rejects missing/short `< 10` char `ADMIN_PASSWORD`; never deletes existing data; hashes with `bcryptjs`)
  - `reconcileProduction({ prisma, dryRun, resetSummaries }) -> Promise<{ deactivatedUrls: string[], resolvedStaleIncidents: number, summariesCleared: number }>`

- [ ] **Step 1: Write failing tests for `bootstrapAdmin`, `seed.js` prod guard, and `reconcileProduction`**

In `backend/test/scripts.test.js`, test with mocked Prisma:
- `bootstrapAdmin` rejects passwords `< 10` chars without writing to DB.
- `bootstrapAdmin` upserts all 4 canonical roles and upserts admin with a `bcryptjs` hash (`$2a$`/`$2b$`), idempotent across 2 calls.
- `reconcileProduction({ dryRun: true })` detects malformed URLs (private IP `10.200.26.24`, concatenated `https://play.google.com/...https://apps.apple.com/...`, typo `jabaprprov.go.id`) without mutating DB; with `dryRun: false` deactivates them and resolves stale incidents only when app is currently `ONLINE`.

- [ ] **Step 2: Run test to verify it fails**

Run: `Push-Location backend; npm test -- --test-name-pattern="scripts"; Pop-Location`
Expected: FAIL (`MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `bootstrap-admin.js`, `reconcile-production.js`, and guard `seed.js`**

- Implement both scripts exporting testable functions + `if (require.main === module)` CLI runners.
- In `backend/prisma/seed.js`, add top-of-file guard throwing if `process.env.NODE_ENV === "production"`, replace hardcoded `'admin123'` with `process.env.SEED_ADMIN_PASSWORD` (required env var), and ensure `seed.js` upserts the 4 canonical roles.

- [ ] **Step 4: Run tests to verify pass**

Run: `Push-Location backend; npm test -- --test-name-pattern="scripts"; Pop-Location`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add backend/scripts backend/prisma/seed.js backend/test/scripts.test.js
git commit -m "feat(db): add non-destructive bootstrap-admin and production reconciliation CLIs"
```

---

### Task 4: Fix JWT Auth, Canonical 4-Role RBAC & OPD Scope Middleware

**Files:**
- Modify: `backend/src/middlewares/auth.js`
- Modify: `backend/src/middlewares/rbac.js`
- Modify: `backend/src/controllers/auth.controller.js`
- Modify: `backend/src/routes/auth.routes.js`
- Test: `backend/test/auth.test.js`

**Interfaces:**
- Produces:
  - `normalizeRoleKey(roleName: string) -> "super_admin" | "admin_opd" | "operator" | "executive"` (maps `ADMIN`→`super_admin`, `ADMIN_OPD`/`OPERATOR_OPD`→`admin_opd`, `OPERATOR`→`operator`, `PIMPINAN`/`EXECUTIVE`→`executive`)
  - `authenticateToken(req, res, next)`: verifies `Authorization: Bearer <token>` with `process.env.JWT_SECRET` (throws/500 if unset — NO `'secret_key_default'` fallback) and `{ algorithms: ['HS256'] }`; sets `req.user = { id, email, roleId, role, roleKey, departmentId, opdCode }`
  - `authorizeRoles(...allowedRoleKeys)`: checks `allowedRoleKeys.includes(req.user.roleKey)`
  - `requireDepartmentScope(getTargetDepartmentId)`: permits `super_admin` (and optionally `operator` when configured); restricts `admin_opd` to `req.user.departmentId === targetDepartmentId` (else `403`)
  - `GET /api/auth/me` (protected by `authenticateToken`): returns fresh non-sensitive user profile including `roleKey`, `departmentId`, `opdCode`
  - `POST /api/auth/register`: protected by `authenticateToken` + `authorizeRoles("super_admin")`

- [ ] **Step 1: Write failing tests in `backend/test/auth.test.js`**

Assert:
- Missing/invalid `Bearer ` prefix or token signed with `'secret_key_default'` returns `401`/`403`.
- Missing `process.env.JWT_SECRET` refuses to verify tokens (never falls back to `'secret_key_default'`).
- Login verifies existing `$2b$` hashes via `bcryptjs`, updates `lastLoginAt`, rejects inactive users (`isActive: false` → `403`), and returns JWT + user object containing `roleId`, `roleKey`, `departmentId`, `opdCode`.
- `normalizeRoleKey("PIMPINAN") === "executive"` and `normalizeRoleKey("OPERATOR_OPD") === "admin_opd"`.
- `GET /api/auth/me` returns `200` with valid token and `401` without.
- `POST /api/auth/register` returns `401` unauthenticated and `403` for non-`super_admin`.
- `requireDepartmentScope` denies `admin_opd` (`departmentId: 2`) mutating `departmentId: 5` (`403`) and allows matching `departmentId: 2` (`200`).

- [ ] **Step 2: Run test to verify it fails**

Run: `Push-Location backend; npm test -- --test-name-pattern="auth"; Pop-Location`
Expected: FAIL.

- [ ] **Step 3: Implement auth & RBAC fixes**

Switch `auth.controller.js` and `user.routes.js` from `bcrypt` to `bcryptjs`; update `auth.js`, `rbac.js`, `auth.controller.js`, and `auth.routes.js` per the Interfaces block above.

- [ ] **Step 4: Run tests to verify pass**

Run: `Push-Location backend; npm test -- --test-name-pattern="auth"; Pop-Location`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add backend/src/middlewares backend/src/controllers/auth.controller.js backend/src/routes/auth.routes.js backend/test/auth.test.js
git commit -m "fix(security): enforce strict JWT verification, 4-role RBAC, OPD scope, and /api/auth/me"
```

---

### Task 5: SSRF URL Guard, Security Headers, CORS, Rate Limiting & Error Sanitization

**Files:**
- Create: `backend/src/security/urlGuard.js`
- Modify: `backend/src/app.js`
- Test: `backend/test/security.test.js`

**Interfaces:**
- Produces:
  - `assertSafeTargetUrl(rawUrl: string, { allowPrivate?: boolean, dnsLookup?: fn }) -> Promise<URL>`: validates `http:`/`https:` scheme only, rejects `localhost`, `.local`, `.internal`, `.railway.internal`, IPv4 private/loopback/link-local (`127/8`, `10/8`, `172.16/12`, `192.168/16`, `169.254/16`, `0/8`), IPv6 loopback/ULA/link-local (`::1`, `fc00::/7`, `fe80::/10`), and IPv4-mapped IPv6 (`::ffff:127.0.0.1`).
  - `buildCorsOptions(env)`: parses comma-separated `CORS_ORIGIN` (in dev defaults to `http://localhost:3000,http://127.0.0.1:3000`; in production requires explicit `CORS_ORIGIN`).

- [ ] **Step 1: Write failing tests in `backend/test/security.test.js`**

Assert:
- `assertSafeTargetUrl` rejects `file:///etc/passwd`, `http://127.0.0.1:3001`, `http://[::1]/`, `http://[::ffff:127.0.0.1]/`, `http://169.254.169.254/latest/meta-data/`, `http://wa-bot.railway.internal:3005`, and domains resolving via mocked `dnsLookup` to `10.0.3.13`.
- `assertSafeTargetUrl` accepts `https://jabarprov.go.id` (public IP) and permits `http://127.0.0.1:3000` only when `allowPrivate: true`.
- `createApp()` sets `helmet` security headers, omits `X-Powered-By`, rejects disallowed CORS origins, rate-limits `/api/auth/login`, and returns generic JSON `{ error: "internal_error", message: "Terjadi kesalahan internal server." }` on unhandled errors (never leaking Prisma stack/table names).

- [ ] **Step 2: Run test to verify it fails**

Run: `Push-Location backend; npm test -- --test-name-pattern="security"; Pop-Location`
Expected: FAIL.

- [ ] **Step 3: Implement `urlGuard.js` and harden `app.js`**

Create `backend/src/security/urlGuard.js` using Node's built-in `dns.promises.lookup` and `net.isIP`. Wire `helmet()`, `cors(buildCorsOptions(process.env))`, `express-rate-limit` on `/api/auth/login` (e.g., 15 req / 15 min) and `/api/screenshot` (10 req / min), and centralized error middleware in `backend/src/app.js`.

- [ ] **Step 4: Run tests to verify pass**

Run: `Push-Location backend; npm test -- --test-name-pattern="security"; Pop-Location`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add backend/src/security/urlGuard.js backend/src/app.js backend/test/security.test.js
git commit -m "feat(security): add SSRF URL guard, helmet, strict CORS, rate limiting, and error sanitization"
```

---

### Task 6: Protect All Backend Routes & Fix Broken Controllers (`applications`, `incidents`, `users`, `roles`, `notifications`)

**Files:**
- Modify: `backend/src/routes/application.routes.js`, `backend/src/controllers/application.controller.js`
- Modify: `backend/src/routes/incidentRoutes.js`, `backend/src/controllers/incidentController.js`
- Modify: `backend/src/routes/user.routes.js`
- Modify: `backend/src/routes/notification.routes.js`
- Modify: `backend/src/app.js` (mount `/api/roles` or expose in `user.routes.js`)
- Test: `backend/test/routes-authz.test.js`

**Interfaces:**
- Consumes: `authenticateToken`, `authorizeRoles`, `requireDepartmentScope`, `assertSafeTargetUrl`
- Produces:
  - Protected routes matrix:
    - `GET /api/applications/status-bot`: requires `x-bot-api-key === process.env.WA_BOT_API_KEY` (timing-safe) OR `authenticateToken`
    - `GET /api/applications`, `GET /api/incidents`, `GET /api/incidents/:id`, `GET /api/notifications`: `authenticateToken` (all 4 roles)
    - `POST /api/applications`, `PUT /api/applications/:id`: `authenticateToken` + `authorizeRoles("super_admin", "admin_opd", "operator")` + `requireDepartmentScope` for `admin_opd` + `assertSafeTargetUrl(url)` + resolves `departmentCode` OR `departmentId` cleanly
    - `DELETE /api/applications/:id`: `authenticateToken` + `authorizeRoles("super_admin")`
    - `POST /api/incidents`, `PUT /api/incidents/:id/status`: `authenticateToken` + `authorizeRoles("super_admin", "admin_opd", "operator")` + `requireDepartmentScope` for `admin_opd` + parses `Number.parseInt(req.params.id, 10)` + sets `resolvedAt` when resolved
    - `PATCH /api/notifications/:id/read`: `authenticateToken` + `authorizeRoles("super_admin", "admin_opd", "operator")`
    - `GET /api/users`, `POST /api/users`, `PATCH /api/users/:id`, `GET /api/roles`: `authenticateToken` + `authorizeRoles("super_admin")` (removes `'admin123'` default password; requires password >= 8 chars on create; supports `isActive` toggle & role/OPD update)
    - `GET /api/screenshot`: `authenticateToken` + `assertSafeTargetUrl(url)` + `screenshotsEnabled` check
  - Also fixes: duplicate `createIncident` in `incidentController.js`, `notification.routes.js` reading `n.incident.application?.name` instead of nonexistent `appName`, `user.routes.js` mapping canonical `roleKey` & `isActive`.

- [ ] **Step 1: Write failing authorization & contract tests in `backend/test/routes-authz.test.js`**

Assert:
- Every protected endpoint returns `401` without token.
- `executive` (`PIMPINAN`) receives `403` on `POST/PUT/DELETE /api/applications`, `PUT /api/incidents/:id/status`, `POST /api/users`.
- `admin_opd` (`departmentId: 1`) gets `403` mutating an app/incident in `departmentId: 2` and `200` on `departmentId: 1`.
- `PUT /api/incidents/42/status` parses integer `42`, returns `400` on `PUT /api/incidents/abc/status`, and populates `resolvedAt` on `status: "resolved"`.
- `POST /api/applications` with `{ name, url, departmentCode: "disdik" }` attaches to `disdik` department (never silently picks first department) and rejects SSRF URL `http://127.0.0.1`.
- `POST /api/users` rejects missing password (`400`) instead of defaulting to `'admin123'`; `PATCH /api/users/:id` and `GET /api/roles` return `200` for `super_admin`.

- [ ] **Step 2: Run test to verify it fails**

Run: `Push-Location backend; npm test -- --test-name-pattern="routes-authz"; Pop-Location`
Expected: FAIL.

- [ ] **Step 3: Refactor routes and controllers with auth, RBAC, validation & bug fixes**

Apply changes across `application.routes.js`, `application.controller.js`, `incidentRoutes.js`, `incidentController.js`, `user.routes.js`, `notification.routes.js`, and `app.js`. Remove raw `error.message` leaks from all responses (delegate unexpected errors to `next(err)`).

- [ ] **Step 4: Run full backend test suite**

Run: `Push-Location backend; npm test; Pop-Location`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```powershell
git add backend/src backend/test/routes-authz.test.js
git commit -m "fix(api): enforce auth/RBAC/validation across all routes and fix broken user/incident/app contracts"
```

---

### Task 7: Unify Frontend API Client, Fix Token Storage & Guard `/` + `/opd/[id]`

**Files:**
- Create: `lib/api-client.ts`
- Create: `components/auth/AuthGuard.tsx`
- Modify: `lib/auth-context.tsx`, `app/layout.tsx`, `app/page.tsx`, `app/opd/[id]/page.tsx`, `components/auth/LoginModal.tsx`, `lib/data/users.ts`, `components/dashboard/AddApplicationModal.tsx`, `components/dashboard/MonitoringSidebar.tsx`, `components/dashboard/IncidentTable.tsx`, `components/incidents/IncidentManagementView.tsx`, `components/notifications/NotificationsView.tsx`
- Test: `tests/auth-and-api-client.test.mjs`

**Interfaces:**
- Produces:
  - `getAuthToken() / setAuthSession(token, user) / clearAuthSession()` (single `sessionStorage` source of truth — removes ALL `localStorage.getItem("token")` reads)
  - `apiFetch<T>(path: string, init?: RequestInit): Promise<T>` (prepends `API_URL`, attaches `Authorization: Bearer <token>`, checks `res.ok`, triggers `clearAuthSession` + `auth:expired` event on `401`)
  - `mapRoleKey(raw: string): UserRole` (`"PIMPINAN"` → `"executive"`, `"OPERATOR_OPD"`/`"ADMIN_OPD"` → `"admin_opd"`, `"ADMIN"` → `"super_admin"`, `"OPERATOR"` → `"operator"`)
  - `<AuthGuard>` verifying session against `GET /api/auth/me` on mount for both `/` and `/opd/[id]`

- [ ] **Step 1: Write failing unit test `tests/auth-and-api-client.test.mjs`**

Test `mapRoleKey` (specifically proving `"PIMPINAN"` returns `"executive"` with `canEditIncidents === false` and `"ADMIN_OPD"`/`"OPERATOR_OPD"` returns `"admin_opd"` with OPD-scoped edit only) and `apiFetch` (attaches `Bearer` token from session storage, throws on non-2xx, clears session on `401`).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/auth-and-api-client.test.mjs`
Expected: FAIL (`MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `lib/api-client.ts`, `AuthGuard.tsx`, and migrate callers**

1. Create `lib/api-client.ts` and `components/auth/AuthGuard.tsx`.
2. Update `lib/auth-context.tsx`: export pure `mapRoleKey`, use `GET /api/auth/me` to verify session, remove insecure `switchUser`, populate `opdCode` from API response.
3. Wrap root layout or `/` and `/opd/[id]` in `<AuthProvider>` + `<AuthGuard>`.
4. Replace every `localStorage.getItem("token")` and every hardcoded `http://localhost:3001` (`app/opd/[id]/page.tsx:75`, `AddApplicationModal.tsx:34,60`) with `apiFetch(...)`.
5. Remove public self-registration mode from `app/page.tsx` login screen and remove hardcoded `"admin123"` from `components/auth/LoginModal.tsx:127`.
6. Gate Delete/Add buttons in `UptimeList.tsx` using `useAuth()` (`canManageApps` / `isSuperAdmin`).

- [ ] **Step 4: Run verification**

Run: `node --test tests/auth-and-api-client.test.mjs; npx tsc --noEmit; npm run lint`
Expected: All tests PASS, `tsc` exit `0`, `lint` exit `0`.

- [ ] **Step 5: Commit**

```powershell
git add lib app components tests/auth-and-api-client.test.mjs
git commit -m "fix(frontend): unify sessionStorage API client, enforce AuthGuard on all routes, and fix PIMPINAN RBAC"
```

---

### Task 8: Close Export XSS / CSV Injection & Add Next.js Security Headers

**Files:**
- Create: `lib/export-sanitizer.ts`
- Modify: `components/reports/ExportReportView.tsx`, `next.config.mjs`
- Test: `tests/export-sanitizer.test.mjs`

**Interfaces:**
- Produces:
  - `escapeHtml(value: string): string` (escapes `&`, `<`, `>`, `"`, `'`)
  - `sanitizeCsvCell(value: unknown): string` (prefixes leading `=`, `+`, `-`, `@`, `\t`, `\r` with `'`, wraps/escapes quotes)

- [ ] **Step 1: Write failing test `tests/export-sanitizer.test.mjs`**

Assert:
- `escapeHtml('<script>alert("xss")</script>')` returns `&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;`.
- `sanitizeCsvCell('=CMD|\'/C calc\'!A0')` neutralizes formula execution (`"'=CMD|..."`).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/export-sanitizer.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Implement `lib/export-sanitizer.ts`, fix `ExportReportView.tsx` & configure `next.config.mjs`**

- Replace raw string interpolation inside `ExportReportView.tsx` print/Excel/CSV generation with `escapeHtml` / `sanitizeCsvCell`, remove inline `<script>` inside `document.write` (use `window.print()` via print window load callback or safe Blob URL with `noopener,noreferrer`), and call `URL.revokeObjectURL()` after download.
- Add security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`) in `next.config.mjs`.

- [ ] **Step 4: Run full Phase 1 verification gate**

Run:
```powershell
node --test tests/auth-and-api-client.test.mjs tests/export-sanitizer.test.mjs tests/screenshot-archive.test.mjs
npx tsc --noEmit
npm run lint
npm run build
Push-Location backend; npm test; npx prisma validate --schema prisma/schema.prisma; Pop-Location
```
Expected: Every command exits `0`.

- [ ] **Step 5: Commit**

```powershell
git add lib/export-sanitizer.ts components/reports/ExportReportView.tsx next.config.mjs tests/export-sanitizer.test.mjs
git commit -m "fix(security): eliminate export XSS/CSV injection and add Next.js security headers"
```
