import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSmoothSparklinePaths,
  computeDashboardTelemetry,
  getWibGreeting,
} from "../features/dashboard/dashboard-telemetry.ts";

test("computeDashboardTelemetry handles empty application list safely without NaN", () => {
  const res = computeDashboardTelemetry([], [], Date.UTC(2026, 11, 25, 16, 0, 0));
  assert.equal(res.total, 0);
  assert.equal(res.uptimePct, 0);
  assert.equal(res.avgLatencyMs, 0);
  assert.equal(res.p95LatencyMs, 0);
  assert.equal(res.fastestApp, null);
  assert.equal(res.slowestApp, null);
});

test("computeDashboardTelemetry computes uptime, P95 latency, slow count, SSL warnings, and fastest/slowest apps", () => {
  const now = Date.UTC(2026, 4, 1, 0, 0, 0);
  const apps = [
    {
      id: 1,
      name: "Portal Jabar",
      status: "ONLINE",
      lastLatencyMs: 118,
      uptimePercent: 99.9,
      sslValidTo: "2026-05-15T00:00:00Z",
    },
    {
      id: 2,
      name: "Simpatik",
      status: "OFFLINE",
      lastLatencyMs: null,
      uptimePercent: 80.0,
      sslValidTo: null,
    },
    {
      id: 3,
      name: "Ekosistem Data",
      status: "WARNING",
      lastLatencyMs: 6200,
      uptimePercent: 95.0,
      sslValidTo: "2026-09-01T00:00:00Z",
    },
    {
      id: 4,
      name: "Sapawarga",
      status: "ONLINE",
      lastLatencyMs: 320,
      uptimePercent: 99.5,
      sslValidTo: "2026-05-10T00:00:00Z",
    },
  ];
  const res = computeDashboardTelemetry(apps, [], now);
  assert.equal(res.total, 4);
  assert.equal(res.online, 2);
  assert.equal(res.warning, 1);
  assert.equal(res.offline, 1);
  assert.equal(res.uptimePct, 50);
  assert.equal(res.slowCount, 1);
  assert.equal(res.sslExpiringCount, 2);
  assert.equal(res.fastestApp?.name, "Portal Jabar");
  assert.equal(res.slowestApp?.name, "Ekosistem Data");
});

test("buildSmoothSparklinePaths returns valid non-NaN SVG paths for empty, single, and multi-point series", () => {
  for (const series of [[], [42], [10, 40, 25, 60, 45]]) {
    const { linePath, areaPath } = buildSmoothSparklinePaths(series, 320, 56);
    assert.ok(linePath.startsWith("M"));
    assert.ok(areaPath.endsWith("Z"));
    assert.doesNotMatch(linePath, /NaN|Infinity/);
    assert.doesNotMatch(areaPath, /NaN|Infinity/);
  }
});

test("getWibGreeting resolves Asia/Jakarta hour boundaries accurately", () => {
  assert.equal(getWibGreeting(new Date("2026-12-25T02:00:00Z")), "Selamat Pagi");
  assert.equal(getWibGreeting(new Date("2026-12-25T06:00:00Z")), "Selamat Siang");
  assert.equal(getWibGreeting(new Date("2026-12-25T09:30:00Z")), "Selamat Sore");
  assert.equal(getWibGreeting(new Date("2026-12-25T16:08:00Z")), "Selamat Malam");
});
