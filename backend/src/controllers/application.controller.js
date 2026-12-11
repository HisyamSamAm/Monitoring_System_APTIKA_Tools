const prisma = require("../db/prisma");
const { assertSafeTargetUrl } = require("../security/urlGuard");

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
    const apps = await prisma.application.findMany({
      include: { department: true },
      orderBy: { name: "asc" },
    });
    return res.json({ success: true, data: apps });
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
