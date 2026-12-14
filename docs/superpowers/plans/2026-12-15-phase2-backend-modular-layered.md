# Phase 2: Backend Modular Layered Migration (`src/modules/`) & SQL/WIB Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Memindahkan seluruh 9 domain API tersisa ke pola seragam **Pragmatic Modular Layered** (`routes -> controller -> service [+ validator]`), memindahkan agregasi Response Time 24 jam ke SQL PostgreSQL, menyambungkan `system_settings` default ke `applications` & `reports`, memperbaiki bug WIB & RBAC `roles`, menambah `GET /api/departments` + `?opd=`, serta merampingkan `app.js` hingga `< 90` baris tanpa meninggalkan file lama di `src/routes/` atau `src/controllers/`.

**Architecture:** Setiap folder di `backend/src/modules/<domain>/` memisahkan 3 peran secara tegas: `*.routes.js` (routing + middleware auth/RBAC), `*.controller.js` (parsing HTTP req/res + meneruskan error ke `next`), dan `*.service.js` (seluruh aturan bisnis, query Prisma, dan `recordAuditLog`). Semua endpoint lama dipertahankan 100% kompatibel.

**Tech Stack:** Node.js `>= 20`, Express `5.1`, Prisma `6.16`, PostgreSQL (`PERCENTILE_CONT` SQL), `node:test`.

**Spec:** [2026-12-15-architecture-clean-code-refactoring-design.md](../specs/2026-12-15-architecture-clean-code-refactoring-design.md)

## Global Constraints

- Prasyarat: Phase 1 telah selesai (`src/config/`, `src/shared/`, `src/modules/audit/`, `src/modules/settings/` sudah tersedia dan seluruh test Phase 1 hijau).
- **Zero Breaking API Changes:** Semua path eksisting (`/api/auth`, `/api/users`, `/api/roles`, `/api/notifications`, `/api/applications`, `/api/applications/status-bot`, `/api/incidents`, `/api/screenshot`, `/api/screenshots/:id/file`, `/api/settings`, `/api/reports/*`, `/api/audit-logs`, `/api/integrations/*`, `/api/health/*`) wajib tetap aktif; tambah alias `/api/status-events` dan endpoint baru `GET /api/departments`.
- **Dilarang ada query Prisma di file `*.routes.js` atau `*.controller.js`:** Bahkan callback `requireDepartmentScope` wajib memanggil helper dari `*.service.js`.
- `backend/prisma/schema.prisma` tidak dimodifikasi; **0 dependency baru**.

## Review Focus

- **Response Time 24h tidak boleh memuat baris mentah ke RAM:** `getResponseTimeReport({ range: "24h" })` wajib memanggil query agregasi SQL `db.$queryRaw` dan tidak boleh memanggil `db.monitoringLog.findMany` (diuji di Task 4).
- **Disruption monthly trend lintas pergantian bulan UTC vs WIB:** Kejadian pada `2026-04-30T18:30:00Z` (1 Mei 01:30 WIB) wajib masuk bucket `"2026-05"` / `"Mei 2026"`, bukan April (diuji di Task 4).
- **`defaultIntervalSeconds` & `defaultSlaTarget` dari DB `system_settings` benar-benar dipakai:** Aplikasi baru tanpa `intervalSeconds` memakai nilai `system_settings`, dan laporan SLA untuk app tanpa target memakai `defaultSlaTarget` dari `system_settings` (diuji di Task 2 & Task 4).
- **Filter `?opd=<code>` case-insensitive pada `GET /api/applications` & `GET /api/departments`:** Query `?opd=DISKOMINFO` memfilter di level Prisma query, bukan menarik semua 325 aplikasi (diuji di Task 2).
- **Notifikasi memakai WIB eksplisit & `targetUrl: "/status"`:** Stempel waktu notifikasi selalu `Asia/Jakarta` meski host server berada di `UTC` (diuji di Task 3).

---

