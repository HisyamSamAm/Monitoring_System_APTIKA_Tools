const express = require("express");
const { authenticateToken } = require("../../shared/middlewares/auth");
const { createScreenshotLimiter } = require("../../shared/middlewares/rateLimiter");
const { serveSignedScreenshot, captureLiveScreenshot } = require("./screenshots.controller");

function createScreenshotsRouter({ screenshotsEnabled = true } = {}) {
  const router = express.Router();
  const screenshotLimiter = createScreenshotLimiter();

  router.get("/screenshots/:id/file", serveSignedScreenshot);
  router.get("/screenshot", (req, res, next) => {
    if (!screenshotsEnabled) return next();
    return screenshotLimiter(req, res, () =>
      authenticateToken(req, res, () => captureLiveScreenshot(req, res, next))
    );
  });

  return router;
}

module.exports = { createScreenshotsRouter };
