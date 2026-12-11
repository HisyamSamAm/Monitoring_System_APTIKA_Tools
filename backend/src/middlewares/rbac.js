const { normalizeRoleKey } = require("./auth");

function authorizeRoles(...allowedRoles) {
  const allowed = new Set(allowedRoles.map((r) => String(r).toLowerCase()));
  return (req, res, next) => {
    const roleKey = req.user?.roleKey || normalizeRoleKey(req.user?.role);
    if (!req.user || !allowed.has(roleKey)) {
      return res.status(403).json({
        success: false,
        message: "Anda tidak memiliki hak akses untuk melakukan tindakan ini.",
      });
    }
    return next();
  };
}

function requireDepartmentScope(getTargetDepartmentId) {
  return async (req, res, next) => {
    try {
      const roleKey = req.user?.roleKey || normalizeRoleKey(req.user?.role);
      if (roleKey === "super_admin" || roleKey === "operator") {
        return next();
      }
      if (roleKey !== "admin_opd") {
        return res.status(403).json({
          success: false,
          message: "Anda tidak memiliki hak akses untuk mengubah data ini.",
        });
      }
      const targetDepartmentId = await getTargetDepartmentId(req);
      if (targetDepartmentId == null) {
        return res.status(404).json({ success: false, message: "Data tidak ditemukan." });
      }
      if (Number(req.user.departmentId) !== Number(targetDepartmentId)) {
        return res.status(403).json({
          success: false,
          message: "Admin OPD hanya dapat mengelola data milik perangkat daerahnya sendiri.",
        });
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = { authorizeRoles, requireDepartmentScope };
