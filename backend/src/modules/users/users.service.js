const bcrypt = require("bcryptjs");
const prisma = require("../../shared/db/prisma");
const { normalizeRoleKey } = require("../../shared/middlewares/auth");
const { parseIntId } = require("../../shared/utils/id");
const { formatWibDateTime } = require("../../shared/utils/time");
const { recordAuditLog } = require("../audit/audit.service");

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

const PERMISSIONS_BY_ROLE = {
  super_admin: [
    "Akses Penuh Sistem",
    "Kelola User & Role",
    "Kelola Aplikasi & Interval",
    "Kelola Status Aktif/Non-Aktif",
    "Kelola Integrasi & Retensi",
  ],
  admin_opd: [
    "Baca Seluruh OPD",
    "Kelola Aplikasi OPD Sendiri",
    "Ubah Status Aktif/Non-Aktif OPD Sendiri",
    "Unduh Laporan",
  ],
  operator: [
    "Baca Seluruh OPD",
    "Edit Interval Pengecekan",
    "Ubah Status Aktif/Non-Aktif Global",
    "Unduh Laporan",
  ],
  executive: [
    "Dashboard & Ringkasan OPD (Read-Only)",
    "Laporan Uptime & SLA (Read-Only)",
    "Unduh Laporan",
  ],
};

const SCOPE_DESCRIPTION_BY_ROLE = {
  super_admin: "Seluruh OPD & seluruh modul konfigurasi sistem",
  admin_opd: "Baca seluruh OPD; kelola aplikasi & status khusus OPD sendiri",
  operator: "Monitoring & manajemen status operasional seluruh OPD",
  executive: "Akses baca (read-only) dashboard, ringkasan OPD, dan laporan SLA",
};

function makeError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function formatUserRow(u) {
  const roleKey = normalizeRoleKey(u.role?.name);
  const formattedLastLogin = u.lastLoginAt
    ? formatWibDateTime(u.lastLoginAt)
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

async function listUsers(db = prisma) {
  const users = await db.user.findMany({
    include: { role: true, department: true },
    orderBy: { id: "asc" },
  });
  return users.map(formatUserRow);
}

async function createUser(payload = {}, actorId = null, db = prisma) {
  const name = String(payload?.name || "").trim();
  const email = String(payload?.email || "").trim().toLowerCase();
  const password = String(payload?.password || "");
  const rawRole = String(payload?.role || "operator").trim().toLowerCase();

  if (!name || !email || !email.includes("@")) {
    throw makeError(400, "Nama dan email valid wajib diisi.");
  }
  if (password.length < 8) {
    throw makeError(400, "Password wajib diisi minimal 8 karakter.");
  }

  const dbRoleName = ROLE_KEY_TO_DB_NAME[rawRole];
  if (!dbRoleName) {
    throw makeError(400, "Role tidak dikenal.");
  }

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    throw makeError(409, "Email sudah terdaftar.");
  }

  let departmentId = payload?.departmentId ? parseIntId(payload.departmentId) : null;
  if (!departmentId && payload?.opdCode) {
    const dept = await db.department.findFirst({
      where: { code: { equals: String(payload.opdCode).trim(), mode: "insensitive" } },
    });
    if (dept) departmentId = dept.id;
  }

  const roleRow = await db.role.upsert({
    where: { name: dbRoleName },
    update: {},
    create: { name: dbRoleName, description: ROLE_LABELS[normalizeRoleKey(dbRoleName)] || dbRoleName },
  });

  const hashedPassword = await bcrypt.hash(password, 10);
  const created = await db.user.create({
    data: {
      name,
      email,
      password: hashedPassword,
      roleId: roleRow.id,
      departmentId,
      isActive: payload?.isActive !== false,
    },
    include: { role: true, department: true },
  });

  await recordAuditLog(db, {
    userId: actorId,
    action: "CREATE_USER",
    target: created.email,
    details: { id: created.id, role: dbRoleName, departmentId },
  });

  return formatUserRow(created);
}

async function updateUser(rawId, payload = {}, actorId = null, db = prisma) {
  const id = parseIntId(rawId);
  if (id === null) {
    throw makeError(400, "ID user tidak valid.");
  }

  const data = {};
  if (payload?.name !== undefined) data.name = String(payload.name).trim();
  if (payload?.isActive !== undefined) data.isActive = Boolean(payload.isActive);

  if (payload?.password !== undefined && String(payload.password).length > 0) {
    if (String(payload.password).length < 8) {
      throw makeError(400, "Password baru minimal 8 karakter.");
    }
    data.password = await bcrypt.hash(String(payload.password), 10);
  }

  if (payload?.role !== undefined) {
    const dbRoleName = ROLE_KEY_TO_DB_NAME[String(payload.role).trim().toLowerCase()];
    if (!dbRoleName) throw makeError(400, "Role tidak dikenal.");
    const roleRow = await db.role.upsert({
      where: { name: dbRoleName },
      update: {},
      create: { name: dbRoleName, description: ROLE_LABELS[normalizeRoleKey(dbRoleName)] || dbRoleName },
    });
    data.roleId = roleRow.id;
  }

  if (payload?.departmentId !== undefined) {
    data.departmentId = payload.departmentId ? parseIntId(payload.departmentId) : null;
  } else if (payload?.opdCode !== undefined) {
    const code = String(payload.opdCode || "").trim();
    if (!code) {
      data.departmentId = null;
    } else {
      const dept = await db.department.findFirst({
        where: { code: { equals: code, mode: "insensitive" } },
      });
      data.departmentId = dept ? dept.id : null;
    }
  }

  try {
    const updated = await db.user.update({
      where: { id },
      data,
      include: { role: true, department: true },
    });

    await recordAuditLog(db, {
      userId: actorId,
      action: "UPDATE_USER",
      target: updated.email,
      details: { id: updated.id, fields: Object.keys(data).filter((k) => k !== "password") },
    });

    return formatUserRow(updated);
  } catch (err) {
    if (err?.code === "P2025") {
      throw makeError(404, "Pengguna tidak ditemukan.");
    }
    throw err;
  }
}

async function listRoles(db = prisma) {
  const roles = await db.role.findMany({
    include: { _count: { select: { users: true } } },
    orderBy: { id: "asc" },
  });
  return roles.map((r) => {
    const key = normalizeRoleKey(r.name);
    return {
      id: String(r.id),
      key,
      name: r.name,
      label: r.description || r.name,
      description: r.description || "",
      scopeDescription: SCOPE_DESCRIPTION_BY_ROLE[key] || SCOPE_DESCRIPTION_BY_ROLE.executive,
      userCount: r._count?.users ?? 0,
      permissions: PERMISSIONS_BY_ROLE[key] || [],
    };
  });
}

module.exports = {
  listUsers,
  createUser,
  updateUser,
  listRoles,
  formatUserRow,
};