### Task 1: Migrasi `modules/auth/` & `modules/users/` (termasuk `/api/roles` + `scopeDescription`)

**Files:**
- Create: `backend/src/modules/auth/auth.service.js`
- Create: `backend/src/modules/auth/auth.controller.js`
- Create: `backend/src/modules/auth/auth.routes.js`
- Create: `backend/src/modules/users/users.service.js`
- Create: `backend/src/modules/users/users.controller.js`
- Create: `backend/src/modules/users/users.routes.js`
- Create: `backend/src/modules/users/roles.routes.js`
- Delete: `backend/src/routes/auth.routes.js`, `backend/src/controllers/auth.controller.js`, `backend/src/routes/user.routes.js`, `backend/src/routes/role.routes.js`
- Modify: `backend/src/app.js` (mount `/api/auth`, `/api/users`, `/api/roles` dari `modules/`)
- Test: `backend/test/usersAndRoles.test.js`

**Interfaces:**
- Consumes: `shared/db/prisma.js`, `shared/middlewares/{auth,rbac}.js`, `shared/utils/{id,time}.js`, `modules/audit/audit.service.js`
- Produces:
  - `auth.service.js`: `loginUser({ email, password }, db = prisma) -> Promise<{ token, user }>`, `getCurrentUser(userId, db = prisma) -> Promise<FormattedProfile>`
  - `users.service.js`: `listUsers(db = prisma)`, `createUser(payload, actorId, db = prisma)`, `updateUser(id, payload, actorId, db = prisma)`, `listRoles(db = prisma)` (setiap role menyertakan `scopeDescription` string agar cocok dengan `UserRoleView`)

- [ ] **Step 1: Write the failing test `backend/test/usersAndRoles.test.js`**

```js
const assert = require("node:assert/strict");
const test = require("node:test");

const { listRoles, createUser } = require("../src/modules/users/users.service");

test("listRoles includes non-empty scopeDescription and permissions for every role", async () => {
  const fakeDb = {
    role: {
      findMany: async () => [
        { id: 1, name: "ADMIN", description: "Super Admin APTIKA", _count: { users: 2 } },
        { id: 2, name: "ADMIN_OPD", description: "Admin OPD", _count: { users: 5 } },
        { id: 3, name: "PIMPINAN", description: "Eksekutif", _count: { users: 1 } },
      ],
    },
  };
  const roles = await listRoles(fakeDb);
  assert.equal(roles.length, 3);
  for (const r of roles) {
    assert.equal(typeof r.scopeDescription, "string");
    assert.equal(r.scopeDescription.length > 0, true);
    assert.equal(Array.isArray(r.permissions), true);
  }
});

test("createUser rejects passwords shorter than 8 chars with status 400", async () => {
  await assert.rejects(
    () => createUser({ name: "Budi", email: "budi@jabarprov.go.id", password: "123", role: "operator" }, 1, {}),
    (err) => err.status === 400
  );
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test backend/test/usersAndRoles.test.js`
Expected: FAIL (`Cannot find module '../src/modules/users/users.service'`).

- [ ] **Step 3: Implement `modules/auth/` and `modules/users/`, update `app.js`, and remove legacy auth/user/role files**

- Pindahkan seluruh logika login/me dari `auth.controller.js` ke `auth.service.js` + `auth.controller.js` + `auth.routes.js`.
- Pindahkan logika `user.routes.js` & `role.routes.js` ke `users.service.js` (gunakan `formatWibDateTime` dari `shared/utils/time.js` dan `parseIntId` dari `shared/utils/id.js`, tambahkan `SCOPE_DESCRIPTION_BY_ROLE` pada `listRoles`), `users.controller.js`, `users.routes.js`, dan `roles.routes.js`.
- Perbarui mount di `app.js` dan hapus 4 file lama.

- [ ] **Step 4: Run all backend tests to verify everything passes**

Run: `npm --prefix backend test`
Expected: PASS — `auth.test.js`, `usersAndRoles.test.js`, dan seluruh test lain hijau.

