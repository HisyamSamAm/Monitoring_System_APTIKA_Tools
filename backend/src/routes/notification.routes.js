const express = require("express");
const router = express.Router();
const prisma = require("../shared/db/prisma");
const { authenticateToken } = require("../shared/middlewares/auth");
const { authorizeRoles } = require("../shared/middlewares/rbac");

// GET /api/notifications
router.get("/", authenticateToken, async (_req, res, next) => {
  try {
    const notifs = await prisma.notification.findMany({
      include: {
        incident: {
          include: {
            application: { include: { department: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    const formatted = notifs.map((n) => ({
      id: String(n.id),
      title: n.incident?.application?.name || "Sistem Monitoring APTIKA",
      opdCode: n.incident?.application?.department?.code || "",
      message: n.message,
      severity: String(n.incident?.severity || "info").toLowerCase(),
      isRead: n.isRead,
      timestamp:
        new Date(n.createdAt).toLocaleString("id-ID", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }) + " WIB",
      targetUrl: "incidents",
    }));

    return res.json(formatted);
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/notifications/:id/read
router.patch(
  "/:id/read",
  authenticateToken,
  authorizeRoles("super_admin", "admin_opd", "operator"),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      if (id === "all") {
        await prisma.notification.updateMany({
          where: { isRead: false },
          data: { isRead: true },
        });
      } else {
        const numericId = Number.parseInt(id, 10);
        if (!Number.isInteger(numericId) || numericId <= 0) {
          return res.status(400).json({ message: "ID notifikasi tidak valid." });
        }
        await prisma.notification.update({
          where: { id: numericId },
          data: { isRead: true },
        });
      }
      return res.json({ success: true });
    } catch (err) {
      if (err?.code === "P2025") {
        return res.status(404).json({ message: "Notifikasi tidak ditemukan." });
      }
      return next(err);
    }
  }
);

module.exports = router;
