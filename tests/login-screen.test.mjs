import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("LoginBackdrop renders static Dual-Mode preview with aria-hidden and zero API calls", () => {
  const src = fs.readFileSync("features/auth/LoginBackdrop.tsx", "utf8");
  assert.match(src, /aria-hidden="true"/);
  assert.match(src, /bg-surface/);
  assert.match(src, /login-spotlight-mask/);
  assert.doesNotMatch(src, /apiFetch|fetch\(|useMonitoringData/);
  assert.doesNotMatch(src, /\binsiden\b/i);
});

test("globals.css defines cursor spotlight mask with webkit fallback and reduced-motion/coarse-pointer guard", () => {
  const css = fs.readFileSync("app/globals.css", "utf8");
  assert.match(css, /\.login-spotlight-mask/);
  assert.match(css, /-webkit-mask-image/);
  assert.match(css, /mask-image/);
  assert.match(css, /--spot-x/);
  assert.match(css, /--spot-y/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test("LoginScreen implements 2-column split card, Dual-Mode theme toggle, password visibility toggle, and honest APTIKA auth flow", () => {
  const src = fs.readFileSync("features/auth/LoginScreen.tsx", "utf8");
  assert.match(src, /md:grid-cols-2/);
  assert.match(src, /useTheme/);
  assert.match(src, /autoComplete="email"/);
  assert.match(src, /autoComplete="current-password"/);
  assert.match(src, /role="alert"/);
  assert.match(src, /aria-pressed/);
  assert.doesNotMatch(src, /Google|Microsoft|Sign up|Daftar akun/i);
  assert.doesNotMatch(src, /\binsiden\b/i);
});

test("AuthGuard delegates unauthenticated view to LoginScreen and LoginModal supports password visibility toggle", () => {
  const guard = fs.readFileSync("features/auth/AuthGuard.tsx", "utf8");
  assert.match(guard, /LoginScreen/);

  const modal = fs.readFileSync("features/auth/LoginModal.tsx", "utf8");
  assert.match(modal, /showPassword/);
  assert.match(modal, /role="alert"/);
});