- [ ] **Step 5: Commit**

```bash
git add backend/src backend/test/usersAndRoles.test.js
git commit -m "refactor(backend): migrate auth, users, and roles into src/modules with scopeDescription"
```

---

### Task 2: Tambah `modules/departments/` & Migrasi `modules/applications/` (Wire `defaultIntervalSeconds` + `?opd=` Filter)

**Files:**
- Create: `backend/src/modules/departments/departments.service.js`
- Create: `backend/src/modules/departments/departments.controller.js`
- Create: `backend/src/modules/departments/departments.routes.js`
- Create: `backend/src/modules/applications/applications.validator.js`
- Create: `backend/src/modules/applications/applications.service.js`
- Create: `backend/src/modules/applications/applications.controller.js`
- Create: `backend/src/modules/applications/applications.routes.js`
- Delete: `backend/src/routes/application.routes.js`, `backend/src/controllers/application.controller.js`
- Modify: `backend/src/app.js` (mount `/api/departments` dan `/api/applications`)
- Test: `backend/test/applicationsAndDepartments.test.js`

**Interfaces:**
- Consumes: `shared/db/prisma.js`, `shared/security/urlGuard.js`, `shared/storage/screenshotStorage.js`, `shared/utils/{id,time}.js`, `modules/audit/audit.service.js`, `modules/settings/settings.service.js` (`getSettings`)
- Produces:
  - `departments.service.js`: `listDepartments(db = prisma) -> Promise<Array<{ id: number, code: string, name: string, appCount: number }>>`
  - `applications.validator.js`: `parseMonitoringConfig(body, { isCreate, defaultIntervalSeconds }) -> { error?: string, ...config }`
  - `applications.service.js`:
    - `getApplicationDepartmentId(appId, db = prisma) -> Promise<number | null>` (dipakai middleware `requireDepartmentScope` di routes!)
    - `listBotApplications(db = prisma)` (untuk `GET /api/applications/status-bot`)
    - `listApplications({ opdCode } = {}, db = prisma)` (jika `opdCode` terisi, filter Prisma `where: { department: { code: { equals: opdCode, mode: "insensitive" } } }` dan batasi query `uptimeDailySummary` + `screenshot` hanya ke `applicationId: { in: appIds }`)
    - `createApplication(body, user, db = prisma)` (memanggil `settingsService.getSettings(db)` untuk `defaultIntervalSeconds` bila `body.intervalSeconds === undefined`)
    - `updateApplication(id, body, user, db = prisma)`
    - `deleteApplication(id, user, db = prisma)`

- [ ] **Step 1: Write the failing test `backend/test/applicationsAndDepartments.test.js`**

```js
const assert = require("node:assert/strict");
const test = require("node:test");

const { listDepartments } = require("../src/modules/departments/departments.service");
const { listApplications, createApplication } = require("../src/modules/applications/applications.service");

test("listDepartments returns sorted lightweight OPD options with app counts", async () => {
  const fakeDb = {
    department: {
      findMany: async () => [
        { id: 2, code: "disdik", name: "Dinas Pendidikan", _count: { applications: 12 } },
        { id: 1, code: "diskominfo", name: "Dinas Komunikasi", _count: { applications: 20 } },
      ],
    },
  };
  const list = await listDepartments(fakeDb);
  assert.deepEqual(list, [
    { id: 2, code: "disdik", name: "Dinas Pendidikan", appCount: 12 },
    { id: 1, code: "diskominfo", name: "Dinas Komunikasi", appCount: 20 },
  ]);
});

test("listApplications pushes ?opd filter down to Prisma where clause", async () => {
  let capturedWhere = null;
  const fakeDb = {
    application: {
      findMany: async ({ where }) => {
        capturedWhere = where;
        return [{ id: 10, name: "Portal Jabar", department: { code: "diskominfo", name: "Diskominfo" } }];
      },
    },
    uptimeDailySummary: { findMany: async () => [] },
    screenshot: { findMany: async () => [] },
  };
  const apps = await listApplications({ opdCode: "DISKOMINFO" }, fakeDb);
  assert.equal(apps.length, 1);
  assert.deepEqual(capturedWhere, {
    department: { code: { equals: "diskominfo", mode: "insensitive" } },
  });
});

test("createApplication uses defaultIntervalSeconds from system_settings when omitted", async () => {
  let createdData = null;
  const fakeDb = {
    systemSetting: {
      findMany: async () => [{ key: "default_interval_seconds", value: "120" }],
    },
    department: {
      findFirst: async () => ({ id: 5, code: "diskominfo", name: "Diskominfo" }),
    },
    application: {
      create: async ({ data }) => {
        createdData = data;
        return { id: 99, ...data };
      },
    },
    auditLog: { create: async () => null },
  };
  await createApplication(
    { name: "Tes App", url: "https://jabarprov.go.id", departmentCode: "diskominfo" },
    { id: 1, roleKey: "super_admin" },
    fakeDb
  );
  assert.equal(createdData.intervalSeconds, 120);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test backend/test/applicationsAndDepartments.test.js`
