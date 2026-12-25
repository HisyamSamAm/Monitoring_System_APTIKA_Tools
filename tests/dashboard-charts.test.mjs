import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  buildOpdStabilityMatrix,
  computeRadialGaugeTicks,
} from "../features/dashboard/dashboard-chart-utils.ts";

test("buildOpdStabilityMatrix returns 7 WIB days and up to 4 OPD rows even on empty inputs", () => {
  const empty = buildOpdStabilityMatrix([], [], Date.UTC(2026, 11, 25, 16, 0, 0));
  assert.equal(empty.days.length, 7);
  assert.equal(empty.rows.length, 0);

  const apps = [
    {
      id: 1,
      name: "App A",
      status: "ONLINE",
      department: { code: "DISKOMINFO", name: "Diskominfo" },
    },
    {
      id: 2,
      name: "App B",
      status: "OFFLINE",
      department: { code: "DINSOS", name: "Dinsos" },
    },
  ];
  const events = [
    {
      id: 10,
      applicationId: 2,
      status: "open",
      severity: "critical",
      createdAt: "2026-12-25T15:00:00Z",
    },
  ];
  const matrix = buildOpdStabilityMatrix(apps, events, Date.UTC(2026, 11, 25, 16, 0, 0));
  assert.equal(matrix.days.length, 7);
  assert.equal(matrix.rows.length, 2);
  assert.equal(matrix.rows[0].code, "DINSOS");
  assert.equal(matrix.rows[0].cells[6].state, "outage");
});

test("computeRadialGaugeTicks generates 19 clamped ticks along 0..180 degrees", () => {
  const ticks = computeRadialGaugeTicks(84.5, 19);
  assert.equal(ticks.length, 19);
  assert.equal(ticks.filter((t) => t.active).length, 16);
  assert.equal(computeRadialGaugeTicks(-10, 19).filter((t) => t.active).length, 0);
  assert.equal(computeRadialGaugeTicks(140, 19).filter((t) => t.active).length, 19);
});

test("DashboardOverview uses SparklineKpiGrid and Bespoke Chart Trio without StatusDonutChart", () => {
  const src = fs.readFileSync("features/dashboard/DashboardOverview.tsx", "utf8");
  assert.match(src, /SparklineKpiGrid/);
  assert.match(src, /OpdStabilityHeatmap/);
  assert.match(src, /SlaRadialGaugeCard/);
  assert.doesNotMatch(src, /StatusDonutChart/);
});
