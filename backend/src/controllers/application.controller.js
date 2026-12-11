const prisma = require("../db/prisma");
const { assertSafeTargetUrl } = require("../security/urlGuard");

function parseIntId(raw) {
  const n = Number.parseInt(String(raw), 10);
  return Number.isInteger(n) && n > 0 && String(n) === String(raw).trim() ? n : null;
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

    const data = {};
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
  getAllApplications,
  createApplication,
  updateApplication,
  deleteApplication,
};
