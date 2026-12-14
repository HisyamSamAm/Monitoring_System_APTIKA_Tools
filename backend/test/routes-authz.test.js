const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");
const jwt = require("jsonwebtoken");

process.env.VERCEL = "1";

const { createApp } = require("../src/app");
const prisma = require("../src/shared/db/prisma");

const TEST_SECRET = "test-jwt-secret-must-be-long-enough-32-chars";

function signAs(roleKey, extras = {}) {
  return jwt.sign(
    { id: 1, email: `${roleKey}@jabar.id`, roleId: 1, role: roleKey.toUpperCase(), roleKey, departmentId: null, opdCode: null, ...extras },
    TEST_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
}

async function callApi(app, { method = "GET", path, token, headers = {}, body } = {}) {
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, body: json ?? text };
  } finally {
    await new Promise((r) => server.close(r));
  }
}

test("All non-health API endpoints reject unauthenticated requests with 401", async (t) => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = TEST_SECRET;
  t.after(() => { process.env.JWT_SECRET = prevSecret; });

  const app = createApp({ startWorkers: false });
  const routes = [
    ["GET", "/api/applications"],
    ["GET", "/api/applications/status-bot"],
    ["POST", "/api/applications"],
    ["DELETE", "/api/applications/1"],
    ["GET", "/api/incidents"],
    ["PUT", "/api/incidents/1/status"],
    ["GET", "/api/users"],
    ["POST", "/api/users"],
    ["GET", "/api/roles"],
    ["GET", "/api/notifications"],
    ["PATCH", "/api/notifications/1/read"],
  ];

  for (const [method, path] of routes) {
    const res = await callApi(app, { method, path, body: method === "GET" ? undefined : {} });
    assert.equal(res.status, 401, `Expected 401 for ${method} ${path}, got ${res.status}`);
  }
});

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

test("Executive (PIMPINAN) is read-only and Admin OPD is isolated to own departmentId", async (t) => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = TEST_SECRET;
  t.after(() => { process.env.JWT_SECRET = prevSecret; });

  stubPrismaModel(t, "application", {
    findUnique: async ({ where }) => ({
      id: where.id,
      name: "Portal Diskominfo",
      url: "https://diskominfo.jabarprov.go.id",
      departmentId: 2,
    }),
  });
  stubPrismaModel(t, "incident", {
    findUnique: async ({ where }) => ({
      id: where.id,
      applicationId: 10,
      status: "open",
      timeline: [],
      application: { id: 10, departmentId: 2 },
    }),
  });

  const app = createApp({ startWorkers: false });
  const execToken = signAs("executive");
  const disdikAdmin = signAs("admin_opd", { departmentId: 1, opdCode: "disdik" });

  assert.equal((await callApi(app, { method: "POST", path: "/api/applications", token: execToken, body: { name: "X", url: "https://jabarprov.go.id" } })).status, 403);
  assert.equal((await callApi(app, { method: "DELETE", path: "/api/applications/1", token: execToken })).status, 403);
  assert.equal((await callApi(app, { method: "PUT", path: "/api/incidents/1/status", token: execToken, body: { status: "resolved" } })).status, 403);

  // Admin OPD (dept 1) cannot mutate dept 2 app or incident
  assert.equal((await callApi(app, { method: "PUT", path: "/api/applications/10", token: disdikAdmin, body: { name: "Tamper" } })).status, 403);
  assert.equal((await callApi(app, { method: "PUT", path: "/api/incidents/5/status", token: disdikAdmin, body: { status: "resolved" } })).status, 403);
  assert.equal((await callApi(app, { method: "DELETE", path: "/api/applications/10", token: disdikAdmin })).status, 403);
});

test("PUT /api/incidents/:id/status parses Int ID, rejects NaN ID with 400, and sets resolvedAt", async (t) => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = TEST_SECRET;
  t.after(() => { process.env.JWT_SECRET = prevSecret; });

  let capturedWhere = null;
  let capturedData = null;
  stubPrismaModel(t, "incident", {
    findUnique: async ({ where }) => ({
      id: where.id,
      applicationId: 10,
      status: "open",
      timeline: [],
      createdAt: new Date(Date.now() - 600_000),
      application: { id: 10, departmentId: 1 },
    }),
    update: async ({ where, data }) => {
      capturedWhere = where;
      capturedData = data;
      return { id: where.id, ...data };
    },
  });

  const app = createApp({ startWorkers: false });
  const adminToken = signAs("super_admin");

  const badId = await callApi(app, { method: "PUT", path: "/api/incidents/abc/status", token: adminToken, body: { status: "resolved" } });
  assert.equal(badId.status, 400);

  const ok = await callApi(app, { method: "PUT", path: "/api/incidents/42/status", token: adminToken, body: { status: "resolved", note: "Selesai" } });
  assert.equal(ok.status, 200);
  assert.strictEqual(capturedWhere.id, 42);
  assert.ok(capturedData.resolvedAt instanceof Date);
});

test("POST /api/applications resolves departmentCode cleanly and blocks SSRF URLs", async (t) => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = TEST_SECRET;
  t.after(() => { process.env.JWT_SECRET = prevSecret; });

  let createdData = null;
  stubPrismaModel(t, "department", {
    findFirst: async () => ({ id: 7, code: "disdik", name: "Dinas Pendidikan" }),
  });
  stubPrismaModel(t, "application", {
    create: async ({ data }) => {
      createdData = data;
      return { id: 99, ...data };
    },
  });

  const app = createApp({ startWorkers: false });
  const adminToken = signAs("super_admin");

  const ssrf = await callApi(app, {
    method: "POST",
    path: "/api/applications",
    token: adminToken,
    body: { name: "Internal", url: "http://127.0.0.1:3001/", departmentCode: "disdik" },
  });
  assert.equal(ssrf.status, 400);

  const ok = await callApi(app, {
    method: "POST",
    path: "/api/applications",
    token: adminToken,
    body: { name: "Portal Disdik", url: "https://disdik.jabarprov.go.id", departmentCode: "disdik" },
  });
  assert.equal(ok.status, 201);
  assert.equal(createdData.departmentId, 7);
});

test("Users and Roles endpoints require super_admin, reject missing password, and support PATCH /api/users/:id", async (t) => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = TEST_SECRET;
  t.after(() => { process.env.JWT_SECRET = prevSecret; });

  stubPrismaModel(t, "role", {
    findMany: async () => [
      { id: 1, name: "ADMIN", description: "Super Admin", _count: { users: 1 } },
    ],
  });
  stubPrismaModel(t, "user", {
    update: async ({ where, data }) => ({
      id: where.id,
      name: data.name || "User",
      email: "u@jabar.id",
      isActive: data.isActive ?? true,
      role: { id: 1, name: "ADMIN" },
      department: null,
    }),
  });

  const app = createApp({ startWorkers: false });
  const adminToken = signAs("super_admin");
  const opToken = signAs("operator");

  assert.equal((await callApi(app, { path: "/api/roles", token: opToken })).status, 403);
  const roles = await callApi(app, { path: "/api/roles", token: adminToken });
  assert.equal(roles.status, 200);
  assert.equal(roles.body.length, 1);

  const noPass = await callApi(app, {
    method: "POST",
    path: "/api/users",
    token: adminToken,
    body: { name: "No Pass", email: "nopass@jabar.id", role: "operator" },
  });
  assert.equal(noPass.status, 400);

  const patched = await callApi(app, {
    method: "PATCH",
    path: "/api/users/5",
    token: adminToken,
    body: { isActive: false },
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.isActive, false);
});
