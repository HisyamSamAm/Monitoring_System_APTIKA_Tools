const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const backendRoot = path.resolve(__dirname, "..");
const prismaCli = require.resolve("prisma/build/index.js");
const schemaPath = path.join(backendRoot, "prisma", "schema.prisma");

test("Prisma schema validates for PostgreSQL", () => {
  const result = spawnSync(
    process.execPath,
    [prismaCli, "validate", "--schema", "prisma/schema.prisma"],
    {
      cwd: backendRoot,
      encoding: "utf8",
      env: {
        ...process.env,
        DATABASE_URL:
          process.env.DATABASE_URL ||
          "postgresql://monitoring:monitoring@127.0.0.1:5432/monitoring?schema=public",
      },
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test("Prisma schema defines refactored SLA, validator, decoupled Screenshot, SystemSetting, and indexes", () => {
  const src = fs.readFileSync(schemaPath, "utf8");

  // New model and columns
  assert.match(src, /model SystemSetting\b/);
  assert.match(src, /isActive\s+Boolean\s+@default\(true\)\s+@map\("is_active"\)/);
  assert.match(src, /lastLoginAt\s+DateTime\?\s+@map\("last_login_at"\)/);
  assert.match(src, /acceptedStatuses\s+String\[\]\s+@default\(\[\]\)\s+@map\("accepted_statuses"\)/);
  assert.match(src, /followRedirects\s+Boolean\s+@default\(true\)\s+@map\("follow_redirects"\)/);
  assert.match(src, /slaTargetPercent\s+Decimal\s+@default\(99\.50\)/);
  assert.match(src, /lastCheckedAt\s+DateTime\?\s+@map\("last_checked_at"\)/);
  assert.match(src, /lastLatencyMs\s+Int\?\s+@map\("last_latency_ms"\)/);
  assert.match(src, /lastStatusCode\s+Int\?\s+@map\("last_status_code"\)/);
  assert.match(src, /lastCheckReason\s+String\?\s+@map\("last_check_reason"\)/);
  assert.match(src, /isWafProtected\s+Boolean\s+@default\(false\)\s+@map\("is_waf_protected"\)/);
  assert.match(src, /maxResponseMs\s+Int\?\s+@map\("max_response_ms"\)/);
  assert.match(src, /p95ResponseMs\s+Int\?\s+@map\("p95_response_ms"\)/);

  // Decoupled Screenshot model (must survive raw log retention)
  const screenshotBlock = src.match(/model Screenshot\s*\{[\s\S]*?\n\}/)?.[0] || "";
  assert.match(screenshotBlock, /applicationId\s+Int\s+@map\("application_id"\)/);
  assert.match(screenshotBlock, /storageProvider\s+String\s+@default\("local"\)/);
  assert.match(screenshotBlock, /monitoringLogId\s+BigInt\?\s+@map\("monitoring_log_id"\)/);
  assert.match(screenshotBlock, /onDelete:\s*SetNull/);
  assert.match(screenshotBlock, /@@index\(\[createdAt\]\)/);

  // 7 index groups
  assert.match(src, /@@index\(\[isActive,\s*lastCheckedAt\]\)/);
  assert.match(src, /@@index\(\[departmentId\]\)/);
  assert.match(src, /@@index\(\[checkedAt\]\)/);
  assert.match(src, /@@index\(\[applicationId,\s*checkedAt/);
  assert.match(src, /@@index\(\[applicationId,\s*status\]\)/);
  assert.match(src, /@@index\(\[isRead,\s*createdAt/);
  assert.match(src, /@@index\(\[createdAt/);
});