Expected: FAIL (`Cannot find module '../src/modules/departments/departments.service'`).

- [ ] **Step 3: Implement `modules/departments/` and `modules/applications/`, mount in `app.js`, and remove legacy files**

- Implementasikan `departments.{service,controller,routes}.js` dan `applications.{validator,service,controller,routes}.js` sesuai blok **Interfaces**.
- Pastikan `GET /api/applications` membaca `req.query.opd` dan meneruskannya ke `listApplications({ opdCode })`.
- Pastikan `applications.routes.js` tidak mengimpor `prisma` langsung (pakai `applicationsService.getApplicationDepartmentId`).
- Mount `/api/departments` dan `/api/applications` di `app.js`, lalu hapus `src/routes/application.routes.js` & `src/controllers/application.controller.js`.

- [ ] **Step 4: Run all backend tests to verify everything passes**

Run: `npm --prefix backend test`
Expected: PASS — seluruh test lama + `applicationsAndDepartments.test.js` hijau.

- [ ] **Step 5: Commit**

```bash
git add backend/src backend/test/applicationsAndDepartments.test.js
git commit -m "refactor(backend): add departments module and migrate applications module with DB-backed defaults"
```

---

### Task 3: Migrasi `modules/status-events/` & `modules/notifications/` (WIB Fix + Alias `/api/status-events`)

**Files:**
- Create: `backend/src/modules/status-events/statusEvents.service.js`
- Create: `backend/src/modules/status-events/statusEvents.controller.js`
- Create: `backend/src/modules/status-events/statusEvents.routes.js`
- Create: `backend/src/modules/notifications/notifications.service.js`
- Create: `backend/src/modules/notifications/notifications.controller.js`
- Create: `backend/src/modules/notifications/notifications.routes.js`
- Delete: `backend/src/routes/incidentRoutes.js`, `backend/src/controllers/incidentController.js`, `backend/src/routes/notification.routes.js`
- Modify: `backend/src/app.js` (mount `statusEventsRoutes` di `/api/incidents` DAN `/api/status-events`, mount `notificationsRoutes` di `/api/notifications`)
- Test: `backend/test/statusEventsAndNotifications.test.js`

**Interfaces:**
- Consumes: `shared/db/prisma.js`, `shared/storage/screenshotStorage.js`, `shared/utils/{id,time}.js`, `modules/audit/audit.service.js`
- Produces:
  - `statusEvents.service.js`: `getEventDepartmentId(eventId, db = prisma)`, `listStatusEvents(db = prisma)`, `getStatusEventById(id, db = prisma)`, `createStatusEvent(payload, user, db = prisma)`, `updateStatusEvent(id, payload, user, db = prisma)`, `formatStatusEventResponse(inc, screenshotUrl)`
  - `notifications.service.js`: `listNotifications(db = prisma)` (timestamp menggunakan `formatWibDateTime(n.createdAt)` dan `targetUrl: "/status"`), `markNotificationRead(idParam, db = prisma)`

