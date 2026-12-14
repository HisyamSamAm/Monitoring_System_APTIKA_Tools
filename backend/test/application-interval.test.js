const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");
const jwt = require("jsonwebtoken");

process.env.VERCEL = "1";

const { createApp } = require("../src/app");
const prisma = require("../src/shared/db/prisma");

const TEST_SECRET = "test-jwt-secret-must-be-long-enough-32-chars";

function stubPrismaModel(t, modelName, fakeDelegate) {
  const prevDesc = Object.getOwnPropertyDescriptor(prisma, modelName);
  Object.defineProperty(prisma, modelName, {
    configurable: true,
    enumerable: true,
    writable: true,
    value: fakeDelegate,
  });
  t.after(() => {
    if (prevDesc) Object.defineProperty(prisma, modelName, prevDesc);
    else delete prisma[modelName];
  });
}

async function callApi(app, { method = "GET", path, token, body } = {}) {
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  } finally {
    await new Promise((r) => server.close(r));
  }
}

test("POST and PUT /api/applications validate intervalSeconds (30-86400), slaTargetPercent, and MAINTENANCE toggle", async (t) => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = TEST_SECRET;
  t.after(() => { process.env.JWT_SECRET = prevSecret; });

  let lastCreated = null;
  let lastUpdated = null;
  stubPrismaModel(t, "department", {
    findFirst: async () => ({ id: 3, code: "disdik", name: "Disdik" }),
  });
  stubPrismaModel(t, "application", {
    findUnique: async () => ({ id: 10, departmentId: 3 }),
    create: async ({ data }) => { lastCreated = data; return { id: 10, ...data }; },
    update: async ({ where, data }) => { lastUpdated = data; return { id: where.id, ...data }; },
  });

  const app = createApp({ startWorkers: false });
  const token = jwt.sign(
    { id: 1, email: "admin@jabar.id", roleId: 1, role: "ADMIN", roleKey: "super_admin", departmentId: null, opdCode: null },
    TEST_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );

  // Too low (< 30) and too high (> 86400) rejected
  assert.equal((await callApi(app, {
    method: "POST", path: "/api/applications", token,
    body: { name: "App A", url: "https://a.jabarprov.go.id", departmentCode: "disdik", intervalSeconds: 10 },
  })).status, 400);

  assert.equal((await callApi(app, {
    method: "POST", path: "/api/applications", token,
    body: { name: "App A", url: "https://a.jabarprov.go.id", departmentCode: "disdik", intervalSeconds: 100000 },
  })).status, 400);

  // Valid custom intervalSeconds = 45
  const created = await callApi(app, {
    method: "POST", path: "/api/applications", token,
    body: {
      name: "App A",
      url: "https://a.jabarprov.go.id",
      departmentCode: "disdik",
      intervalSeconds: 45,
      slaTargetPercent: 99.9,
      expectedKeyword: "Jabar",
      followRedirects: false,
      acceptedStatuses: ["401", "403"],
    },
  });
  assert.equal(created.status, 201);
  assert.equal(lastCreated.intervalSeconds, 45);
  assert.equal(lastCreated.slaTargetPercent, 99.9);
  assert.equal(lastCreated.expectedKeyword, "Jabar");
  assert.equal(lastCreated.followRedirects, false);
  assert.deepEqual(lastCreated.acceptedStatuses, ["401", "403"]);

  // Update interval & MAINTENANCE status
  const updated = await callApi(app, {
    method: "PUT", path: "/api/applications/10", token,
    body: { intervalSeconds: 60, status: "MAINTENANCE" },
  });
  assert.equal(updated.status, 200);
  assert.equal(lastUpdated.intervalSeconds, 60);
  assert.equal(lastUpdated.status, "MAINTENANCE");
});
