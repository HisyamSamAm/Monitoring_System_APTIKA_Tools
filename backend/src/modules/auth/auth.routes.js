const express = require("express");
const { login, me, register } = require("./auth.controller");
const { authenticateToken } = require("../../shared/middlewares/auth");
const { authorizeRoles } = require("../../shared/middlewares/rbac");

const router = express.Router();

router.post("/login", login);
router.get("/me", authenticateToken, me);
router.post("/register", authenticateToken, authorizeRoles("super_admin"), register);

module.exports = router;
