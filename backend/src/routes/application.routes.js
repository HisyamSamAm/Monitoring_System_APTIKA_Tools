const express = require("express");
const router = express.Router();
const prisma = require("../shared/db/prisma");
const { authenticateToken, authenticateBotOrUser } = require("../shared/middlewares/auth");
const { authorizeRoles, requireDepartmentScope } = require("../shared/middlewares/rbac");
const {
  parseIntId,
  getAllApplications,
  createApplication,
  updateApplication,
  deleteApplication,
} = require("../controllers/application.controller");

const getAppDepartmentId = async (req) => {
  const id = parseIntId(req.params.id);
  if (!id) return null;
  const app = await prisma.application.findUnique({
    where: { id },
    select: { departmentId: true },
  });
  return app?.departmentId ?? null;
};

// Endpoint khusus Bot WhatsApp (dilindungi x-bot-api-key atau JWT)
router.get("/status-bot", authenticateBotOrUser, async (_req, res, next) => {
  try {
    const apps = await prisma.application.findMany({
      where: { isActive: true },
      select: { name: true, url: true, status: true },
      orderBy: { name: "asc" },
    });
    return res.json(apps);
  } catch (error) {
    return next(error);
  }
});

router.get("/", authenticateToken, getAllApplications);
router.post(
  "/",
  authenticateToken,
  authorizeRoles("super_admin", "admin_opd", "operator"),
  createApplication
);
router.put(
  "/:id",
  authenticateToken,
  authorizeRoles("super_admin", "admin_opd", "operator"),
  requireDepartmentScope(getAppDepartmentId),
  updateApplication
);
router.delete(
  "/:id",
  authenticateToken,
  authorizeRoles("super_admin"),
  deleteApplication
);

module.exports = router;
