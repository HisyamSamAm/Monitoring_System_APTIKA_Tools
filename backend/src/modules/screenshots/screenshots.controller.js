const {
  getSignedScreenshotFile,
  captureOnDemandScreenshot,
} = require("./screenshots.service");

async function serveSignedScreenshot(req, res, next) {
  try {
    const buffer = await getSignedScreenshotFile({
      rawId: req.params.id,
      exp: req.query.exp,
      sig: req.query.sig,
    });
    res.set("Content-Type", "image/webp");
    res.set("Cache-Control", "private, max-age=300");
    return res.send(buffer);
  } catch (err) {
    if (err?.status >= 400 && err?.status < 500) {
      return res.status(err.status).json({ message: err.message });
    }
    return next(err);
  }
}

async function captureLiveScreenshot(req, res) {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate");
  res.set("Pragma", "no-cache");
  try {
    const webpBuffer = await captureOnDemandScreenshot({
      url: req.query.url,
      opdCode: req.query.opdCode,
      appName: req.query.appName,
    });
    res.set("Content-Type", "image/webp");
    return res.send(webpBuffer);
  } catch (err) {
    if (err?.code === "BUSY" || err?.status === 429) {
      return res.status(429).json({ message: err.message });
    }
    if (err?.status >= 400 && err?.status < 500) {
      return res.status(err.status).json({ message: err.message });
    }
    console.error("Gagal ambil screenshot:", err?.message || err);
    return res.status(500).json({ message: "Gagal memproses screenshot." });
  }
}

module.exports = { serveSignedScreenshot, captureLiveScreenshot };