- [ ] **Step 1: Write the failing test `backend/test/statusEventsAndNotifications.test.js`**

```js
const assert = require("node:assert/strict");
const test = require("node:test");

const { listNotifications } = require("../src/modules/notifications/notifications.service");
const { formatStatusEventResponse } = require("../src/modules/status-events/statusEvents.service");

test("listNotifications formats timestamps strictly in Asia/Jakarta WIB and points targetUrl to /status", async () => {
  const fakeDb = {
    notification: {
      findMany: async () => [
        {
          id: 1,
          message: "Peringatan: Aplikasi Portal terdeteksi DOWN.",
          isRead: false,
          createdAt: new Date("2026-05-01T00:05:00Z"), // 07:05 WIB
          incident: { severity: "CRITICAL", application: { name: "Portal", department: { code: "diskominfo" } } },
        },
      ],
    },
  };
  const rows = await listNotifications(fakeDb);
  assert.equal(rows.length, 1);
  assert.match(rows[0].timestamp, /07[.:]05.*WIB/);
  assert.equal(rows[0].targetUrl, "/status");
});

test("formatStatusEventResponse normalizes legacy status values into canonical serviceStatus", () => {
  assert.equal(formatStatusEventResponse({ id: 1, status: "active" }).serviceStatus, "INACTIVE");
  assert.equal(formatStatusEventResponse({ id: 2, status: "resolved" }).serviceStatus, "ACTIVE");
  assert.equal(formatStatusEventResponse({ id: 3, status: "Selesai" }).serviceStatus, "ACTIVE");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test backend/test/statusEventsAndNotifications.test.js`
Expected: FAIL (`Cannot find module '../src/modules/notifications/notifications.service'`).

- [ ] **Step 3: Implement `modules/status-events/` and `modules/notifications/`, mount in `app.js`, and remove legacy files**

- Pindahkan seluruh logika `incidentController.js` & `incidentRoutes.js` ke `modules/status-events/` dengan menggunakan `parseIntId` (`shared/utils/id.js`) dan `formatWibTime` + `formatDurationMinutes` (`shared/utils/time.js`).
- Pindahkan `notification.routes.js` ke `modules/notifications/` dengan `formatWibDateTime` (`shared/utils/time.js`) dan `targetUrl: "/status"`.
- Di `app.js`: mount `app.use("/api/incidents", statusEventsRoutes);` dan `app.use("/api/status-events", statusEventsRoutes);` serta `app.use("/api/notifications", notificationsRoutes);`.
- Hapus `incidentRoutes.js`, `incidentController.js`, dan `notification.routes.js`.

- [ ] **Step 4: Run all backend tests to verify everything passes**

Run: `npm --prefix backend test`
Expected: PASS — seluruh test hijau.

- [ ] **Step 5: Commit**

```bash
git add backend/src backend/test/statusEventsAndNotifications.test.js
git commit -m "refactor(backend): migrate status-events and notifications modules with WIB fix"
```

---

### Task 4: Migrasi `modules/reports/` (Response Time 24h SQL `GROUP BY` + WIB Monthly Bucket + DB `defaultSlaTarget`)

**Files:**
- Create: `backend/src/modules/reports/reports.service.js`
- Create: `backend/src/modules/reports/reports.controller.js`
- Create: `backend/src/modules/reports/reports.routes.js`
- Delete: `backend/src/routes/report.routes.js`
- Modify: `backend/src/app.js` (mount `/api/reports` dari `modules/reports/reports.routes`)
- Modify: `backend/test/reports.test.js` (sesuaikan test 24h agar memverifikasi agregasi SQL `$queryRaw`, tambah test WIB monthly bucket dan `defaultSlaTarget` dari `system_settings`)

