import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("AddApplicationModal and OpdDetailView avoid full GET /api/applications refetch", () => {
  const modal = fs.readFileSync("features/applications/AddApplicationModal.tsx", "utf8");
  assert.doesNotMatch(modal, /apiFetch[^\n]*\/api\/applications["']/);

  const opdDetail = fs.readFileSync("features/opd/OpdDetailView.tsx", "utf8");
  assert.match(opdDetail, /fetchApplicationsByOpd/);
  assert.doesNotMatch(opdDetail, /getScreenshotArchiveUrl/);
});

test("StatusEventTable and StatusManagementView share one mapper and one StatusDetailModal", () => {
  const table = fs.readFileSync("features/status-events/StatusEventTable.tsx", "utf8");
  const mgmt = fs.readFileSync("features/status-events/StatusManagementView.tsx", "utf8");
  assert.match(table, /mapRawStatusEvent/);
  assert.match(table, /StatusDetailModal/);
  assert.match(mgmt, /mapRawStatusEvent/);
  assert.match(mgmt, /StatusDetailModal/);
  assert.doesNotMatch(mgmt, /function StatusDetailDrawer/);
  assert.doesNotMatch(table, /getScreenshotArchiveUrl/);
  assert.doesNotMatch(mgmt, /getScreenshotArchiveUrl/);
});

test("computeSslInfo classifies valid, expiring, expired, and unknown certificates accurately", async () => {
  const { computeSslInfo } = await import("../features/ssl/ssl-utils.ts");
  const now = new Date("2026-05-01T00:00:00Z").getTime();
  assert.deepEqual(computeSslInfo(null, now), { status: "unknown", daysLeft: null });
  assert.deepEqual(computeSslInfo("2026-07-01T00:00:00Z", now), { status: "valid", daysLeft: 61 });
  assert.deepEqual(computeSslInfo("2026-05-15T00:00:00Z", now), { status: "expiring", daysLeft: 14 });
  assert.deepEqual(computeSslInfo("2026-04-20T00:00:00Z", now), { status: "expired", daysLeft: -11 });
});

test("app/(dashboard)/page.tsx is thin and legacy app/page.tsx is removed", () => {
  assert.equal(fs.existsSync("app/page.tsx"), false);
  assert.equal(fs.existsSync("app/opd/[id]/page.tsx"), false);
  const pageSrc = fs.readFileSync("app/(dashboard)/page.tsx", "utf8");
  assert.equal(pageSrc.split("\n").length <= 25, true);
});
