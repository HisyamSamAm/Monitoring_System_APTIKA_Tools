const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const prisma = require("../../shared/db/prisma");
const { normalizeRoleKey, getJwtSecret } = require("../../shared/middlewares/auth");
const { parseIntId } = require("../../shared/utils/id");

function makeError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function formatUserResponse(user) {
  const roleName = user.role?.name || "PIMPINAN";
  const roleKey = normalizeRoleKey(roleName);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    roleId: user.roleId,
    role: roleName,
    roleKey,
    departmentId: user.departmentId ?? null,
    opdCode: user.department?.code ?? null,
    opdName: user.department?.name ?? null,
    department: user.department?.name ?? null,
    isActive: user.isActive ?? true,
  };
}

async function loginUser({ email: rawEmail, password: rawPassword } = {}, db = prisma) {
  const secret = getJwtSecret();
  if (!secret) {
    throw makeError(500, "Konfigurasi JWT_SECRET belum tersedia di server.");
  }

  const email = String(rawEmail || "").trim().toLowerCase();
  const password = String(rawPassword || "");
  if (!email || !password) {
    throw makeError(400, "Email dan password wajib diisi.");
  }

  const user = await db.user.findUnique({
    where: { email },
    include: { role: true, department: true },
  });

  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw makeError(401, "Email atau password salah.");
  }

  if (user.isActive === false) {
    throw makeError(403, "Akun Anda berstatus nonaktif. Hubungi Super Admin.");
  }

  const profile = formatUserResponse(user);
  const token = jwt.sign(
    {
      id: profile.id,
      email: profile.email,
      roleId: profile.roleId,
      role: profile.role,
      roleKey: profile.roleKey,
      departmentId: profile.departmentId,
      opdCode: profile.opdCode,
    },
    secret,
    { algorithm: "HS256", expiresIn: "1d" }
  );

  await db.user
    .update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
    .catch(() => {});

  return { token, user: profile };
}

async function getCurrentUser(userId, db = prisma) {
  const user = await db.user.findUnique({
    where: { id: Number(userId) },
    include: { role: true, department: true },
  });
  if (!user || user.isActive === false) {
    throw makeError(401, "Sesi pengguna tidak lagi aktif.");
  }
  return formatUserResponse(user);
}

async function registerUser(payload = {}, db = prisma) {
  const name = String(payload?.name || "").trim();
  const email = String(payload?.email || "").trim().toLowerCase();
  const password = String(payload?.password || "");
  const roleId = parseIntId(payload?.roleId);
  const departmentId = payload?.departmentId ? parseIntId(payload.departmentId) : null;

  if (!name || !email || password.length < 8 || roleId === null) {
    throw makeError(400, "Nama, email, roleId, dan password (minimal 8 karakter) wajib diisi.");
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  try {
    const newUser = await db.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        roleId,
        departmentId,
        isActive: true,
      },
      include: { role: true, department: true },
    });
    return formatUserResponse(newUser);
  } catch (error) {
    if (error?.code === "P2002") {
      throw makeError(409, "Email sudah terdaftar.");
    }
    throw error;
  }
}

module.exports = {
  formatUserResponse,
  loginUser,
  getCurrentUser,
  registerUser,
};
