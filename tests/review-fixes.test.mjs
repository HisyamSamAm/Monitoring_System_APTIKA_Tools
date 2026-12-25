import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import { computeDashboardTelemetry } from "../features/dashboard/dashboard-telemetry.ts";
import { buildOpdStabilityMatrix } from "../features/dashboard/dashboard-chart-utils.ts";

test("Finding 1: Dual-Mode WCAG AA semantic text tokens exist for brand and status colors", () => {
  const css = fs.readFileSync("app/globals.css", "utf8");
  const cfg = fs.readFileSync("tailwind.config.ts", "utf8");
  assert.match(css, /--brand-text:\s*29 78 216/);
  assert.match(css, /--brand-text:\s*96 165 250/);
  assert.match(css, /--status-online-text:\s*21 128 61/);
  assert.match(css, /--status-warning-text:\s*146 64 14/);
  assert.match(cfg, /brand-text|text:\s*"rgb\(var\(--brand-text\)/);
  assert.match(cfg, /onlineText|online-text/);
  assert.match(cfg, /warningText|warning-text/);
});

test("Finding 2: StatusManagementView keys StatusInspectorPanel and panel resets noteInput on event change", () => {
  const mgmt = fs.readFileSync("features/status-events/StatusManagementView.tsx", "utf8");
  const panel = fs.readFileSync("features/status-events/StatusInspectorPanel.tsx", "utf8");
  assert.match(mgmt, /<StatusInspectorPanel[\s\S]*key=\{activeDesktopEvent\.id\}/);
  assert.match(panel, /setNoteInput\(""\)/);
  assert.match(panel, /\[eventItem\.id\]/);
});

test("Finding 3: CommandSearchDialog filters full fleet before slicing results", () => {
  const src = fs.readFileSync("shared/components/layout/CommandSearchDialog.tsx", "utf8");
  assert.doesNotMatch(src, /applications\.slice\(0,\s*40\)\.map/);
  assert.doesNotMatch(src, /departments\.slice\(0,\s*12\)\.map/);
  assert.match(src, /shouldFilter=\{false\}/);
});

test("Finding 4: Focus Mode moves rail off-screen with pointer-events-none and provides dedicated exit button", () => {
  const src = fs.readFileSync("shared/components/layout/MonitoringSidebar.tsx", "utf8");
  assert.match(src, /pointer-events-none/);
  assert.doesNotMatch(src, /opacity-25 hover:opacity-100/);
});

test("Finding 5: buildOpdStabilityMatrix never classifies maintenance, suppressed, or online events as red outage", () => {
  const now = new Date("2026-12-26T10:00:00+07:00");
  const apps = [
    { id: 1, status: "ONLINE", department: { code: "DISDIK", name: "Dinas Pendidikan" } },
  ];
  const events = [
    { applicationId: 1, status: "maintenance", severity: "critical", createdAt: "2026-12-25T10:00:00+07:00" },
    { applicationId: 1, status: "suppressed", severity: "critical", createdAt: "2026-12-24T10:00:00+07:00" },
    { applicationId: 1, status: "online", severity: "critical", createdAt: "2026-12-23T10:00:00+07:00" },
  ];
  const matrix = buildOpdStabilityMatrix(apps, events, now);
  assert.equal(matrix.rows.length, 1);
  const outageCells = matrix.rows[0].cells.filter((c) => c.state === "outage");
  assert.equal(outageCells.length, 0);
});

test("Finding 6: StatusTrendChart renders percentage pills outside overflow-hidden bar body", () => {
  const src = fs.readFileSync("features/dashboard/StatusTrendChart.tsx", "utf8");
  const barIdx = src.indexOf("repeating-linear-gradient(-35deg");
  const pillIdx = src.indexOf("bar.uptimePct.toFixed(1)");
  assert.ok(pillIdx > -1 && barIdx > -1);
  assert.ok(pillIdx < barIdx, "Percentage pill should render above the overflow-hidden striped bar");
});

test("Finding 7: MonitoringDataProvider decouples autoRefreshEnabled polling timer from initial refreshAll fetch", () => {
  const src = fs.readFileSync("shared/lib/monitoring-store.tsx", "utf8");
  const effectBlocks = src.split("useEffect(").slice(1);
  const pollingBlock = effectBlocks.find((b) =>
    /\[isAuthenticated,\s*autoRefreshEnabled,\s*refreshAll\]/.test(b)
  );
  assert.ok(pollingBlock, "Expected dedicated polling useEffect block");
  const beforeTick = pollingBlock.split("const tick")[0];
  assert.doesNotMatch(
    beforeTick,
    /refreshAll\(/,
    "Polling effect must not invoke refreshAll() synchronously when autoRefreshEnabled changes"
  );
  assert.match(beforeTick, /!autoRefreshEnabled/);
  const initialBlock = effectBlocks.find((b) => /\[isAuthenticated,\s*refreshAll\]/.test(b));
  assert.ok(initialBlock, "Expected separate initial fetch useEffect without autoRefreshEnabled");
});

test("Finding 8: computeDashboardTelemetry avoids phantom sparkline spikes and StatusInspectorPanel labels stage honestly", () => {
  const apps = [
    { id: 1, name: "A", status: "ONLINE", lastLatencyMs: 100, uptimePercent: 100, slaTargetPercent: 99.5 },
    { id: 2, name: "B", status: "ONLINE", lastLatencyMs: 200, uptimePercent: 100, slaTargetPercent: 99.5 },
  ];
  const tel = computeDashboardTelemetry(apps, []);
  assert.deepEqual(tel.sparklines.offline, [0, 0, 0, 0]);
  assert.deepEqual(tel.sparklines.uptime, [100, 100, 100, 100]);
  assert.deepEqual(tel.sparklines.sla, [100, 100, 100, 100]);

  const panel = fs.readFileSync("features/status-events/StatusInspectorPanel.tsx", "utf8");
  assert.doesNotMatch(panel, /Indikator keandalan layanan/);
  assert.match(panel, /Tahap status pemulihan layanan/);
});
