import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("MonitoringSidebar uses Next.js Link + usePathname with all 14 clean routes", () => {
  const src = fs.readFileSync("shared/components/layout/MonitoringSidebar.tsx", "utf8");
  assert.match(src, /from ["']next\/link["']/);
  assert.match(src, /usePathname/);
  for (const href of [
    '"/"',
    '"/applications"',
    '"/status"',
    '"/ssl"',
    '"/response-time"',
    '"/opd"',
    '"/reports/uptime"',
    '"/reports/disruptions"',
    '"/reports/export"',
    '"/notifications"',
    '"/users"',
    '"/integrations"',
    '"/audit-trail"',
    '"/settings"',
  ]) {
    assert.equal(src.includes(href), true, `Missing route ${href} in MonitoringSidebar`);
  }
});

test("MonitoringHeader hides mark-read actions for executive, uses WIB helper, and has no animate-fade-in", () => {
  const src = fs.readFileSync("shared/components/layout/MonitoringHeader.tsx", "utf8");
  assert.match(src, /formatWibClock/);
  assert.match(src, /isExecutive/);
  assert.doesNotMatch(src, /animate-fade-in/);
});
