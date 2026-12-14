const prisma = require("../../shared/db/prisma");

async function recordAuditLog(db = prisma, { userId = null, action, target = null, details = null } = {}) {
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

async function listAuditLogs({ limit = 100 } = {}, db = prisma) {
  const take = Math.min(200, Math.max(1, Number.parseInt(String(limit || "100"), 10) || 100));
  const logs = await db.auditLog.findMany({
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

  return logs.map((row) => ({
    id: String(row.id),
    action: row.action,
    target: row.target || "-",
    details: row.details || "",
    createdAt: row.createdAt,
    userName: row.user?.name || "Sistem",
    userEmail: row.user?.email || "-",
    userRole: row.user?.role?.name || "SYSTEM",
  }));
}

module.exports = { recordAuditLog, listAuditLogs };
