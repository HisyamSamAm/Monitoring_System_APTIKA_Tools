import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("globals.css defines :root and .dark semantic CSS variables for CodeXr Dual-Mode", () => {
  const css = fs.readFileSync("app/globals.css", "utf8");
  assert.match(css, /:root\s*\{/);
  assert.match(css, /\.dark\s*\{/);
  for (const token of [
    "--bg-canvas",
    "--bg-surface",
    "--bg-surface-muted",
    "--border-subtle",
    "--border-hairline",
    "--text-primary",
    "--text-muted",
  ]) {
    assert.equal(css.includes(token), true, `Missing CSS token ${token}`);
  }
});

test("tailwind.config.ts enables class darkMode and exposes rounded-card and surface tokens", () => {
  const cfg = fs.readFileSync("tailwind.config.ts", "utf8");
  assert.match(cfg, /darkMode:\s*["']class["']/);
  assert.match(cfg, /surface:/);
  assert.match(cfg, /card:\s*["']1\.5rem["']|card:\s*["']24px["']/);
});

test("app/layout.tsx loads Inter and JetBrains Mono via next/font/google, sets suppressHydrationWarning, and mounts ThemeProvider", () => {
  const src = fs.readFileSync("app/layout.tsx", "utf8");
  assert.match(src, /from\s+["']next\/font\/google["']/);
  assert.match(src, /Inter/);
  assert.match(src, /JetBrains_Mono/);
  assert.match(src, /suppressHydrationWarning/);
  assert.match(src, /ThemeProvider/);
});

test("ThemeProvider enables reducedMotion user preference via framer-motion", () => {
  const src = fs.readFileSync("shared/components/layout/ThemeProvider.tsx", "utf8");
  assert.match(src, /reducedMotion=["']user["']/);
  assert.match(src, /next-themes/);
});
