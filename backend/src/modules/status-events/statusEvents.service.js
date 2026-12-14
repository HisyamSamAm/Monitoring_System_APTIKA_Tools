const prisma = require("../../shared/db/prisma");
const { signScreenshotUrl } = require("../../shared/storage/screenshotStorage");
const { parseIntId } = require("../../shared/utils/id");
const { formatWibTime, formatDurationMinutes } = require("../../shared/utils/time");
const { recordAuditLog } = require("../audit/audit.service");

const ALLOWED_STATUSES = new Set(["open", "investigating", "resolved", "suppressed", "active"]);

function makeError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function formatStatusEventResponse(inc, screenshotUrl = null) {
  const rawStatus = String(inc.status || "open").toLowerCase();
  const normalizedStatus =
    rawStatus === "active" ? "open" : rawStatus === "selesai" ? "resolved" : rawStatus;
  const serviceStatus = normalizedStatus === "resolved" ? "ACTIVE" : "INACTIVE";
  return {
    ...inc,
    status: normalizedStatus,
    serviceStatus,
    ...(screenshotUrl ? { screenshotUrl } : {}),
  };
}

async function loadLatestScreenshotMap(appIds, db = prisma) {
  const map = new Map();
  if (!appIds.length || !db?.screenshot?.findMany) return map;
  try {
    const shots = await db.screenshot.findMany({
      where: { applicationId: { in: appIds } },
      orderBy: { createdAt: "desc" },
      distinct: ["applicationId"],
    });
    for (const s of shots || []) {
      const signed = signScreenshotUrl(s.id);
      if (signed) map.set(s.applicationId, signed);
    }
  } catch {
    // ignore optional screenshot enrichment failure
  }
  return map;
}

async function getEventDepartmentId(rawId, db = prisma) {
  const id = parseIntId(rawId);
  if (id === null) return null;
  const incident = await db.incident.findUnique({
    where: { id },
    include: { application: { select: { departmentId: true } } },
  });
  return incident?.application?.departmentId ?? null;
}

async function listStatusEvents(db = prisma) {
  const incidents = await db.incident.findMany({
    include: { application: { include: { department: true } } },
    orderBy: { createdAt: "desc" },
  });
  const appIds = [...new Set(incidents.map((i) => i.applicationId).filter(Boolean))];
  const shotMap = await loadLatestScreenshotMap(appIds, db);
  return incidents.map((inc) =>
    formatStatusEventResponse(inc, shotMap.get(inc.applicationId) || null)
  );
}

async function getStatusEventById(rawId, db = prisma) {
  const id = parseIntId(rawId);
  if (id === null) throw makeError(400, "ID status tidak valid.");

  const incident = await db.incident.findUnique({
    where: { id },
    include: { application: { include: { department: true } } },
  });
  if (!incident) throw makeError(404, "Data status tidak ditemukan.");

  const shotMap = await loadLatestScreenshotMap([incident.applicationId], db);
  return formatStatusEventResponse(incident, shotMap.get(incident.applicationId) || null);
}

async function createStatusEvent(payload = {}, user = null, db = prisma) {
  const applicationId = parseIntId(payload?.applicationId);
  if (applicationId === null) {
    throw makeError(400, "applicationId wajib berupa angka valid.");
  }

  const app = await db.application.findUnique({
    where: { id: applicationId },
    include: { department: true },
  });
  if (!app) throw makeError(404, "Aplikasi tidak ditemukan.");

  if (user?.roleKey === "admin_opd" && Number(user.departmentId) !== Number(app.departmentId)) {
    throw makeError(403, "Admin OPD hanya dapat mencatat status pada OPD miliknya.");
  }

  const now = new Date();
  const nowStr = formatWibTime(now);
  const initialNote = payload?.initialNote ? String(payload.initialNote).trim() : null;
  const timeline = [
    {
      time: nowStr,
      note: initialNote || "Status Non-Aktif dicatat oleh sistem monitoring.",
    },
  ];

  const newIncident = await db.incident.create({
    data: {
      ticketNumber: payload?.ticketNumber || undefined,
      applicationId,
      opdName: payload?.opdName || app.department?.name || null,
      severity: String(payload?.severity || "CRITICAL").toUpperCase(),
      status: "open",
      startedAt: now.toISOString(),
      duration: payload?.duration || "Berlangsung",
      rootCause: payload?.rootCause || null,
      cause: payload?.cause || payload?.rootCause || null,
      timeline,
    },
    include: { application: { include: { department: true } } },
  });

  return formatStatusEventResponse(newIncident);
}

async function updateStatusEvent(rawId, payload = {}, user = null, db = prisma) {
  const id = parseIntId(rawId);
  if (id === null) throw makeError(400, "ID status tidak valid.");

  const rawStatus = payload?.status ? String(payload.status).toLowerCase() : null;
  if (rawStatus && !ALLOWED_STATUSES.has(rawStatus)) {
    throw makeError(400, "Nilai status tidak valid.");
  }

  const incident = await db.incident.findUnique({
    where: { id },
    include: { application: true },
  });
  if (!incident) throw makeError(404, "Data status tidak ditemukan.");

  const nextStatus = rawStatus === "active" ? "open" : rawStatus || incident.status;
  const note = payload?.note ? String(payload.note).trim() : "";
  const now = new Date();
  const nowStr = formatWibTime(now);
  const updatedTimeline = Array.isArray(incident.timeline) ? [...incident.timeline] : [];

  if (note) {
    updatedTimeline.push({ time: nowStr, note });
  } else if (nextStatus === "resolved" && incident.status !== "resolved") {
    updatedTimeline.push({ time: nowStr, note: "Layanan ditandai kembali Aktif oleh operator." });
  }

  const updateData = {
    status: nextStatus,
    timeline: updatedTimeline,
  };

  if (nextStatus === "resolved") {
    updateData.resolvedAt = now;
    updateData.isSuppressed = false;
    updateData.duration = formatDurationMinutes(new Date(incident.createdAt || now), now);
  } else if (nextStatus === "suppressed") {
    updateData.isSuppressed = true;
  } else {
    updateData.isSuppressed = false;
  }

  const updated = await db.incident.update({
    where: { id },
    data: updateData,
    include: { application: { include: { department: true } } },
  });

  await recordAuditLog(db, {
    userId: user?.id,
    action: "UPDATE_SERVICE_STATUS",
    target: updated.application?.name || `Event #${updated.id}`,
    details: { id: updated.id, status: updated.status, note: note || undefined },
  });

  return formatStatusEventResponse(updated);
}

module.exports = {
  getEventDepartmentId,
  listStatusEvents,
  getStatusEventById,
  createStatusEvent,
  updateStatusEvent,
  formatStatusEventResponse,
};
