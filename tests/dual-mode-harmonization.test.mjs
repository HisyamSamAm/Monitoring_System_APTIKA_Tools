import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("shared UI primitives and LoginModal use Dual-Mode semantic surface tokens", () => {
  const pageHeader = fs.readFileSync("shared/components/ui/PageHeader.tsx", "utf8");
  assert.match(pageHeader, /text-ink/);
  assert.match(pageHeader, /text-ink-muted|text-ink-secondary/);

  for (const file of [
    "shared/components/ui/EmptyState.tsx",
    "shared/components/ui/ScreenshotPreview.tsx",
    "features/auth/LoginModal.tsx",
  ]) {
    const src = fs.readFileSync(file, "utf8");
    assert.match(src, /bg-surface/, `${file} must adopt Dual-Mode bg-surface token`);
    assert.match(src, /text-ink/, `${file} must adopt Dual-Mode text-ink token`);
  }
});

test("SettingsView exposes live Dual-Mode Theme and Layout Mode ergonomics controls", () => {
  const src = fs.readFileSync("features/settings/SettingsView.tsx", "utf8");
  assert.match(src, /useTheme/);
  assert.match(src, /layoutMode/);
  assert.match(src, /bg-surface/);
});
