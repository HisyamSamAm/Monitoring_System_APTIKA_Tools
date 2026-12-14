import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

test("legacy dead directories and files are completely removed", () => {
  for (const dead of ["lib", "components", "backend/src/routes", "backend/src/controllers"]) {
    assert.equal(fs.existsSync(dead), false, `Legacy path ${dead} must be deleted`);
  }
});

test("shared/ never imports from features/", () => {
  const sharedFiles = walkFiles("shared").filter((f) => /\.(ts|tsx)$/.test(f));
  for (const file of sharedFiles) {
    const src = fs.readFileSync(file, "utf8");
    const forbidden = src.match(/from\s+["']@\/features\/[^"']+["']/g) || [];
    assert.deepEqual(forbidden, [], `Forbidden import from features/ in ${file}: ${forbidden.join(", ")}`);
  }
});

test("backend/src/shared never imports from modules/ or workers/", () => {
  const files = walkFiles("backend/src/shared").filter((f) => f.endsWith(".js"));
  for (const file of files) {
    const src = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(src, /require\(["'][^"']*(modules|workers)\//, `Forbidden upward import in ${file}`);
  }
});

test("tailwind.config.ts scans app, features, and shared instead of deleted components/lib", () => {
  const src = fs.readFileSync("tailwind.config.ts", "utf8");
  assert.match(src, /\.\/features\/\*\*\/\*\{ts,tsx\}|\.\/features\/\*\*\/\*\.\{ts,tsx\}/);
  assert.match(src, /\.\/shared\/\*\*\/\*\{ts,tsx\}|\.\/shared\/\*\*\/\*\.\{ts,tsx\}/);
  assert.doesNotMatch(src, /\.\/components\//);
  assert.doesNotMatch(src, /\.\/lib\//);
});

test("App Router dashboard pages are thin wrappers (<= 25 lines)", () => {
  const pages = walkFiles("app/(dashboard)").filter((f) => f.endsWith("page.tsx"));
  assert.ok(pages.length >= 15, `Expected at least 15 dashboard routes, found ${pages.length}`);
  for (const page of pages) {
    const lines = fs.readFileSync(page, "utf8").trimEnd().split(/\r?\n/).length;
    assert.ok(lines <= 25, `${page} has ${lines} lines (max 25)`);
  }
});

test("backend routes and controllers never import prisma directly", () => {
  const files = walkFiles("backend/src/modules").filter((f) => /\.(routes|controller)\.js$/.test(f));
  assert.ok(files.length > 0);
  for (const file of files) {
    const src = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(src, /shared\/db\/prisma/, `${file} must not import prisma directly`);
  }
});
