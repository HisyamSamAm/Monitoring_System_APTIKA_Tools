import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { getScreenshotArchiveUrl } from "../lib/screenshot-archive.ts";

test("resolves to a WebP already published with the frontend", () => {
  const url = getScreenshotArchiveUrl({
    name: "Website BANHUB",
    department: { code: "banhub" },
  });
  assert.equal(url, "/screenshots/banhub/website-banhub.webp");
  assert.ok(existsSync(new URL(`../public${url}`, import.meta.url)));
});

test("uses the worker's rules for punctuation, case and repeated separators", () => {
  assert.equal(
    getScreenshotArchiveUrl({
      name: "  Portal / Layanan__OPD (Beta) ",
      department: { code: " OPD--01 " },
    }),
    "/screenshots/opd-01/portal-layanan__opd-beta.webp",
  );
});

test("skips archive lookups when a path segment cannot be determined", () => {
  assert.equal(getScreenshotArchiveUrl(undefined), undefined);
  assert.equal(getScreenshotArchiveUrl({ name: "Portal" }), undefined);
  assert.equal(getScreenshotArchiveUrl({ name: "...", department: { code: "banhub" } }), undefined);
});
