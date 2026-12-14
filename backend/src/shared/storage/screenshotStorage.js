const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_SCREENSHOTS_DIR = path.resolve(
  process.env.SCREENSHOTS_DIR || path.join(__dirname, "..", "..", "..", "..", "storage", "screenshots")
);

function normalizeRelativeKey(relativeKey) {
  const cleaned = String(relativeKey || "")
    .replace(/^\/+/, "")
    .replace(/\\/g, "/");
  if (!cleaned || cleaned.includes("..") || path.isAbsolute(cleaned)) {
    throw new Error("Path key screenshot tidak valid (path traversal ditolak).");
  }
  return cleaned;
}

function resolveConfinedPath(rootDir, relativeKey) {
  const root = path.resolve(rootDir);
  const safeKey = normalizeRelativeKey(relativeKey);
  const full = path.resolve(root, safeKey);
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw new Error("Path screenshot berada di luar direktori penyimpanan (traversal ditolak).");
  }
  return full;
}

function walkWebpFiles(dir, rootDir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkWebpFiles(full, rootDir, out);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".webp")) {
      const stat = fs.statSync(full);
      const rel = path.relative(rootDir, full).replace(/\\/g, "/");
      out.push({ relativeKey: rel, fullPath: full, mtimeMs: stat.mtimeMs });
    }
  }
  return out;
}

function createScreenshotStorage(options = {}) {
  const provider = String(options.provider || process.env.STORAGE_PROVIDER || "local").toLowerCase();

  if (provider === "supabase") {
    const supabaseUrl = String(options.supabaseUrl || process.env.SUPABASE_URL || "").replace(/\/+$/, "");
    const supabaseKey = String(options.supabaseKey || process.env.SUPABASE_SERVICE_ROLE_KEY || "");
    const bucket = String(options.bucket || process.env.SUPABASE_STORAGE_BUCKET || "screenshots");
    const fetchImpl = options.fetchImpl || globalThis.fetch;

    return {
      provider: "supabase",
      async save(relativeKey, webpBuffer) {
        const key = normalizeRelativeKey(relativeKey);
        const res = await fetchImpl(`${supabaseUrl}/storage/v1/object/${bucket}/${key}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${supabaseKey}`,
            apikey: supabaseKey,
            "Content-Type": "image/webp",
            "x-upsert": "true",
          },
          body: webpBuffer,
        });
        if (!res.ok) throw new Error(`Supabase Storage upload gagal (HTTP ${res.status})`);
        return key;
      },
      async delete(relativeKey) {
        const key = normalizeRelativeKey(relativeKey);
        const res = await fetchImpl(`${supabaseUrl}/storage/v1/object/${bucket}/${key}`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${supabaseKey}`,
            apikey: supabaseKey,
          },
        });
        if (!res.ok && res.status !== 404) {
          throw new Error(`Supabase Storage delete gagal (HTTP ${res.status})`);
        }
        return true;
      },
      async readBuffer(relativeKey) {
        const key = normalizeRelativeKey(relativeKey);
        const res = await fetchImpl(`${supabaseUrl}/storage/v1/object/${bucket}/${key}`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${supabaseKey}`,
            apikey: supabaseKey,
          },
        });
        if (!res.ok) return null;
        return Buffer.from(await res.arrayBuffer());
      },
      async listExpiredLocalFiles() {
        return [];
      },
    };
  }

  const rootDir = path.resolve(options.screenshotsDir || DEFAULT_SCREENSHOTS_DIR);
  return {
    provider: "local",
    rootDir,
    async save(relativeKey, webpBuffer) {
      const fullPath = resolveConfinedPath(rootDir, relativeKey);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, webpBuffer);
      return normalizeRelativeKey(relativeKey);
    },
    async delete(relativeKey) {
      const fullPath = resolveConfinedPath(rootDir, relativeKey);
      if (!fs.existsSync(fullPath)) return false;
      fs.unlinkSync(fullPath);
      return true;
    },
    async readBuffer(relativeKey) {
      const fullPath = resolveConfinedPath(rootDir, relativeKey);
      if (!fs.existsSync(fullPath)) return null;
      return fs.readFileSync(fullPath);
    },
    async listExpiredLocalFiles(cutoffMs) {
      const all = walkWebpFiles(rootDir, rootDir, []);
      return all.filter((f) => f.mtimeMs < cutoffMs);
    },
  };
}

function computeHmac(screenshotId, expSec, secret) {
  return crypto
    .createHmac("sha256", String(secret))
    .update(`${screenshotId}:${expSec}`)
    .digest("hex");
}

function signScreenshotUrl(screenshotId, { secret = process.env.JWT_SECRET, ttlSeconds = 900, nowSec } = {}) {
  if (!secret || secret === "secret_key_default") return null;
  const now = nowSec ?? Math.floor(Date.now() / 1000);
  const exp = now + ttlSeconds;
  const sig = computeHmac(String(screenshotId), exp, secret);
  return `/api/screenshots/${encodeURIComponent(String(screenshotId))}/file?exp=${exp}&sig=${sig}`;
}

function verifyScreenshotSignature(screenshotId, expRaw, sigRaw, secret = process.env.JWT_SECRET, nowSec) {
  if (!secret || secret === "secret_key_default") return false;
  const exp = Number.parseInt(String(expRaw || ""), 10);
  const now = nowSec ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(exp) || exp < now) return false;

  const expected = computeHmac(String(screenshotId), exp, secret);
  const a = Buffer.from(String(sigRaw || ""), "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

module.exports = {
  DEFAULT_SCREENSHOTS_DIR,
  createScreenshotStorage,
  normalizeRelativeKey,
  resolveConfinedPath,
  signScreenshotUrl,
  verifyScreenshotSignature,
};
