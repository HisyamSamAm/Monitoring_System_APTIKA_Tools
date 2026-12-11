const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");
const Redis = require("ioredis");

// Keep the health route tests from starting the monitoring workers.
process.env.VERCEL = "1";

const { createApp } = require("../src/app");
const { createReadinessCheck } = require("../src/health/readiness");

async function request(app, path) {
  const server = http.createServer(app);

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  try {
    const response = await fetch(`http://127.0.0.1:${port}${path}`);
    const isJson = response.headers.get("content-type")?.includes("application/json");
    return {
      body: isJson ? await response.json() : await response.text(),
      status: response.status,
    };
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
  }
}

test("GET /api/health/live returns the monitoring API liveness state", async () => {
  const response = await request(createApp(), "/api/health/live");

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    service: "monitoring-api",
    status: "ok",
  });
});

test("GET /api/screenshot is unavailable when screenshots are disabled", async () => {
  const response = await request(createApp({ screenshotsEnabled: false }), "/api/screenshot");

  assert.equal(response.status, 404);
});

test("creating the app can leave worker startup to the server", (t) => {
  const { VERCEL } = process.env;
  const previousWorkersStarted = global._workersStarted;
  const startUptime = t.mock.method(require("../workers/uptimeWorker"), "startUptimeWorker", () => {});
  const startSsl = t.mock.method(require("../workers/sslWorker"), "startSslWorker", () => {});
  t.after(() => {
    process.env.VERCEL = VERCEL;
    global._workersStarted = previousWorkersStarted;
  });
  delete process.env.VERCEL;
  delete global._workersStarted;

  createApp({ startWorkers: false });

  assert.equal(startUptime.mock.callCount(), 0);
  assert.equal(startSsl.mock.callCount(), 0);
});

test("GET /api/health/ready confirms PostgreSQL and Redis are ready", async () => {
  const readiness = createReadinessCheck({
    prisma: {
      $queryRawUnsafe: async () => 1,
    },
    redis: {
      ping: async () => "PONG",
    },
  });

  const response = await request(createApp({ readiness }), "/api/health/ready");

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    dependencies: {
      database: "ok",
      redis: "ok",
    },
    status: "ok",
  });
});

test("GET /api/health/ready reports only Redis as unavailable when it rejects", async () => {
  const readiness = createReadinessCheck({
    prisma: {
      $queryRawUnsafe: async () => 1,
    },
    redis: {
      ping: async () => {
        throw new Error("Redis tidak dapat dihubungi");
      },
    },
  });

  const response = await request(createApp({ readiness }), "/api/health/ready");

  assert.equal(response.status, 503);
  assert.deepEqual(response.body, {
    dependencies: {
      database: "ok",
      redis: "error",
    },
    status: "error",
  });
});

test("GET /api/health/ready checks a configured Redis URL over TLS", async (t) => {
  const ping = t.mock.method(Redis.prototype, "ping", async function () {
    assert.equal(this.options.host, "redis.example.test");
    assert.equal(this.options.port, 6379);
    assert.ok(this.options.tls);
    return "PONG";
  });
  const readiness = createReadinessCheck({
    prisma: { $queryRawUnsafe: async () => 1 },
    redisUrl: "rediss://default:test-password@redis.example.test:6379",
  });

  const response = await request(createApp({ readiness }), "/api/health/ready");

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    dependencies: { database: "ok", redis: "ok" },
    status: "ok",
  });
  assert.equal(ping.mock.callCount(), 1);
});

test("GET /api/health/ready returns 503 when the database client throws synchronously", async () => {
  const readiness = createReadinessCheck({
    prisma: {
      $queryRawUnsafe: () => {
        throw new Error("PostgreSQL tidak dapat diperiksa");
      },
    },
    redis: { ping: async () => "PONG" },
  });

  const response = await request(createApp({ readiness }), "/api/health/ready");

  assert.equal(response.status, 503);
  assert.deepEqual(response.body, {
    dependencies: { database: "error", redis: "ok" },
    status: "error",
  });
});

test("GET /api/health/ready returns 503 when Redis is unconfigured", async () => {
  const readiness = createReadinessCheck({
    prisma: { $queryRawUnsafe: async () => 1 },
  });

  const response = await request(createApp({ readiness }), "/api/health/ready");

  assert.equal(response.status, 503);
  assert.deepEqual(response.body, {
    dependencies: { database: "ok", redis: "error" },
    status: "error",
  });
});