**Interfaces:**
- Consumes: `shared/db/prisma.js`, `config/constants.js` (`DEFAULT_SLA_TARGET`, `AT_RISK_MARGIN`, `SLA_FORMULA`), `shared/utils/time.js` (`getWibDateKey`, `getWibStartDate`, `getWibMonthKey`), `modules/settings/settings.service.js` (`getSettings`)
- Produces (`reports.service.js`):
  - `calculateSlaMetrics({ totalChecks, successfulChecks, slaTargetPercent, atRiskMarginPercent })`
  - `getUptimeReport({ days, opd, slaStatus, search }, db = prisma)` (membaca `defaultSlaTarget` via `getSettings(db)` dan memfilter `uptimeDailySummary`/`incident` ke ID aplikasi terfilter)
  - `getResponseTimeReport({ range, opd }, db = prisma)` (untuk `range === "24h"`, menjalankan query SQL PostgreSQL lewat `db.$queryRaw` yang mengembalikan agregasi per `(application_id, hour_label)` berupa `{ application_id, hour_label, avg_ms, max_ms, p95_ms }` tanpa menarik baris mentah `monitoring_logs` ke RAM Node.js!)
  - `getDisruptionsReport({ months, opd }, db = prisma)` (mengelompokkan `monthlyTrend` memakai `getWibMonthKey(r.createdAt)` agar 100% bebas bias timezone server UTC)
  - `getStatusTrendReport({ days }, db = prisma)`

- [ ] **Step 1: Add failing assertions in `backend/test/reports.test.js` for SQL 24h aggregation, WIB disruption month boundary, and DB-backed `defaultSlaTarget`**

Tambahkan 3 test case berikut ke `backend/test/reports.test.js`:
```js
test("getResponseTimeReport(24h) aggregates in PostgreSQL via $queryRaw without calling monitoringLog.findMany", async () => {
  let rawQueryCalled = false;
  let findManyCalled = false;
  const fakeDb = {
    application: {
      findMany: async () => [
        { id: 1, name: "Portal", url: "https://jabarprov.go.id", status: "ONLINE", lastLatencyMs: 210, department: { code: "diskominfo", name: "Diskominfo" } },
      ],
    },
    monitoringLog: {
      findMany: async () => {
        findManyCalled = true;
        return [];
      },
    },
    $queryRaw: async () => {
      rawQueryCalled = true;
      return [{ application_id: 1, hour_label: "09:00", avg_ms: 180, max_ms: 420, p95_ms: 390 }];
    },
  };
  const { getResponseTimeReport } = require("../src/modules/reports/reports.service");
  const res = await getResponseTimeReport({ range: "24h" }, fakeDb);
  assert.equal(rawQueryCalled, true);
  assert.equal(findManyCalled, false);
  assert.equal(res.timeline[0].label, "09:00");
  assert.equal(res.timeline[0].p95Ms, 390);
});

test("getDisruptionsReport buckets UTC-evening events into next-day WIB month", async () => {
  const fakeDb = {
    incident: {
      findMany: async () => [
        {
          id: 1,
          status: "open",
          severity: "CRITICAL",
          createdAt: new Date("2026-04-30T18:30:00Z"), // 2026-05-01 01:30 WIB
          application: { name: "SSO", department: { code: "diskominfo", name: "Diskominfo" } },
        },
      ],
    },
  };
  const { getDisruptionsReport } = require("../src/modules/reports/reports.service");
  const res = await getDisruptionsReport({ months: 6 }, fakeDb);
  assert.equal(res.monthlyTrend[0].key, "2026-05");
  assert.equal(res.monthlyTrend[0].month, "Mei 2026");
});

test("getUptimeReport uses defaultSlaTarget from system_settings", async () => {
  const fakeDb = {
    systemSetting: { findMany: async () => [{ key: "default_sla_target", value: "99.90" }] },
    application: {
      findMany: async () => [
        { id: 1, name: "App A", url: "https://a.go.id", status: "ONLINE", slaTargetPercent: null, department: { code: "diskominfo", name: "Diskominfo" } },
      ],
    },
    uptimeDailySummary: { findMany: async () => [{ applicationId: 1, totalChecks: 1000, successfulChecks: 997 }] },
    incident: { findMany: async () => [] },
  };
  const { getUptimeReport } = require("../src/modules/reports/reports.service");
  const res = await getUptimeReport({ days: 30 }, fakeDb);
  assert.equal(res.slaPolicy.defaultTargetPercent, 99.9);
  assert.equal(res.items[0].slaTargetPercent, 99.9);
  assert.equal(res.items[0].slaStatus, "at_risk"); // 99.7% vs 99.9% target
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test backend/test/reports.test.js`
Expected: FAIL (`Cannot find module '../src/modules/reports/reports.service'`).

