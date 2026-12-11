const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-integrations-32!!";

const { createApp } = require("../src/app");

async function startServer(t) {
  const app = createApp({ startWorkers: false });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

function makeToken(roleKey) {
  return jwt.sign(
    { id: 1, email: "tester@jabarprov.go.id", role: roleKey.toUpperCase(), roleKey, departmentId: 10 },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
}

test("integrations: requires authentication (401) and super_admin role (403 for others)", async (t) => {
  const baseUrl = await startServer(t);

  const unauth = await fetch(`${baseUrl}/api/integrations/whatsapp/config`);
  assert.equal(unauth.status, 401);

  for (const role of ["operator", "admin_opd", "executive"]) {
    const res = await fetch(`${baseUrl}/api/integrations/whatsapp/config`, {
      headers: { Authorization: `Bearer ${makeToken(role)}` },
    });
    assert.equal(res.status, 403, `Expected 403 for ${role}`);
  }
});

test("integrations: test-webhook and test-smtp block loopback/private SSRF targets with 400", async (t) => {
  const baseUrl = await startServer(t);
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${makeToken("super_admin")}`,
  };

  const hookRes = await fetch(`${baseUrl}/api/integrations/test-webhook`, {
    method: "POST",
    headers,
    body: JSON.stringify({ url: "http://127.0.0.1:3001/api/health/live" }),
  });
  assert.equal(hookRes.status, 400);

  const smtpRes = await fetch(`${baseUrl}/api/integrations/test-smtp`, {
    method: "POST",
    headers,
    body: JSON.stringify({ host: "127.0.0.1", port: 25, user: "a", pass: "b" }),
  });
  assert.equal(smtpRes.status, 400);
});

test("integrations: GET /api/integrations/whatsapp/config redacts WA_BOT_API_KEY and exposes hasApiKey", async (t) => {
  const prevKey = process.env.WA_BOT_API_KEY;
  process.env.WA_BOT_API_KEY = "super-secret-bot-key-never-leak";
  t.after(() => {
    if (prevKey === undefined) delete process.env.WA_BOT_API_KEY;
    else process.env.WA_BOT_API_KEY = prevKey;
  });

  const baseUrl = await startServer(t);
  const res = await fetch(`${baseUrl}/api/integrations/whatsapp/config`, {
    headers: { Authorization: `Bearer ${makeToken("super_admin")}` },
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.hasApiKey, true);
  assert.equal(JSON.stringify(body).includes("super-secret-bot-key-never-leak"), false);
});
