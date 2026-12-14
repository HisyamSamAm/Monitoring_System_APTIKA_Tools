const rateLimit = require("express-rate-limit");

// shortcut: in-memory rate limiter for single-instance free tier; move to shared store if horizontally scaled
function createLoginLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Terlalu banyak percobaan login. Coba lagi nanti." },
  });
}

function createScreenshotLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Terlalu banyak permintaan screenshot. Tunggu sebentar." },
  });
}

module.exports = { createLoginLimiter, createScreenshotLimiter };
