import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("StatusInspectorPanel enforces canEditIncidents RBAC, uses ScreenshotPreview, and has zero Insiden copy", () => {
  const src = fs.readFileSync("features/status-events/StatusInspectorPanel.tsx", "utf8");
  assert.match(src, /canEditIncidents/);
  assert.match(src, /ScreenshotPreview/);
  assert.match(src, /bg-hatched-pattern|hatched/i);
  assert.doesNotMatch(src, /\binsiden\b/i);
});

test("StatusDetailModal delegates body rendering to StatusInspectorPanel inside Radix Dialog", () => {
  const src = fs.readFileSync("features/status-events/StatusDetailModal.tsx", "utf8");
  assert.match(src, /StatusInspectorPanel/);
  assert.match(src, /@radix-ui\/react-dialog/);
});

test("StatusEventTable uses flat divide-y layout, truncate for long names, and whitespace-nowrap on single status pill", () => {
  const src = fs.readFileSync("features/status-events/StatusEventTable.tsx", "utf8");
  assert.match(src, /divide-y/);
  assert.match(src, /whitespace-nowrap/);
  assert.match(src, /min-w-0/);
  assert.match(src, /truncate/);
});

test("StatusManagementView composes Master-Detail split with StatusInspectorPanel while retaining StatusDetailModal and mapRawStatusEvent", () => {
  const src = fs.readFileSync("features/status-events/StatusManagementView.tsx", "utf8");
  assert.match(src, /StatusInspectorPanel/);
  assert.match(src, /StatusDetailModal/);
  assert.match(src, /mapRawStatusEvent/);
  assert.match(src, /lg:grid-cols-12/);
  assert.doesNotMatch(src, /function StatusDetailDrawer/);
});