- [ ] **Step 3: Implement `modules/reports/{reports.service,reports.controller,reports.routes}.js`, update `app.js`, and remove `routes/report.routes.js`**

- Pindahkan seluruh 4 laporan dari `report.routes.js` ke `reports.service.js`:
  - Di `getResponseTimeReport` untuk `range === "24h"`, jalankan query SQL PostgreSQL terparameterisasi melalui `Prisma.sql` / `db.$queryRaw`:
    ```sql
    SELECT
      "application_id",
      TO_CHAR(("checked_at" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jakarta', 'HH24') || ':00' AS "hour_label",
      ROUND(AVG("response_time_ms"))::int AS "avg_ms",
      MAX("response_time_ms")::int AS "max_ms",
      ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY "response_time_ms"))::int AS "p95_ms"
    FROM "monitoring_logs"
    WHERE "checked_at" >= ${since}
      AND "response_time_ms" IS NOT NULL
      AND "response_time_ms" > 0
      AND "application_id" = ANY(${appIds}::int[])
    GROUP BY "application_id", "hour_label"
    ORDER BY "hour_label" ASC
    ```
    Catatan: pastikan `appIds` non-kosong sebelum memanggil `$queryRaw`.
  - Di `getUptimeReport`, ambil `defaultSlaTarget` via `await getSettings(db)` dan filter query `uptimeDailySummary` & `incident` hanya untuk `applicationId: { in: filteredAppIds }` bila filter OPD/search aktif.
  - Di `getDisruptionsReport`, ganti `dt.getFullYear()`/`dt.getMonth()` dengan `getWibMonthKey(r.createdAt)` dari `shared/utils/time.js`.
- Perbarui `app.js`, periksa bila ada test lama di `reports.test.js` yang men-stub `monitoringLog.findMany` untuk 24h -> migrasikan stub-nya ke `$queryRaw`, lalu hapus `backend/src/routes/report.routes.js`.

- [ ] **Step 4: Run all backend tests to verify everything passes**

Run: `npm --prefix backend test`
Expected: PASS — `reports.test.js` dan seluruh test backend hijau.

- [ ] **Step 5: Commit**

```bash
git add backend/src backend/test/reports.test.js
git commit -m "refactor(backend): migrate reports module with PostgreSQL 24h P95 aggregation and WIB bucketing"
```

---

### Task 5: Migrasi `modules/screenshots/` & `modules/integrations/`, Rampingkan `app.js`, & Hapus Folder Lama

**Files:**
- Create: `backend/src/modules/screenshots/screenshots.service.js`
- Create: `backend/src/modules/screenshots/screenshots.controller.js`
- Create: `backend/src/modules/screenshots/screenshots.routes.js`
- Create: `backend/src/modules/integrations/integrations.service.js`
- Create: `backend/src/modules/integrations/integrations.controller.js`
- Create: `backend/src/modules/integrations/integrations.routes.js`
- Delete: `backend/src/routes/screenshot.routes.js`, `backend/src/routes/integrations.routes.js` (dan pastikan direktori kosong `backend/src/routes/` & `backend/src/controllers/` dihapus total!)
- Modify: `backend/src/app.js` (ramping `< 90` baris: hapus handler inline `/api/screenshot`, mount semua 11 modul termasuk `createScreenshotsRouter({ screenshotsEnabled })`)
- Test: `backend/test/screenshotsAndIntegrations.test.js`

