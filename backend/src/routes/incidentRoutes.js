const express = require("express");
const router = express.Router();
const prisma = require("../shared/db/prisma");
const { authenticateToken } = require("../shared/middlewares/auth");
const { authorizeRoles, requireDepartmentScope } = require("../shared/middlewares/rbac");
const {
  parseIntId,
  getIncidents,
  getIncidentById,
  createIncident,
  updateIncidentStatus,
} = require("../controllers/incidentController");

const getIncidentDepartmentId = async (req) => {
  const id = parseIntId(req.params.id);
  if (!id) return null;
  const incident = await prisma.incident.findUnique({
    where: { id },
    include: { application: { select: { departmentId: true } } },
  });
  return incident?.application?.departmentId ?? null;
};

router.get("/", authenticateToken, getIncidents);
router.get("/:id", authenticateToken, getIncidentById);
router.post(
  "/",
  authenticateToken,
  authorizeRoles("super_admin", "admin_opd", "operator"),
  createIncident
);
router.put(
  "/:id/status",
  authenticateToken,
  authorizeRoles("super_admin", "admin_opd", "operator"),
  requireDepartmentScope(getIncidentDepartmentId),
  updateIncidentStatus
);

module.exports = router;
