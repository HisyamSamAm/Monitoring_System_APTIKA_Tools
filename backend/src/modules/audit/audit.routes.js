const express = require("express");
const { authenticateToken } = require("../../shared/middlewares/auth");
const { authorizeRoles } = require("../../shared/middlewares/rbac");
const { getAuditLogs } = require("./audit.controller");

const router = express.Router();

router.get("/", authenticateToken, authorizeRoles("super_admin"), getAuditLogs);

module.exports = router;
