const express = require("express");
const { authenticateToken } = require("../../shared/middlewares/auth");
const { authorizeRoles, requireDepartmentScope } = require("../../shared/middlewares/rbac");
const { getEventDepartmentId } = require("./statusEvents.service");
const {
  getAllStatusEvents,
  getOneStatusEvent,
  postStatusEvent,
  putStatusEventStatus,
} = require("./statusEvents.controller");

const router = express.Router();

router.get("/", authenticateToken, getAllStatusEvents);
router.get("/:id", authenticateToken, getOneStatusEvent);
router.post(
  "/",
  authenticateToken,
  authorizeRoles("super_admin", "admin_opd", "operator"),
  postStatusEvent
);
router.put(
  "/:id/status",
  authenticateToken,
  authorizeRoles("super_admin", "admin_opd", "operator"),
  requireDepartmentScope((req) => getEventDepartmentId(req.params.id)),
  putStatusEventStatus
);

module.exports = router;
