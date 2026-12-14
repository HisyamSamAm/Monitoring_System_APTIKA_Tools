const prisma = require("../../shared/db/prisma");
const { assertSafeTargetUrl } = require("../../shared/security/urlGuard");
const { signScreenshotUrl } = require("../../shared/storage/screenshotStorage");
const { parseIntId } = require("../../shared/utils/id");
const { getWibStartDate } = require("../../shared/utils/time");
const { recordAuditLog } = require("../audit/audit.service");
const { getSettings } = require("../settings/settings.service");
const { parseMonitoringConfig } = require("./applications.validator");

function makeError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function getApplicationDepartmentId(rawId, db = prisma) {
  const id = parseIntId(rawId);
  if (id === null) return null;
  const app = await db.application.findUnique({
    where: { id },
    select: { departmentId: true },
  });
  return app?.departmentId ?? null;
}

async function listBotApplications(db = prisma) {
  return db.application.findMany({
    where: { isActive: true },
    select: { name: true, url: true, status: true },
    orderBy: { name: "asc" },
  });
}

async function listApplications({ opdCode } = {}, db = prisma) {
  const since30d = getWibStartDate(30);
  const cleanOpd = String(opdCode || "").trim().toLowerCase();
  const hasOpdFilter = Boolean(cleanOpd && cleanOpd !== "all");

  const appQuery = {
    include: { department: true },
    orderBy: { name: "asc" },
  };
  if (hasOpdFilter) {
    appQuery.where = {
      department: { code: { equals: cleanOpd, mode: "insensitive" } },
    };
  }

  const apps = await db.application.findMany(appQuery);
  if (hasOpdFilter && apps.length === 0) return [];

  const appIds = apps.map((a) => a.id);
  const summaryWhere = hasOpdFilter
    ? { date: { gte: since30d }, applicationId: { in: appIds } }
    : { date: { gte: since30d } };
  const screenshotQuery = {
    orderBy: { createdAt: "desc" },
    distinct: ["applicationId"],
    ...(hasOpdFilter ? { where: { applicationId: { in: appIds } } } : {}),
  };

  const [summaries, screenshots] = await Promise.all([
    db.uptimeDailySummary?.findMany
      ? db.uptimeDailySummary
          .findMany({ where: summaryWhere, orderBy: { date: "asc" } })
          .catch(() => [])
      : Promise.resolve([]),
    db.screenshot?.findMany
      ? db.screenshot.findMany(screenshotQuery).catch(() => [])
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

  return apps.map((app) => {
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
}

async function resolveDepartmentId(body, user, db = prisma) {
  if (user?.roleKey === "admin_opd") {
    return user.departmentId ? Number(user.departmentId) : null;
  }

  const rawDeptId = body?.departmentId;
  if (rawDeptId !== undefined && rawDeptId !== null && rawDeptId !== "") {
    const parsed = parseIntId(rawDeptId);
    if (parsed === null) return { error: "departmentId tidak valid." };
    return parsed;
  }

  const rawCode = String(body?.departmentCode || "").trim().toLowerCase();
  if (rawCode) {
    let dept = await db.department.findFirst({
      where: { code: { equals: rawCode, mode: "insensitive" } },
    });
    if (!dept) {
      const deptName = String(body?.departmentName || rawCode.toUpperCase()).trim();
      dept = await db.department.create({
        data: { code: rawCode, name: deptName },
      });
    }
    return dept.id;
  }

  return { error: "Perangkat Daerah (departmentId atau departmentCode) wajib dipilih." };
}

async function createApplication(body = {}, user = null, db = prisma) {
  const name = String(body?.name || "").trim();
  const url = String(body?.url || "").trim();
  const monitoringType = String(body?.monitoringType || "HTTP").trim().toUpperCase();

  if (!name || !url) {
    throw makeError(400, "Nama aplikasi dan URL wajib diisi.");
  }

  try {
    await assertSafeTargetUrl(url);
  } catch (err) {
    throw makeError(400, err.message);
  }

  let defaultIntervalSeconds;
  let defaultSlaTarget;
  const needsDefaultInterval =
    body?.intervalSeconds === undefined || body?.intervalSeconds === null || body?.intervalSeconds === "";
  const needsDefaultSla =
    body?.slaTargetPercent === undefined || body?.slaTargetPercent === null || body?.slaTargetPercent === "";
  if (needsDefaultInterval || needsDefaultSla) {
    const settings = await getSettings(db);
    defaultIntervalSeconds = settings.defaultIntervalSeconds;
    defaultSlaTarget = settings.defaultSlaTarget;
  }

  const cfg = parseMonitoringConfig(body, {
    isCreate: true,
    defaultIntervalSeconds,
    defaultSlaTarget,
  });
  if (cfg.error) {
    throw makeError(400, cfg.error);
  }

  const resolved = await resolveDepartmentId(body, user, db);
  if (!resolved || typeof resolved === "object") {
    throw makeError(400, resolved?.error || "Perangkat Daerah (OPD) tidak valid.");
  }

  const newApp = await db.application.create({
    data: {
      name,
      url,
      monitoringType,
      departmentId: resolved,
      isActive: body?.isActive !== false,
      ...cfg,
    },
    include: { department: true },
  });

  await recordAuditLog(db, {
    userId: user?.id,
    action: "CREATE_APPLICATION",
    target: newApp.name,
    details: { id: newApp.id, url: newApp.url, intervalSeconds: newApp.intervalSeconds },
  });

  return newApp;
}

async function updateApplication(rawId, body = {}, user = null, db = prisma) {
  const id = parseIntId(rawId);
  if (id === null) {
    throw makeError(400, "ID aplikasi tidak valid.");
  }

  const cfg = parseMonitoringConfig(body, { isCreate: false });
  if (cfg.error) {
    throw makeError(400, cfg.error);
  }

  const data = { ...cfg };
  if (body?.name !== undefined) data.name = String(body.name).trim();
  if (body?.url !== undefined) {
    const url = String(body.url).trim();
    try {
      await assertSafeTargetUrl(url);
    } catch (err) {
      throw makeError(400, err.message);
    }
    data.url = url;
  }
  if (body?.monitoringType !== undefined) {
    data.monitoringType = String(body.monitoringType).trim().toUpperCase();
  }
  if (body?.isActive !== undefined) {
    data.isActive = Boolean(body.isActive);
  }
  if (body?.departmentId !== undefined && user?.roleKey === "super_admin") {
    const deptId = parseIntId(body.departmentId);
    if (deptId === null) throw makeError(400, "departmentId tidak valid.");
    data.departmentId = deptId;
  }

  try {
    const updatedApp = await db.application.update({
      where: { id },
      data,
      include: { department: true },
    });

    await recordAuditLog(db, {
      userId: user?.id,
      action: "UPDATE_APPLICATION",
      target: updatedApp.name,
      details: { id: updatedApp.id, fields: Object.keys(data) },
    });

    return updatedApp;
  } catch (error) {
    if (error?.code === "P2025") {
      throw makeError(404, "Aplikasi tidak ditemukan.");
    }
    throw error;
  }
}

async function deleteApplication(rawId, user = null, db = prisma) {
  const id = parseIntId(rawId);
  if (id === null) {
    throw makeError(400, "ID aplikasi tidak valid.");
  }

  try {
    await db.application.delete({ where: { id } });
    await recordAuditLog(db, {
      userId: user?.id,
      action: "DELETE_APPLICATION",
      target: `Application #${id}`,
      details: { id },
    });
  } catch (error) {
    if (error?.code === "P2025") {
      throw makeError(404, "Aplikasi tidak ditemukan.");
    }
    throw error;
  }
}

module.exports = {
  getApplicationDepartmentId,
  listBotApplications,
  listApplications,
  createApplication,
  updateApplication,
  deleteApplication,
};
