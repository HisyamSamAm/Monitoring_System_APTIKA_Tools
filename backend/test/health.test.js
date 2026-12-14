const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");

// Keep the health route tests from starting the monitoring workers.
process.env.VERCEL = "1";

const { createApp } = require("../src/app");
const { createReadinessCheck } = require("../src/shared/health/readiness");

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

test("GET /api/health/ready confirms PostgreSQL readiness without Redis", async () => {
  const readiness = createReadinessCheck({
    prisma: {
      $queryRawUnsafe: async () => 1,
    },
  });

  const response = await request(createApp({ readiness }), "/api/health/ready");

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    dependencies: {
      database: "ok",
    },
    status: "ok",
  });
});

test("GET /api/health/ready returns 503 when PostgreSQL rejects", async () => {
  const readiness = createReadinessCheck({
    prisma: {
      $queryRawUnsafe: async () => {
        throw new Error("PostgreSQL tidak dapat dihubungi");
      },
    },
  });

  const response = await request(createApp({ readiness }), "/api/health/ready");

  assert.equal(response.status, 503);
  assert.deepEqual(response.body, {
    dependencies: {
      database: "error",
    },
    status: "error",
  });
});

test("GET /api/health/ready returns 503 when the database client throws synchronously", async () => {
  const readiness = createReadinessCheck({
    prisma: {
      $queryRawUnsafe: () => {
        throw new Error("PostgreSQL tidak dapat diperiksa");
      },
    },
  });

  const response = await request(createApp({ readiness }), "/api/health/ready");

  assert.equal(response.status, 503);
  assert.deepEqual(response.body, {
    dependencies: { database: "error" },
    status: "error",
  });
});

test("Vercel serverless entrypoint loads cleanly without Redis and serves liveness", async () => {
  const serverlessApp = require("../api/index");
  const response = await request(serverlessApp, "/api/health/live");

  assert.equal(response.status, 200);
  assert.equal(response.body.status, "ok");
});
