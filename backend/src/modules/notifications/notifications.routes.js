const express = require("express");
const { authenticateToken } = require("../../shared/middlewares/auth");
const { authorizeRoles } = require("../../shared/middlewares/rbac");
const { getNotifications, patchNotificationRead } = require("./notifications.controller");

const router = express.Router();

router.get("/", authenticateToken, getNotifications);
router.patch(
  "/:id/read",
  authenticateToken,
  authorizeRoles("super_admin", "admin_opd", "operator"),
  patchNotificationRead
);

module.exports = router;
