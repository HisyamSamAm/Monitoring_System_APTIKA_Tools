const express = require("express");
const { authenticateToken } = require("../../shared/middlewares/auth");
const { authorizeRoles } = require("../../shared/middlewares/rbac");
const { getRetentionSettings, putRetentionSettings } = require("./settings.controller");

const router = express.Router();

router.get("/retention", authenticateToken, getRetentionSettings);
router.put("/retention", authenticateToken, authorizeRoles("super_admin"), putRetentionSettings);

module.exports = router;
