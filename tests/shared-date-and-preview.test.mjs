import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("shared/lib/date.ts enforces Asia/Jakarta timezone and formats UTC midnight boundary as WIB", async () => {
  const src = fs.readFileSync("shared/lib/date.ts", "utf8");
  assert.match(src, /timeZone:\s*["']Asia\/Jakarta["']/);
  assert.match(src, /export function formatWibDateTime/);
  assert.match(src, /export function formatWibClock/);

  const { formatWibDateTime, formatWibClock } = await import("../shared/lib/date.ts");
  const boundary = new Date("2026-04-30T18:30:00Z"); // 2026-05-01 01:30 WIB
  assert.match(formatWibDateTime(boundary), /01.*Mei.*2026.*01[.:]30.*WIB/i);
  assert.match(formatWibClock(boundary), /^01[.:]30[.:]00 WIB$/);
});

test("shared/components/ui/ScreenshotPreview.tsx resets failed state when src changes", () => {
  const src = fs.readFileSync("shared/components/ui/ScreenshotPreview.tsx", "utf8");
  assert.match(src, /useEffect\(\(\)\s*=>\s*\{[\s\S]*setFailed\(false\)/);
  assert.doesNotMatch(src, /\/screenshots\//);
});

test("features/auth/SuperAdminGuard.tsx guards non-super-admin users", () => {
  const src = fs.readFileSync("features/auth/SuperAdminGuard.tsx", "utf8");
  assert.match(src, /isSuperAdmin/);
  assert.match(src, /href="\/"/);
});
