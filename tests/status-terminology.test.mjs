import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { normalizeServiceEventStatus } from "../features/status-events/status-utils.ts";

test("normalizeServiceEventStatus maps open/active/investigating to inactive, resolved to active, suppressed to maintenance", () => {
  assert.equal(normalizeServiceEventStatus("open"), "inactive");
  assert.equal(normalizeServiceEventStatus("active"), "inactive");
  assert.equal(normalizeServiceEventStatus("investigating"), "inactive");
  assert.equal(normalizeServiceEventStatus("resolved"), "active");
  assert.equal(normalizeServiceEventStatus("Selesai"), "active");
  assert.equal(normalizeServiceEventStatus("suppressed"), "maintenance");
  assert.equal(normalizeServiceEventStatus("MAINTENANCE"), "maintenance");
});

const TERMINOLOGY_SCANNED_FILES = [
  "app/(dashboard)/page.tsx",
  "app/(dashboard)/status/page.tsx",
  "shared/components/layout/MonitoringSidebar.tsx",
  "features/dashboard/DashboardOverview.tsx",
  "features/status-events/StatusEventTable.tsx",
  "features/status-events/StatusDetailModal.tsx",
  "features/status-events/StatusManagementView.tsx",
  "features/notifications/NotificationsView.tsx",
  "features/reports/UptimeReportView.tsx",
  "features/reports/DisruptionReportView.tsx",
  "features/reports/ExportReportView.tsx",
  "features/opd/OpdSummaryGrid.tsx",
  "features/audit/AuditTrailView.tsx",
];

function stripCodeCommentsAndImports(source) {
  return source
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      return !trimmed.startsWith("import ") && !trimmed.startsWith("//") && !trimmed.startsWith("*");
    })
    .join("\n");
}

test("Dashboard and status views contain zero user-visible Indonesian 'Insiden' copy", () => {
  const root = path.resolve(process.cwd());
  const violations = [];

  for (const relPath of TERMINOLOGY_SCANNED_FILES) {
    const content = fs.readFileSync(path.join(root, relPath), "utf8");
    const stripped = stripCodeCommentsAndImports(content);
    const matches = stripped.match(/\binsiden\b/gi);
    if (matches && matches.length > 0) {
      violations.push(`${relPath}: found ${matches.length} occurrence(s) of "${matches[0]}"`);
    }
  }

  assert.deepEqual(violations, []);
});
