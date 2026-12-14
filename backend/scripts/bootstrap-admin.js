require("dotenv").config();
const bcrypt = require("bcryptjs");
const defaultPrisma = require("../src/shared/db/prisma");

const CANONICAL_ROLES = [
  { name: "ADMIN", description: "Super Admin APTIKA" },
  { name: "ADMIN_OPD", description: "Admin Perangkat Daerah" },
  { name: "OPERATOR", description: "Operator Monitoring" },
  { name: "PIMPINAN", description: "Eksekutif Viewer (Read-Only)" },
];

async function bootstrapAdmin({ prisma = defaultPrisma, env = process.env } = {}) {
  const email = String(env.ADMIN_EMAIL || env.BOOTSTRAP_ADMIN_EMAIL || "").trim().toLowerCase();
  const name = String(env.ADMIN_NAME || env.BOOTSTRAP_ADMIN_NAME || "Super Admin APTIKA").trim();
  const password = String(env.ADMIN_PASSWORD || env.BOOTSTRAP_ADMIN_PASSWORD || "");

  if (!email || !email.includes("@")) {
    throw new Error("ADMIN_EMAIL wajib diisi dengan alamat email yang valid.");
  }
  if (password.length < 10) {
    throw new Error("ADMIN_PASSWORD wajib diisi minimal 10 karakter.");
  }

  let adminRole = null;
  for (const role of CANONICAL_ROLES) {
    const upserted = await prisma.role.upsert({
      where: { name: role.name },
      update: { description: role.description },
      create: role,
    });
    if (role.name === "ADMIN") adminRole = upserted;
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  await prisma.user.upsert({
    where: { email },
    update: { name, password: hashedPassword, roleId: adminRole.id, isActive: true },
    create: { name, email, password: hashedPassword, roleId: adminRole.id, isActive: true },
  });

  return { rolesUpserted: CANONICAL_ROLES.length, adminEmail: email };
}

if (require.main === module) {
  bootstrapAdmin()
    .then((res) => {
      console.log(`Bootstrap selesai: ${res.rolesUpserted} role, admin=${res.adminEmail}`);
      return defaultPrisma.$disconnect();
    })
    .catch(async (err) => {
      console.error("Bootstrap gagal:", err.message);
      await defaultPrisma.$disconnect();
      process.exit(1);
    });
}

module.exports = { bootstrapAdmin, CANONICAL_ROLES };
