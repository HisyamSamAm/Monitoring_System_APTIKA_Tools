const prisma = require("../../shared/db/prisma");
const { parseIntId } = require("../../shared/utils/id");
const { formatWibDateTime } = require("../../shared/utils/time");

function makeError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function listNotifications(db = prisma) {
  const notifs = await db.notification.findMany({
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

  return notifs.map((n) => ({
    id: String(n.id),
    title: n.incident?.application?.name || "Sistem Monitoring APTIKA",
    opdCode: n.incident?.application?.department?.code || "",
    message: n.message,
    severity: String(n.incident?.severity || "info").toLowerCase(),
    isRead: n.isRead,
    timestamp: formatWibDateTime(n.createdAt),
    targetUrl: "/status",
  }));
}

async function markNotificationRead(idParam, db = prisma) {
  if (idParam === "all") {
    await db.notification.updateMany({
      where: { isRead: false },
      data: { isRead: true },
    });
    return { success: true };
  }

  const numericId = parseIntId(idParam);
  if (numericId === null) {
    throw makeError(400, "ID notifikasi tidak valid.");
  }

  try {
    await db.notification.update({
      where: { id: numericId },
      data: { isRead: true },
    });
    return { success: true };
  } catch (err) {
    if (err?.code === "P2025") {
      throw makeError(404, "Notifikasi tidak ditemukan.");
    }
    throw err;
  }
}

module.exports = { listNotifications, markNotificationRead };
