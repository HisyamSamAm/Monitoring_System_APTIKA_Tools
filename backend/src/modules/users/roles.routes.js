const express = require("express");
const { authenticateToken } = require("../../shared/middlewares/auth");
const { authorizeRoles } = require("../../shared/middlewares/rbac");
const { getRoles } = require("./users.controller");

const router = express.Router();

router.get("/", authenticateToken, authorizeRoles("super_admin"), getRoles);

module.exports = router;
