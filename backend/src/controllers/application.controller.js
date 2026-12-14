const prisma = require("../shared/db/prisma");
const { assertSafeTargetUrl } = require("../shared/security/urlGuard");
const { signScreenshotUrl } = require("../shared/storage/screenshotStorage");
const { recordAuditLog } = require("../modules/audit/audit.service");

const ALLOWED_APP_STATUSES = new Set(["ONLINE", "WARNING", "OFFLINE", "MAINTENANCE"]);

function parseIntId(raw) {
  const n = Number.parseInt(String(raw), 10);
  return Number.isInteger(n) && n > 0 && String(n) === String(raw).trim() ? n : null;
}

function parseMonitoringConfig(body, isCreate = false) {
  const result = {};

  if (body?.intervalSeconds !== undefined) {
    const val = Number(body.intervalSeconds);
    if (!Number.isInteger(val) || val < 30 || val > 86400) {
      return { error: "Interval pengecekan (intervalSeconds) harus berupa bilangan bulat antara 30 hingga 86400 detik." };
    }
    result.intervalSeconds = val;
  } else if (isCreate) {
    result.intervalSeconds = 300;
  }

  if (body?.slaTargetPercent !== undefined) {
    const sla = Number(body.slaTargetPercent);
    if (!Number.isFinite(sla) || sla < 90 || sla > 100) {
      return { error: "Target SLA (slaTargetPercent) harus berada di antara 90 dan 100." };
    }
    result.slaTargetPercent = Number(sla.toFixed(2));
  }

  if (body?.expectedKeyword !== undefined) {
    const kw = String(body.expectedKeyword || "").trim();
    if (kw.length > 100) {
      return { error: "expectedKeyword maksimal 100 karakter." };
    }
    result.expectedKeyword = kw || null;
  }

  if (body?.followRedirects !== undefined) {
    result.followRedirects = Boolean(body.followRedirects);
  }

  if (body?.acceptedStatuses !== undefined) {
    if (!Array.isArray(body.acceptedStatuses)) {
      return { error: "acceptedStatuses harus berupa array kode HTTP (mis. ['401','403'])." };
    }
    const cleaned = body.acceptedStatuses.map((s) => String(s).trim()).filter(Boolean);
    if (cleaned.some((s) => !/^[1-5]\d{2}$/.test(s))) {
      return { error: "Setiap nilai acceptedStatuses harus berupa kode HTTP 3 digit (100-599)." };
    }
    result.acceptedStatuses = cleaned;
  }

  if (body?.status !== undefined) {
    const st = String(body.status).trim().toUpperCase();
    if (!ALLOWED_APP_STATUSES.has(st)) {
      return { error: "Nilai status aplikasi tidak valid." };
    }
    result.status = st;
  }

  return result;
}

async function resolveDepartmentId(req) {
  if (req.user?.roleKey === "admin_opd") {
    return req.user.departmentId ? Number(req.user.departmentId) : null;
  }

  const rawDeptId = req.body?.departmentId;
  if (rawDeptId !== undefined && rawDeptId !== null && rawDeptId !== "") {
    const parsed = parseIntId(rawDeptId);
    if (!parsed) return { error: "departmentId tidak valid." };
    return parsed;
  }

  const rawCode = String(req.body?.departmentCode || "").trim().toLowerCase();
  if (rawCode) {
    let dept = await prisma.department.findFirst({
      where: { code: { equals: rawCode, mode: "insensitive" } },
    });
    if (!dept) {
      const deptName = String(req.body?.departmentName || rawCode.toUpperCase()).trim();
      dept = await prisma.department.create({
        data: { code: rawCode, name: deptName },
      });
    }
    return dept.id;
  }

  return { error: "Perangkat Daerah (departmentId atau departmentCode) wajib dipilih." };
}

const getAllApplications = async (_req, res, next) => {
  try {
    const since30d = new Date();
    since30d.setHours(0, 0, 0, 0);
    since30d.setDate(since30d.getDate() - 29);

    const [apps, summaries, screenshots] = await Promise.all([
      prisma.application.findMany({
        include: { department: true },
        orderBy: { name: "asc" },
      }),
      prisma.uptimeDailySummary?.findMany
        ? prisma.uptimeDailySummary.findMany({
            where: { date: { gte: since30d } },
            orderBy: { date: "asc" },
          }).catch(() => [])
        : Promise.resolve([]),
      prisma.screenshot?.findMany
        ? prisma.screenshot.findMany({
            orderBy: { createdAt: "desc" },
            distinct: ["applicationId"],
          }).catch(() => [])
        : Promise.resolve([]),
    ]);

    const summariesByApp = new Map();
    for (const s of summaries || []) {
      if (!summariesByApp.has(s.applicationId)) summariesByApp.set(s.applicationId, []);
      summariesByApp.get(s.applicationId).push(s);
    }

    const latestShotByApp = new Map();
    for (const shot of screenshots || []) {
      if (!latestShotByApp.has(shot.applicationId)) {
        latestShotByApp.set(shot.applicationId, signScreenshotUrl(shot.id));
      }
    }

    const enriched = apps.map((app) => {
      const appSummaries = summariesByApp.get(app.id) || [];
      let totalChecks = 0;
      let okChecks = 0;
      const history30d = appSummaries.map((s) => {
        totalChecks += Number(s.totalChecks || 0);
        okChecks += Number(s.successfulChecks || 0);
        const pct = Number(s.uptimePercentage ?? 0);
        const status = pct >= 99 ? "online" : pct >= 90 ? "warning" : "offline";
        return {
          date: new Date(s.date).toISOString().slice(0, 10),
          status,
          uptimePercent: Number(pct.toFixed(2)),
        };
      });

      const uptimePercent =
        totalChecks > 0 ? Number(((okChecks / totalChecks) * 100).toFixed(2)) : null;

      return {
        ...app,
        uptimePercent,
        history30d,
        latestScreenshotUrl: latestShotByApp.get(app.id) || null,
      };
    });

    return res.json({ success: true, data: enriched });
  } catch (error) {
    return next(error);
  }
};

