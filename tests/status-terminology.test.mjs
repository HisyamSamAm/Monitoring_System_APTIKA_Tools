import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { normalizeServiceEventStatus } from "../lib/status-utils.ts";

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
  "app/page.tsx",
  "components/dashboard/MonitoringSidebar.tsx",
  "components/dashboard/IncidentTable.tsx",
  "components/dashboard/IncidentDetailModal.tsx",
  "components/incidents/IncidentManagementView.tsx",
  "components/notifications/NotificationsView.tsx",
  "components/reports/UptimeReportView.tsx",
  "components/reports/DisruptionReportView.tsx",
  "components/reports/ExportReportView.tsx",
  "components/dashboard/OpdSummaryGrid.tsx",
  "components/audit/AuditTrailView.tsx",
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
