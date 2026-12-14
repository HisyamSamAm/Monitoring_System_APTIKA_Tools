const prisma = require("../shared/db/prisma");
const { signScreenshotUrl } = require("../shared/storage/screenshotStorage");
const { recordAuditLog } = require("../modules/audit/audit.service");

function parseIntId(raw) {
  const n = Number.parseInt(String(raw), 10);
  return Number.isInteger(n) && n > 0 && String(n) === String(raw).trim() ? n : null;
}

function formatDurationMinutes(startedAt, endedAt) {
  const diffMs = Math.max(0, endedAt.getTime() - startedAt.getTime());
  const mins = Math.max(1, Math.round(diffMs / 60000));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h} jam ${m} mnt` : `${h} jam`;
  }
  return `${mins} mnt`;
}

function formatIncidentResponse(inc, screenshotUrl = null) {
  const rawStatus = String(inc.status || "open").toLowerCase();
  const normalizedStatus = rawStatus === "active" ? "open" : rawStatus === "selesai" ? "resolved" : rawStatus;
  const serviceStatus = normalizedStatus === "resolved" ? "ACTIVE" : "INACTIVE";
  return {
    ...inc,
    status: normalizedStatus,
    serviceStatus,
    ...(screenshotUrl ? { screenshotUrl } : {}),
  };
}

async function loadLatestScreenshotMap(appIds) {
  const map = new Map();
  if (!appIds.length || !prisma.screenshot?.findMany) return map;
  try {
    const shots = await prisma.screenshot.findMany({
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

exports.getIncidents = async (_req, res, next) => {
  try {
    const incidents = await prisma.incident.findMany({
      include: { application: { include: { department: true } } },
      orderBy: { createdAt: "desc" },
    });
    const appIds = [...new Set(incidents.map((i) => i.applicationId).filter(Boolean))];
    const shotMap = await loadLatestScreenshotMap(appIds);
    return res.json(incidents.map((inc) => formatIncidentResponse(inc, shotMap.get(inc.applicationId) || null)));
  } catch (error) {
    return next(error);
  }
};

exports.getIncidentById = async (req, res, next) => {
  try {
    const id = parseIntId(req.params.id);
    if (!id) return res.status(400).json({ message: "ID status tidak valid." });

    const incident = await prisma.incident.findUnique({
      where: { id },
      include: { application: { include: { department: true } } },
    });
    if (!incident) return res.status(404).json({ message: "Data status tidak ditemukan." });
    const shotMap = await loadLatestScreenshotMap([incident.applicationId]);
    return res.json(formatIncidentResponse(incident, shotMap.get(incident.applicationId) || null));
  } catch (error) {
    return next(error);
  }
};

exports.createIncident = async (req, res, next) => {
  try {
    const applicationId = parseIntId(req.body?.applicationId);
    if (!applicationId) {
      return res.status(400).json({ message: "applicationId wajib berupa angka valid." });
    }

    const app = await prisma.application.findUnique({
      where: { id: applicationId },
      include: { department: true },
    });
    if (!app) return res.status(404).json({ message: "Aplikasi tidak ditemukan." });

    if (req.user?.roleKey === "admin_opd" && Number(req.user.departmentId) !== Number(app.departmentId)) {
      return res.status(403).json({ message: "Admin OPD hanya dapat mencatat status pada OPD miliknya." });
    }

    const now = new Date();
    const nowStr =
      now.toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" }) + " WIB";
    const initialNote = req.body?.initialNote ? String(req.body.initialNote).trim() : null;
    const timeline = [
      {
        time: nowStr,
        note: initialNote || "Status Non-Aktif dicatat oleh sistem monitoring.",
      },
    ];

    const newIncident = await prisma.incident.create({
      data: {
        ticketNumber: req.body?.ticketNumber || undefined,
        applicationId,
        opdName: req.body?.opdName || app.department?.name || null,
        severity: String(req.body?.severity || "CRITICAL").toUpperCase(),
        status: "open",
        startedAt: now.toISOString(),
        duration: req.body?.duration || "Berlangsung",
        rootCause: req.body?.rootCause || null,
        cause: req.body?.cause || req.body?.rootCause || null,
        timeline,
      },
      include: { application: { include: { department: true } } },
    });

    return res.status(201).json(formatIncidentResponse(newIncident));
  } catch (error) {
    return next(error);
  }
};

exports.updateIncidentStatus = async (req, res, next) => {
  try {
    const id = parseIntId(req.params.id);
    if (!id) return res.status(400).json({ message: "ID status tidak valid." });

    const allowedStatuses = new Set(["open", "investigating", "resolved", "suppressed", "active"]);
    const rawStatus = req.body?.status ? String(req.body.status).toLowerCase() : null;
    if (rawStatus && !allowedStatuses.has(rawStatus)) {
      return res.status(400).json({ message: "Nilai status tidak valid." });
    }

    const incident = await prisma.incident.findUnique({
      where: { id },
      include: { application: true },
    });
    if (!incident) return res.status(404).json({ message: "Data status tidak ditemukan." });

    const nextStatus = rawStatus === "active" ? "open" : rawStatus || incident.status;
    const note = req.body?.note ? String(req.body.note).trim() : "";
    const now = new Date();
    const nowStr =
      now.toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" }) + " WIB";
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

    const updated = await prisma.incident.update({
      where: { id },
      data: updateData,
      include: { application: { include: { department: true } } },
    });

    await recordAuditLog(prisma, {
      userId: req.user?.id,
      action: "UPDATE_SERVICE_STATUS",
      target: updated.application?.name || `Event #${updated.id}`,
      details: { id: updated.id, status: updated.status, note: note || undefined },
    });

    return res.json(formatIncidentResponse(updated));
  } catch (error) {
    return next(error);
  }
};

exports.parseIntId = parseIntId;
exports.formatIncidentResponse = formatIncidentResponse;