const createApplication = async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim();
    const url = String(req.body?.url || "").trim();
    const monitoringType = String(req.body?.monitoringType || "HTTP").trim().toUpperCase();

    if (!name || !url) {
      return res.status(400).json({ success: false, message: "Nama aplikasi dan URL wajib diisi." });
    }

    try {
      await assertSafeTargetUrl(url);
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }

    const cfg = parseMonitoringConfig(req.body, true);
    if (cfg.error) {
      return res.status(400).json({ success: false, message: cfg.error });
    }

    const resolved = await resolveDepartmentId(req);
    if (!resolved || typeof resolved === "object") {
      return res.status(400).json({
        success: false,
        message: resolved?.error || "Perangkat Daerah (OPD) tidak valid.",
      });
    }

    const newApp = await prisma.application.create({
      data: {
        name,
        url,
        monitoringType,
        departmentId: resolved,
        isActive: req.body?.isActive !== false,
        ...cfg,
      },
      include: { department: true },
    });

    await recordAuditLog(prisma, {
      userId: req.user?.id,
      action: "CREATE_APPLICATION",
      target: newApp.name,
      details: { id: newApp.id, url: newApp.url, intervalSeconds: newApp.intervalSeconds },
    });

    return res.status(201).json({
      success: true,
      message: "Aplikasi berhasil ditambahkan.",
      data: newApp,
    });
  } catch (error) {
    return next(error);
  }
};

const updateApplication = async (req, res, next) => {
  try {
    const id = parseIntId(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: "ID aplikasi tidak valid." });
    }

    const cfg = parseMonitoringConfig(req.body, false);
    if (cfg.error) {
      return res.status(400).json({ success: false, message: cfg.error });
    }

    const data = { ...cfg };
    if (req.body?.name !== undefined) data.name = String(req.body.name).trim();
    if (req.body?.url !== undefined) {
      const url = String(req.body.url).trim();
      try {
        await assertSafeTargetUrl(url);
      } catch (err) {
        return res.status(400).json({ success: false, message: err.message });
      }
      data.url = url;
    }
    if (req.body?.monitoringType !== undefined) {
      data.monitoringType = String(req.body.monitoringType).trim().toUpperCase();
    }
    if (req.body?.isActive !== undefined) {
      data.isActive = Boolean(req.body.isActive);
    }
    if (req.body?.departmentId !== undefined && req.user?.roleKey === "super_admin") {
      const deptId = parseIntId(req.body.departmentId);
      if (!deptId) return res.status(400).json({ success: false, message: "departmentId tidak valid." });
      data.departmentId = deptId;
    }

    const updatedApp = await prisma.application.update({
      where: { id },
      data,
      include: { department: true },
    });

    await recordAuditLog(prisma, {
      userId: req.user?.id,
      action: "UPDATE_APPLICATION",
      target: updatedApp.name,
      details: { id: updatedApp.id, fields: Object.keys(data) },
    });

    return res.json({ success: true, message: "Aplikasi berhasil diperbarui.", data: updatedApp });
  } catch (error) {
    if (error?.code === "P2025") {
      return res.status(404).json({ success: false, message: "Aplikasi tidak ditemukan." });
    }
    return next(error);
  }
};

const deleteApplication = async (req, res, next) => {
  try {
    const id = parseIntId(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: "ID aplikasi tidak valid." });
    }
    await prisma.application.delete({ where: { id } });
    await recordAuditLog(prisma, {
      userId: req.user?.id,
      action: "DELETE_APPLICATION",
      target: `Application #${id}`,
      details: { id },
    });
    return res.json({ success: true, message: "Aplikasi berhasil dihapus." });
  } catch (error) {
    if (error?.code === "P2025") {
      return res.status(404).json({ success: false, message: "Aplikasi tidak ditemukan." });
    }
    return next(error);
  }
};

module.exports = {
  parseIntId,
  parseMonitoringConfig,
  getAllApplications,
  createApplication,
  updateApplication,
  deleteApplication,
};
