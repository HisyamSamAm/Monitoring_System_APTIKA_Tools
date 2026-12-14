const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

process.env.VERCEL = "1";

const { normalizeRoleKey, authenticateToken } = require("../src/shared/middlewares/auth");
const { authorizeRoles, requireDepartmentScope } = require("../src/shared/middlewares/rbac");
const { createApp } = require("../src/app");
const prisma = require("../src/shared/db/prisma");

async function httpJson(app, { method = "GET", path, headers = {}, body } = {}) {
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, body: json ?? text, headers: res.headers };
  } finally {
    await new Promise((r) => server.close(r));
  }
}

test("normalizeRoleKey maps canonical and legacy roles accurately", () => {
  assert.equal(normalizeRoleKey("ADMIN"), "super_admin");
  assert.equal(normalizeRoleKey("SUPER_ADMIN"), "super_admin");
  assert.equal(normalizeRoleKey("ADMIN_OPD"), "admin_opd");
  assert.equal(normalizeRoleKey("OPERATOR_OPD"), "admin_opd");
  assert.equal(normalizeRoleKey("OPERATOR"), "operator");
  assert.equal(normalizeRoleKey("PIMPINAN"), "executive");
  assert.equal(normalizeRoleKey("EXECUTIVE"), "executive");
});

test("authenticateToken rejects missing Bearer prefix and never falls back to secret_key_default", (t) => {
  const prev = process.env.JWT_SECRET;
  t.after(() => { process.env.JWT_SECRET = prev; });
  delete process.env.JWT_SECRET;

  const forged = jwt.sign({ id: 1, roleKey: "super_admin" }, "secret_key_default", { algorithm: "HS256" });

  let statusCode = null;
  let nextCalled = false;
  const res = {
    status(c) { statusCode = c; return this; },
    json() { return this; },
  };

  authenticateToken({ headers: { authorization: `Bearer ${forged}` } }, res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.ok(statusCode === 500 || statusCode === 401 || statusCode === 403);

  process.env.JWT_SECRET = "test-jwt-secret-must-be-long-enough-32-chars";
  statusCode = null;
  authenticateToken({ headers: { authorization: `Token ${forged}` } }, res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(statusCode, 401);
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

test("POST /api/auth/login returns full JWT claims and blocks inactive users", async (t) => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-jwt-secret-must-be-long-enough-32-chars";
  t.after(() => { process.env.JWT_SECRET = prevSecret; });

  const hash = await bcrypt.hash("MySecretPass123", 4);
  stubPrismaModel(t, "user", {
    findUnique: async ({ where }) => {
      if (where.email === "inactive@jabar.id") {
        return { id: 2, name: "Nonaktif", email: where.email, password: hash, isActive: false, roleId: 2, departmentId: 10, role: { id: 2, name: "ADMIN_OPD" }, department: { id: 10, code: "disdik", name: "Disdik" } };
      }
      return { id: 1, name: "Admin Disdik", email: where.email, password: hash, isActive: true, roleId: 2, departmentId: 10, role: { id: 2, name: "OPERATOR_OPD" }, department: { id: 10, code: "disdik", name: "Disdik" } };
    },
    update: async () => ({}),
  });

  const app = createApp({ startWorkers: false });

  const blocked = await httpJson(app, {
    method: "POST",
    path: "/api/auth/login",
    body: { email: "inactive@jabar.id", password: "MySecretPass123" },
  });
  assert.equal(blocked.status, 403);

  const ok = await httpJson(app, {
    method: "POST",
    path: "/api/auth/login",
    body: { email: "admin@disdik.jabar.id", password: "MySecretPass123" },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.roleKey, "admin_opd");
  assert.equal(ok.body.user.opdCode, "disdik");
  assert.equal(ok.body.user.departmentId, 10);

  const decoded = jwt.verify(ok.body.token, process.env.JWT_SECRET);
  assert.equal(decoded.roleId, 2);
  assert.equal(decoded.roleKey, "admin_opd");
  assert.equal(decoded.opdCode, "disdik");
});

test("GET /api/auth/me validates session and POST /api/auth/register requires super_admin", async (t) => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-jwt-secret-must-be-long-enough-32-chars";
  t.after(() => { process.env.JWT_SECRET = prevSecret; });

  stubPrismaModel(t, "user", {
    findUnique: async () => ({
      id: 3,
      name: "Pimpinan Jabar",
      email: "pimpinan@jabar.id",
      isActive: true,
      roleId: 3,
      departmentId: null,
      role: { id: 3, name: "PIMPINAN" },
      department: null,
    }),
  });

  const app = createApp({ startWorkers: false });
  const execToken = jwt.sign(
    { id: 3, email: "pimpinan@jabar.id", roleId: 3, role: "PIMPINAN", roleKey: "executive", departmentId: null, opdCode: null },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );

  const unauthMe = await httpJson(app, { path: "/api/auth/me" });
  assert.equal(unauthMe.status, 401);

  const me = await httpJson(app, { path: "/api/auth/me", headers: { Authorization: `Bearer ${execToken}` } });
  assert.equal(me.status, 200);
  assert.equal(me.body.user.roleKey, "executive");

  const unauthReg = await httpJson(app, { method: "POST", path: "/api/auth/register", body: { email: "a@b.c" } });
  assert.equal(unauthReg.status, 401);

  const forbiddenReg = await httpJson(app, {
    method: "POST",
    path: "/api/auth/register",
    headers: { Authorization: `Bearer ${execToken}` },
    body: { email: "a@b.c" },
  });
  assert.equal(forbiddenReg.status, 403);
});

test("authorizeRoles and requireDepartmentScope enforce role keys and OPD boundaries", async () => {
  const mw = authorizeRoles("super_admin", "admin_opd");
  let code = null;
  let passed = false;
  const res = { status(c) { code = c; return this; }, json() { return this; } };

  mw({ user: { roleKey: "executive" } }, res, () => { passed = true; });
  assert.equal(passed, false);
  assert.equal(code, 403);

  const scope = requireDepartmentScope(async () => 5);
  code = null; passed = false;
  await scope({ user: { roleKey: "admin_opd", departmentId: 2 } }, res, () => { passed = true; });
  assert.equal(passed, false);
  assert.equal(code, 403);

  code = null; passed = false;
  await scope({ user: { roleKey: "admin_opd", departmentId: 5 } }, res, () => { passed = true; });
  assert.equal(passed, true);
});
