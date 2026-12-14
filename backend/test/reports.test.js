const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-reports-32-chars!!";
process.env.SCREENSHOT_SIGNING_SECRET =
  process.env.SCREENSHOT_SIGNING_SECRET || "test-screenshot-secret-32-chars!";

const prisma = require("../src/shared/db/prisma");
const { createApp } = require("../src/app");

function stubModel(t, modelName, fake) {
  const original = prisma[modelName];
  Object.defineProperty(prisma, modelName, {
    value: fake,
    configurable: true,
    writable: true,
  });
  t.after(() => {
    Object.defineProperty(prisma, modelName, {
      value: original,
      configurable: true,
      writable: true,
    });
  });
}

async function startServer(t) {
  const app = createApp({ startWorkers: false });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

function makeToken(roleKey = "super_admin", departmentId = null) {
  return jwt.sign(
    {
      id: 1,
      email: "tester@jabarprov.go.id",
      role: roleKey === "super_admin" ? "ADMIN" : roleKey.toUpperCase(),
      roleKey,
      departmentId,
    },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
}

test("reports: calculateSlaMetrics handles unmeasured, compliant, at_risk, and breached accurately", () => {
  const { calculateSlaMetrics } = require("../src/modules/reports/reports.service");

  assert.deepEqual(
    calculateSlaMetrics({ totalChecks: 0, successfulChecks: 0, slaTargetPercent: 99.5 }),
    {
      uptimePercent: null,
      slaTargetPercent: 99.5,
      slaDeltaPercent: null,
      slaStatus: "unmeasured",
    }
  );

  assert.deepEqual(
    calculateSlaMetrics({ totalChecks: 1000, successfulChecks: 997, slaTargetPercent: 99.5 }),
    {
      uptimePercent: 99.7,
      slaTargetPercent: 99.5,
      slaDeltaPercent: 0.2,
      slaStatus: "compliant",
    }
  );

  assert.deepEqual(
    calculateSlaMetrics({ totalChecks: 1000, successfulChecks: 992, slaTargetPercent: 99.5 }),
    {
      uptimePercent: 99.2,
      slaTargetPercent: 99.5,
      slaDeltaPercent: -0.3,
      slaStatus: "at_risk",
    }
  );

  assert.deepEqual(
    calculateSlaMetrics({ totalChecks: 1000, successfulChecks: 985, slaTargetPercent: 99.5 }),
    {
      uptimePercent: 98.5,
      slaTargetPercent: 99.5,
      slaDeltaPercent: -1,
      slaStatus: "breached",
    }
  );
});

test("reports: GET /api/reports/uptime excludes unmeasured & MAINTENANCE from lowestUptime, matches OPD case-insensitively, and has ZERO totalDowntime", async (t) => {
  const now = new Date();
  stubModel(t, "application", {
    findMany: async () => [
      {
        id: 1,
        name: "Portal Disdik",
        url: "https://disdik.jabarprov.go.id",
        status: "ONLINE",
        slaTargetPercent: 99.5,
        isWafProtected: false,
        lastCheckedAt: now,
        department: { id: 10, code: "disdik", name: "Dinas Pendidikan" },
      },
      {
        id: 2,
        name: "App Baru Belum Dicek",
        url: "https://baru.jabarprov.go.id",
        status: "ONLINE",
        slaTargetPercent: 99.5,
        isWafProtected: false,
        lastCheckedAt: null,
        department: { id: 10, code: "disdik", name: "Dinas Pendidikan" },
      },
      {
        id: 3,
        name: "App Maintenance",
        url: "https://maint.jabarprov.go.id",
        status: "MAINTENANCE",
        slaTargetPercent: 99.5,
        isWafProtected: false,
        lastCheckedAt: now,
        department: { id: 10, code: "disdik", name: "Dinas Pendidikan" },
      },
      {
        id: 4,
        name: "Portal Diskominfo",
        url: "https://diskominfo.jabarprov.go.id",
        status: "ONLINE",
        slaTargetPercent: 99.5,
        isWafProtected: true,
        lastCheckedAt: now,
        department: { id: 20, code: "diskominfo", name: "Diskominfo Jabar" },
      },
    ],
  });

  stubModel(t, "uptimeDailySummary", {
    findMany: async () => [
      { applicationId: 1, date: now, totalChecks: 200, successfulChecks: 196, uptimePercentage: 98, avgResponseMs: 180, maxResponseMs: 420, p95ResponseMs: 310 },
      { applicationId: 3, date: now, totalChecks: 100, successfulChecks: 50, uptimePercentage: 50, avgResponseMs: 250, maxResponseMs: 600, p95ResponseMs: 500 },
      { applicationId: 4, date: now, totalChecks: 200, successfulChecks: 200, uptimePercentage: 100, avgResponseMs: 120, maxResponseMs: 200, p95ResponseMs: 180 },
    ],
  });

  stubModel(t, "incident", {
    findMany: async () => [{ id: 10, applicationId: 1, createdAt: now, status: "resolved" }],
  });

  const baseUrl = await startServer(t);
  const token = makeToken("operator");

  const res = await fetch(`${baseUrl}/api/reports/uptime?days=30&opd=DISDIK`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(res.status, 200);
  const body = await res.json();

  // Case-insensitive OPD filter returns only disdik apps (3 apps)
  assert.equal(body.items.length, 3);
  // lowestUptime excludes unmeasured (id 2) and MAINTENANCE (id 3), so lowest is id 1 (98.00%), NOT 0.00% or 50.00%
  assert.equal(body.summary.lowestUptime.appId, 1);
  assert.equal(body.summary.lowestUptime.uptimePercent, 98);
  assert.equal(body.summary.lowestUptime.successfulChecks, 196);
  assert.equal(body.summary.lowestUptime.totalChecks, 200);

  // Unmeasured app has uptimePercent: null and slaStatus: "unmeasured"
  const unmeasured = body.items.find((i) => i.id === 2);
  assert.equal(unmeasured.uptimePercent, null);
  assert.equal(unmeasured.slaStatus, "unmeasured");

  // ZERO totalDowntime anywhere in JSON response
  const rawJson = JSON.stringify(body);
  assert.equal(/totalDowntime|downtimeMinutes|downtimeHours/i.test(rawJson), false);
});

test("reports: GET /api/reports/response-time?range=7d returns real avgMs, maxMs, p95Ms from uptime_daily_summaries", async (t) => {
  const today = new Date();
  stubModel(t, "application", {
    findMany: async () => [
      {
        id: 1,
        name: "Portal Disdik",
        url: "https://disdik.jabarprov.go.id",
        status: "ONLINE",
        lastLatencyMs: 150,
        department: { id: 10, code: "disdik", name: "Dinas Pendidikan" },
      },
    ],
  });
  stubModel(t, "uptimeDailySummary", {
    findMany: async () => [
      {
        applicationId: 1,
        date: today,
        totalChecks: 50,
        successfulChecks: 50,
        uptimePercentage: 100,
        avgResponseMs: 145,
        maxResponseMs: 520,
        p95ResponseMs: 390,
      },
    ],
  });

  const baseUrl = await startServer(t);
  const token = makeToken("executive");
  const res = await fetch(`${baseUrl}/api/reports/response-time?range=7d`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.range, "7d");
  assert.equal(body.apps.length, 1);
  assert.equal(body.apps[0].avgMs, 145);
  assert.equal(body.apps[0].maxMs, 520);
  assert.equal(body.apps[0].p95Ms, 390);
});

test("reports: GET /api/audit-logs returns 403 for operator/executive and 200 for super_admin", async (t) => {
  stubModel(t, "auditLog", {
    findMany: async () => [
      {
        id: 1,
        action: "UPDATE_RETENTION",
        target: "SystemSetting",
        details: { screenshotRetentionDays: 14 },
        createdAt: new Date(),
        user: { id: 1, name: "Super Admin", email: "admin@jabarprov.go.id", role: { name: "ADMIN" } },
      },
    ],
  });

  const baseUrl = await startServer(t);

  const opRes = await fetch(`${baseUrl}/api/audit-logs`, {
    headers: { Authorization: `Bearer ${makeToken("operator")}` },
  });
  assert.equal(opRes.status, 403);

  const execRes = await fetch(`${baseUrl}/api/audit-logs`, {
    headers: { Authorization: `Bearer ${makeToken("executive")}` },
  });
  assert.equal(execRes.status, 403);

  const adminRes = await fetch(`${baseUrl}/api/audit-logs`, {
    headers: { Authorization: `Bearer ${makeToken("super_admin")}` },
  });
  assert.equal(adminRes.status, 200);
  const data = await adminRes.json();
  assert.equal(data.length, 1);
  assert.equal(data[0].action, "UPDATE_RETENTION");
});

test("getResponseTimeReport(24h) aggregates in PostgreSQL via UTC-safe $queryRaw and preserves chronological order across midnight", async () => {
  let capturedSql = "";
  let findManyCalled = false;
  const fakeDb = {
    application: {
      findMany: async () => [
        {
          id: 1,
          name: "Portal",
          url: "https://jabarprov.go.id",
          status: "ONLINE",
          lastLatencyMs: 210,
          department: { code: "diskominfo", name: "Diskominfo" },
        },
      ],
    },
    monitoringLog: {
      findMany: async () => {
        findManyCalled = true;
        return [];
      },
    },
    $queryRaw: async (strings) => {
      capturedSql = Array.isArray(strings) ? strings.join("?") : String(strings);
      return [
        { application_id: 1, bucket_key: "2026-12-14 23:00", hour_label: "23:00", avg_ms: 180, max_ms: 420, p95_ms: 390 },
        { application_id: 1, bucket_key: "2026-12-15 00:00", hour_label: "00:00", avg_ms: 150, max_ms: 310, p95_ms: 280 },
        { application_id: 1, bucket_key: "2026-12-15 23:00", hour_label: "23:00", avg_ms: 220, max_ms: 500, p95_ms: 450 },
      ];
    },
  };
  const { getResponseTimeReport } = require("../src/modules/reports/reports.service");
  const res = await getResponseTimeReport({ range: "24h" }, fakeDb);
  assert.match(capturedSql, /AT TIME ZONE 'UTC'/i);
  assert.match(capturedSql, /bucket_key/i);
  assert.equal(findManyCalled, false);
  assert.deepEqual(
    res.timeline.map((t) => [t.bucketKey, t.label, t.p95Ms]),
    [
      ["2026-12-14 23:00", "23:00", 390],
      ["2026-12-15 00:00", "00:00", 280],
      ["2026-12-15 23:00", "23:00", 450],
    ]
  );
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
        {
          id: 1,
          name: "App A",
          url: "https://a.go.id",
          status: "ONLINE",
          slaTargetPercent: null,
          department: { code: "diskominfo", name: "Diskominfo" },
        },
      ],
    },
    uptimeDailySummary: {
      findMany: async () => [{ applicationId: 1, totalChecks: 1000, successfulChecks: 997 }],
    },
    incident: { findMany: async () => [] },
  };
  const { getUptimeReport } = require("../src/modules/reports/reports.service");
  const res = await getUptimeReport({ days: 30 }, fakeDb);
  assert.equal(res.slaPolicy.defaultTargetPercent, 99.9);
  assert.equal(res.items[0].slaTargetPercent, 99.9);
  assert.equal(res.items[0].slaStatus, "at_risk");
});
