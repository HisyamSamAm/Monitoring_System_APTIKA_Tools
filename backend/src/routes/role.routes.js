const express = require("express");
const router = express.Router();
const prisma = require("../shared/db/prisma");
const { authenticateToken, normalizeRoleKey } = require("../shared/middlewares/auth");
const { authorizeRoles } = require("../shared/middlewares/rbac");

const PERMISSIONS_BY_ROLE = {
  super_admin: ["Akses Penuh Sistem", "Kelola User & Role", "Kelola Aplikasi & Interval", "Kelola Status Aktif/Non-Aktif", "Kelola Integrasi & Retensi"],
  admin_opd: ["Baca Seluruh OPD", "Kelola Aplikasi OPD Sendiri", "Ubah Status Aktif/Non-Aktif OPD Sendiri", "Unduh Laporan"],
  operator: ["Baca Seluruh OPD", "Edit Interval Pengecekan", "Ubah Status Aktif/Non-Aktif Global", "Unduh Laporan"],
  executive: ["Dashboard & Ringkasan OPD (Read-Only)", "Laporan Uptime & SLA (Read-Only)", "Unduh Laporan"],
};

router.get("/", authenticateToken, authorizeRoles("super_admin"), async (_req, res, next) => {
  try {
    const roles = await prisma.role.findMany({
      include: { _count: { select: { users: true } } },
      orderBy: { id: "asc" },
    });
    const formatted = roles.map((r) => {
      const key = normalizeRoleKey(r.name);
      return {
        id: String(r.id),
        key,
        name: r.name,
        label: r.description || r.name,
        description: r.description || "",
        userCount: r._count?.users ?? 0,
        permissions: PERMISSIONS_BY_ROLE[key] || [],
      };
    });
    return res.json(formatted);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
