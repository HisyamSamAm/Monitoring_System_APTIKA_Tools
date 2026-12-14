import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { formatSlaDelta } from "../features/reports/sla-utils.ts";

test("formatSlaDelta formats positive, negative, zero, and null deltas accurately", () => {
  assert.equal(formatSlaDelta(0.35), "+0.35%");
  assert.equal(formatSlaDelta(-1.2), "-1.20%");
  assert.equal(formatSlaDelta(0), "0.00%");
  assert.equal(formatSlaDelta(null), "-");
  assert.equal(formatSlaDelta(undefined), "-");
});

test("UptimeReportView removes Total Downtime & Math.random and includes real-time SLA details", () => {
  const filePath = path.resolve(process.cwd(), "features/reports/UptimeReportView.tsx");
  const apiPath = path.resolve(process.cwd(), "features/reports/api.ts");
  const content = fs.readFileSync(filePath, "utf8");
  const apiContent = fs.readFileSync(apiPath, "utf8");

  assert.equal(/Total Downtime|totalDowntime|formatDowntime|Downtime/i.test(content), false, "Total Downtime must be completely removed from UptimeReportView.tsx");
  assert.equal(/Math\.random\s*\(/.test(content), false, "Math.random() must be completely removed from UptimeReportView.tsx");
  assert.equal(/\binsiden\b/i.test(content), false, "Insiden terminology must be removed from UptimeReportView.tsx");

  assert.match(content, /Selisih SLA/);
  assert.match(content, /Target SLA/);
  assert.match(content, /Sesuai SLA/);
  assert.match(content, /Melewati SLA/);
  assert.match(content, /Frekuensi Non-Aktif/);
  assert.match(content, /Uptime Terendah/);
  assert.match(content, /fetchUptimeReport/);
  assert.match(apiContent, /\/api\/reports\/uptime/);
});
