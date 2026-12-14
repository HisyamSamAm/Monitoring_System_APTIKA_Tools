const express = require("express");
const { authenticateToken, authenticateBotOrUser } = require("../../shared/middlewares/auth");
const { authorizeRoles, requireDepartmentScope } = require("../../shared/middlewares/rbac");
const { getApplicationDepartmentId } = require("./applications.service");
const {
  getBotApplications,
  getAllApplications,
  postApplication,
  putApplication,
  removeApplication,
} = require("./applications.controller");

const router = express.Router();

// Endpoint khusus Bot WhatsApp (dilindungi x-bot-api-key atau JWT)
router.get("/status-bot", authenticateBotOrUser, getBotApplications);

router.get("/", authenticateToken, getAllApplications);
router.post(
  "/",
  authenticateToken,
  authorizeRoles("super_admin", "admin_opd", "operator"),
  postApplication
);
router.put(
  "/:id",
  authenticateToken,
  authorizeRoles("super_admin", "admin_opd", "operator"),
  requireDepartmentScope((req) => getApplicationDepartmentId(req.params.id)),
  putApplication
);
router.delete(
  "/:id",
  authenticateToken,
  authorizeRoles("super_admin"),
  removeApplication
);

module.exports = router;
