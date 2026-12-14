const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const prisma = require("../shared/db/prisma");
const { normalizeRoleKey, getJwtSecret } = require("../shared/middlewares/auth");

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

const login = async (req, res, next) => {
  try {
    const secret = getJwtSecret();
    if (!secret) {
      return res.status(500).json({ message: "Konfigurasi JWT_SECRET belum tersedia di server." });
    }

    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!email || !password) {
      return res.status(400).json({ message: "Email dan password wajib diisi." });
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: { role: true, department: true },
    });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: "Email atau password salah." });
    }

    if (user.isActive === false) {
      return res.status(403).json({ message: "Akun Anda berstatus nonaktif. Hubungi Super Admin." });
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

    await prisma.user
      .update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
      .catch(() => {});

    return res.status(200).json({
      message: "Login berhasil",
      token,
      user: profile,
    });
  } catch (error) {
    return next(error);
  }
};

const me = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: Number(req.user.id) },
      include: { role: true, department: true },
    });
    if (!user || user.isActive === false) {
      return res.status(401).json({ message: "Sesi pengguna tidak lagi aktif." });
    }
    return res.status(200).json({ user: formatUserResponse(user) });
  } catch (error) {
    return next(error);
  }
};

const register = async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const roleId = Number.parseInt(req.body?.roleId, 10);
    const departmentId = req.body?.departmentId ? Number.parseInt(req.body.departmentId, 10) : null;

    if (!name || !email || password.length < 8 || Number.isNaN(roleId)) {
      return res.status(400).json({ message: "Nama, email, roleId, dan password (minimal 8 karakter) wajib diisi." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await prisma.user.create({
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

    return res.status(201).json({
      message: "Registrasi user berhasil",
      user: formatUserResponse(newUser),
    });
  } catch (error) {
    if (error?.code === "P2002") {
      return res.status(409).json({ message: "Email sudah terdaftar." });
    }
    return next(error);
  }
};

module.exports = { login, me, register, formatUserResponse };
