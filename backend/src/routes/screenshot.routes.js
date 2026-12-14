const express = require("express");
const router = express.Router();
const prisma = require("../shared/db/prisma");
const {
  createScreenshotStorage,
  verifyScreenshotSignature,
} = require("../shared/storage/screenshotStorage");

// GET /api/screenshots/:id/file?exp=<unix>&sig=<hmac>
router.get("/:id/file", async (req, res, next) => {
  try {
    const rawId = String(req.params.id || "").trim();
    if (!/^\d+$/.test(rawId)) {
      return res.status(400).json({ message: "ID screenshot tidak valid." });
    }

    const ok = verifyScreenshotSignature(rawId, req.query.exp, req.query.sig);
    if (!ok) {
      return res.status(403).json({ message: "Tautan screenshot tidak valid atau sudah kedaluwarsa." });
    }

    const row = await prisma.screenshot.findUnique({
      where: { id: BigInt(rawId) },
    });
    if (!row) {
      return res.status(404).json({ message: "Screenshot tidak ditemukan." });
    }

    const storage = createScreenshotStorage({ provider: row.storageProvider || "local" });
    const relativeKey = String(row.filePath || "").replace(/^\/?screenshots\//, "");
    const buffer = await storage.readBuffer(relativeKey);
    if (!buffer) {
      return res.status(404).json({ message: "File screenshot sudah dihapus atau tidak tersedia." });
    }

    res.set("Content-Type", "image/webp");
    res.set("Cache-Control", "private, max-age=300");
    return res.send(buffer);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
