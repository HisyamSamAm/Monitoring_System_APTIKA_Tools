const prisma = require("../../shared/db/prisma");
const { assertSafeTargetUrl } = require("../../shared/security/urlGuard");
const {
  createScreenshotStorage,
  verifyScreenshotSignature,
} = require("../../shared/storage/screenshotStorage");
const chromiumPool = require("../../shared/browser/chromiumPool");
const { sanitizeSegment } = require("../../shared/utils/sanitize");

function makeError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function getSignedScreenshotFile({ rawId, exp, sig } = {}, db = prisma) {
  const idStr = String(rawId || "").trim();
  if (!/^\d+$/.test(idStr)) {
    throw makeError(400, "ID screenshot tidak valid.");
  }

  const ok = verifyScreenshotSignature(idStr, exp, sig);
  if (!ok) {
    throw makeError(403, "Tautan screenshot tidak valid atau sudah kedaluwarsa.");
  }

  const row = await db.screenshot.findUnique({
    where: { id: BigInt(idStr) },
  });
  if (!row) {
    throw makeError(404, "Screenshot tidak ditemukan.");
  }

  const storage = createScreenshotStorage({ provider: row.storageProvider || "local" });
  const relativeKey = String(row.filePath || "").replace(/^\/?screenshots\//, "");
  const buffer = await storage.readBuffer(relativeKey);
  if (!buffer) {
    throw makeError(404, "File screenshot sudah dihapus atau tidak tersedia.");
  }
  return buffer;
}

async function captureOnDemandScreenshot({ url, opdCode, appName } = {}) {
  if (!url) {
    throw makeError(400, "Parameter url diperlukan.");
  }

  try {
    await assertSafeTargetUrl(url, { resolveDns: true });
  } catch (err) {
    throw makeError(400, err.message);
  }

  const opdFolder = sanitizeSegment(opdCode, "misc", 80);
  const fileName = `${sanitizeSegment(appName, "aplikasi", 80)}.webp`;
  const relativeKey = `${opdFolder}/${fileName}`;

  const webpBuffer = await chromiumPool.captureUrl(url, { failFastIfBusy: true });
  const storage = createScreenshotStorage();
  await storage.save(relativeKey, webpBuffer);
  return webpBuffer;
}

module.exports = {
  getSignedScreenshotFile,
  captureOnDemandScreenshot,
};