**Interfaces:**
- Consumes: `shared/browser/chromiumPool.js`, `shared/storage/screenshotStorage.js`, `shared/security/urlGuard.js`, `shared/notifier/whatsappNotifier.js`, `shared/middlewares/{auth,rbac,rateLimiter}.js`, `shared/utils/sanitize.js`, `modules/audit/audit.service.js`
- Produces:
  - `screenshots.routes.js`: `createScreenshotsRouter({ screenshotsEnabled = true })` menyediakan `GET /api/screenshots/:id/file` (signed HMAC) dan `GET /api/screenshot` (on-demand via `chromiumPool`, protected `screenshotLimiter` + `authenticateToken`)
  - `integrations.service.js`: `testSmtp({ host, port, user, pass })`, `testWebhook({ url })`, `testWhatsApp({ target, targets, message }, actorId, db = prisma)` (menginisialisasi `createWhatsAppNotifier({ prisma })` secara konsisten!), `getWhatsAppConfig()`, `listWhatsAppGroups()`

- [ ] **Step 1: Write the failing test `backend/test/screenshotsAndIntegrations.test.js`**

```js
const assert = require("node:assert/strict");
const test = require("node:test");

const { testSmtp, testWebhook } = require("../src/modules/integrations/integrations.service");
const { getSignedScreenshotFile } = require("../src/modules/screenshots/screenshots.service");

test("integrations.service rejects disallowed SMTP port and internal webhook URLs", async () => {
  const badPort = await testSmtp({ host: "smtp.example.com", port: 22 });
  assert.equal(badPort.status, 400);
  assert.equal(badPort.body.success, false);

  const badWebhook = await testWebhook({ url: "http://127.0.0.1:8080/hook" });
  assert.equal(badWebhook.status, 400);
  assert.equal(badWebhook.body.success, false);
});

test("getSignedScreenshotFile rejects non-numeric IDs with 400", async () => {
  await assert.rejects(
    () => getSignedScreenshotFile({ rawId: "../etc", exp: "9999999999", sig: "abc" }),
    (err) => err.status === 400
  );
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test backend/test/screenshotsAndIntegrations.test.js`
Expected: FAIL (`Cannot find module '../src/modules/integrations/integrations.service'`).

- [ ] **Step 3: Implement `modules/screenshots/` & `modules/integrations/`, slim `app.js`, and delete legacy `src/routes/` & `src/controllers/`**

- Implementasikan `screenshots.{service,controller,routes}.js` (gunakan `chromiumPool.captureUrl(targetUrl, { failFastIfBusy: true })` dan `createScreenshotStorage().save(...)` agar path confinement terpusat di satu tempat!).
- Implementasikan `integrations.{service,controller,routes}.js` (oper `{ prisma }` ke `createWhatsAppNotifier({ prisma })`).
- Rampingkan `backend/src/app.js` agar hanya mengimpor `buildCorsOptions` (`config/env.js`), `createLoginLimiter` (`shared/middlewares/rateLimiter.js`), dan ke-11 router modul + `/api/health/live` + `/api/health/ready` + 404 + error handler (`< 90` baris).
- Hapus `backend/src/routes/` dan `backend/src/controllers/` sepenuhnya.

- [ ] **Step 4: Run full backend test suite and verify directory cleanliness**

Run: `npm --prefix backend test`
Expected: PASS — seluruh test backend 100% hijau; `backend/src/routes` & `backend/src/controllers` sudah tidak ada; `backend/src/app.js` `< 90` baris.

- [ ] **Step 5: Commit**

```bash
git add backend/src backend/test/screenshotsAndIntegrations.test.js
git commit -m "refactor(backend): complete modular layered migration and slim app.js"
```
