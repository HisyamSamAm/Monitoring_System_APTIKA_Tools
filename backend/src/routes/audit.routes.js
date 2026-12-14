const express = require("express");
const router = express.Router();
const prisma = require("../shared/db/prisma");
const { authenticateToken } = require("../shared/middlewares/auth");
const { authorizeRoles } = require("../shared/middlewares/rbac");

async function recordAuditLog(db, { userId = null, action, target = null, details = null } = {}) {
  try {
    if (!db?.auditLog?.create || !action) return null;
    const serialized =
      details == null ? null : typeof details === "string" ? details : JSON.stringify(details);
    return await db.auditLog.create({
      data: {
        userId: userId ? Number(userId) : null,
        action: String(action).slice(0, 100),
        target: target ? String(target).slice(0, 100) : null,
        details: serialized,
      },
    });
  } catch (err) {
    console.warn("[auditLog] Gagal menyimpan log audit:", err.message);
    return null;
  }
}

router.get("/", authenticateToken, authorizeRoles("super_admin"), async (req, res, next) => {
  try {
    const take = Math.min(200, Math.max(1, Number.parseInt(String(req.query.limit || "100"), 10) || 100));
    const logs = await prisma.auditLog.findMany({
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take,
    });

    const formatted = logs.map((row) => ({
      id: String(row.id),
      action: row.action,
      target: row.target || "-",
      details: row.details || "",
      createdAt: row.createdAt,
      userName: row.user?.name || "Sistem",
      userEmail: row.user?.email || "-",
      userRole: row.user?.role?.name || "SYSTEM",
    }));

    return res.json(formatted);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
module.exports.recordAuditLog = recordAuditLog;
