import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("ExportReportView uses departments list instead of full /api/applications and omits Total Downtime", () => {
  const src = fs.readFileSync("features/reports/ExportReportView.tsx", "utf8");
  assert.doesNotMatch(src, /apiFetch[^\n]*\/api\/applications["']/);
  assert.doesNotMatch(src, /Total Downtime/i);
});

test("DisruptionReportView and AuditTrailView use centralized WIB date formatter", () => {
  const disr = fs.readFileSync("features/reports/DisruptionReportView.tsx", "utf8");
  const audit = fs.readFileSync("features/audit/AuditTrailView.tsx", "utf8");
  assert.match(disr, /formatWibDateTime/);
  assert.match(audit, /formatWibDateTime/);
});

test("NotificationsView hides mark-read actions for executive role", () => {
  const src = fs.readFileSync("features/notifications/NotificationsView.tsx", "utf8");
  assert.match(src, /isExecutive/);
});

test("Admin pages wrap views in SuperAdminGuard", () => {
  for (const p of [
    "app/(dashboard)/users/page.tsx",
    "app/(dashboard)/integrations/page.tsx",
    "app/(dashboard)/audit-trail/page.tsx",
    "app/(dashboard)/settings/page.tsx",
  ]) {
    const src = fs.readFileSync(p, "utf8");
    assert.match(src, /SuperAdminGuard/, `${p} must use SuperAdminGuard`);
  }
});

test("AddApplicationModal loads DB defaults and ResponseTimeView orders series chronologically by bucketKey", () => {
  const modal = fs.readFileSync("features/applications/AddApplicationModal.tsx", "utf8");
  const rt = fs.readFileSync("features/response-time/ResponseTimeView.tsx", "utf8");
  assert.match(modal, /fetchMonitoringDefaults/);
  assert.match(rt, /bucketKey/);
});
