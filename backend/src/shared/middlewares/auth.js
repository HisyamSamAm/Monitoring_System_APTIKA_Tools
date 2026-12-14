const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");

function normalizeRoleKey(rawRole) {
  const s = String(rawRole || "").trim().toLowerCase();
  if (s === "admin" || s === "super_admin" || s.includes("super")) return "super_admin";
  if (s === "admin_opd" || s === "operator_opd" || s.includes("opd")) return "admin_opd";
  if (s === "pimpinan" || s === "executive" || s.includes("eksekutif") || s.includes("exec")) return "executive";
  if (s === "operator") return "operator";
  return "executive"; // fail-safe least privilege
}

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret === "secret_key_default") {
    return null;
  }
  return secret;
}

function timingSafeMatch(provided, expected) {
  if (!provided || !expected) return false;
  const h1 = crypto.createHash("sha256").update(String(provided)).digest();
  const h2 = crypto.createHash("sha256").update(String(expected)).digest();
  return crypto.timingSafeEqual(h1, h2);
}

function authenticateToken(req, res, next) {
  const secret = getJwtSecret();
  if (!secret) {
    return res.status(500).json({ success: false, message: "Konfigurasi autentikasi server belum siap." });
  }

  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ success: false, message: "Akses ditolak. Token tidak ditemukan." });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ success: false, message: "Akses ditolak. Token tidak ditemukan." });
  }

  jwt.verify(token, secret, { algorithms: ["HS256"] }, (err, decoded) => {
    if (err) {
      return res.status(401).json({ success: false, message: "Token tidak valid atau sudah kedaluwarsa." });
    }
    req.user = {
      ...decoded,
      roleKey: decoded.roleKey || normalizeRoleKey(decoded.role),
    };
    next();
  });
}

function authenticateBotOrUser(req, res, next) {
  const configuredBotKey = process.env.WA_BOT_API_KEY;
  const providedBotKey = req.headers["x-bot-api-key"] || req.headers["x-api-key"];
  if (configuredBotKey && providedBotKey && timingSafeMatch(providedBotKey, configuredBotKey)) {
    req.user = { id: 0, email: "wa-bot@system", roleKey: "bot", departmentId: null, opdCode: null };
    return next();
  }
  return authenticateToken(req, res, next);
}

module.exports = {
  normalizeRoleKey,
  getJwtSecret,
  timingSafeMatch,
  authenticateToken,
  authenticateBotOrUser,
};
