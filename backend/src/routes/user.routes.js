const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const prisma = require("../shared/db/prisma");
const { authenticateToken, normalizeRoleKey } = require("../shared/middlewares/auth");
const { authorizeRoles } = require("../shared/middlewares/rbac");
const { recordAuditLog } = require("../modules/audit/audit.service");

const ROLE_KEY_TO_DB_NAME = {
  super_admin: "ADMIN",
  admin: "ADMIN",
  admin_opd: "ADMIN_OPD",
  operator_opd: "ADMIN_OPD",
  operator: "OPERATOR",
  executive: "PIMPINAN",
  pimpinan: "PIMPINAN",
};

const ROLE_LABELS = {
  super_admin: "Super Admin APTIKA",
  admin_opd: "Admin Perangkat Daerah",
  operator: "Operator Monitoring",
  executive: "Eksekutif Viewer",
};

function formatUserRow(u) {
  const roleKey = normalizeRoleKey(u.role?.name);
  const formattedLastLogin = u.lastLoginAt
    ? new Date(u.lastLoginAt).toLocaleString("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }) + " WIB"
    : "Belum pernah login";

  return {
    id: String(u.id),
    name: u.name,
    email: u.email,
    username: u.email.split("@")[0],
    role: roleKey,
    roleId: u.roleId,
    roleName: u.role?.name || "PIMPINAN",
    roleLabel: ROLE_LABELS[roleKey] || u.role?.name || "Eksekutif Viewer",
    departmentId: u.departmentId ?? null,
    opdCode: u.department?.code || "",
    opdName: u.department?.name || "Seluruh OPD",
    isActive: u.isActive ?? true,
    lastLogin: formattedLastLogin,
    lastLoginAt: formattedLastLogin,
  };
}

router.use(authenticateToken, authorizeRoles("super_admin"));

// GET /api/users
router.get("/", async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      include: { role: true, department: true },
      orderBy: { id: "asc" },
    });
    return res.json(users.map(formatUserRow));
  } catch (err) {
    return next(err);
  }
});

// POST /api/users
router.post("/", async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const rawRole = String(req.body?.role || "operator").trim().toLowerCase();

    if (!name || !email || !email.includes("@")) {
      return res.status(400).json({ message: "Nama dan email valid wajib diisi." });
    }
    if (password.length < 8) {
      return res.status(400).json({ message: "Password wajib diisi minimal 8 karakter." });
    }

    const dbRoleName = ROLE_KEY_TO_DB_NAME[rawRole];
    if (!dbRoleName) {
      return res.status(400).json({ message: "Role tidak dikenal." });
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({ message: "Email sudah terdaftar." });
    }

    let departmentId = req.body?.departmentId ? Number.parseInt(req.body.departmentId, 10) : null;
    if (!departmentId && req.body?.opdCode) {
      const dept = await prisma.department.findFirst({
        where: { code: { equals: String(req.body.opdCode).trim(), mode: "insensitive" } },
      });
      if (dept) departmentId = dept.id;
    }

    const roleRow = await prisma.role.upsert({
      where: { name: dbRoleName },
      update: {},
      create: { name: dbRoleName, description: ROLE_LABELS[normalizeRoleKey(dbRoleName)] || dbRoleName },
    });

    const hashedPassword = await bcrypt.hash(password, 10);
    const created = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        roleId: roleRow.id,
        departmentId,
        isActive: req.body?.isActive !== false,
      },
      include: { role: true, department: true },
    });

    await recordAuditLog(prisma, {
      userId: req.user?.id,
      action: "CREATE_USER",
      target: created.email,
      details: { id: created.id, role: dbRoleName, departmentId },
    });

    return res.status(201).json(formatUserRow(created));
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/users/:id
router.patch("/:id", async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: "ID user tidak valid." });
    }

    const data = {};
    if (req.body?.name !== undefined) data.name = String(req.body.name).trim();
    if (req.body?.isActive !== undefined) data.isActive = Boolean(req.body.isActive);

    if (req.body?.password !== undefined && String(req.body.password).length > 0) {
      if (String(req.body.password).length < 8) {
        return res.status(400).json({ message: "Password baru minimal 8 karakter." });
      }
      data.password = await bcrypt.hash(String(req.body.password), 10);
    }

    if (req.body?.role !== undefined) {
      const dbRoleName = ROLE_KEY_TO_DB_NAME[String(req.body.role).trim().toLowerCase()];
      if (!dbRoleName) return res.status(400).json({ message: "Role tidak dikenal." });
      const roleRow = await prisma.role.upsert({
        where: { name: dbRoleName },
        update: {},
        create: { name: dbRoleName, description: ROLE_LABELS[normalizeRoleKey(dbRoleName)] || dbRoleName },
      });
      data.roleId = roleRow.id;
    }

    if (req.body?.departmentId !== undefined) {
      data.departmentId = req.body.departmentId ? Number.parseInt(req.body.departmentId, 10) : null;
    } else if (req.body?.opdCode !== undefined) {
      const code = String(req.body.opdCode || "").trim();
      if (!code) {
        data.departmentId = null;
      } else {
        const dept = await prisma.department.findFirst({
          where: { code: { equals: code, mode: "insensitive" } },
        });
        data.departmentId = dept ? dept.id : null;
      }
    }

    const updated = await prisma.user.update({
      where: { id },
      data,
      include: { role: true, department: true },
    });

    await recordAuditLog(prisma, {
      userId: req.user?.id,
      action: "UPDATE_USER",
      target: updated.email,
      details: { id: updated.id, fields: Object.keys(data).filter((k) => k !== "password") },
    });

    return res.json(formatUserRow(updated));
  } catch (err) {
    if (err?.code === "P2025") {
      return res.status(404).json({ message: "Pengguna tidak ditemukan." });
    }
    return next(err);
  }
});

module.exports = router;
