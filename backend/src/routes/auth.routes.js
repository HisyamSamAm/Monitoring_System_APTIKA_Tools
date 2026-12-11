const express = require("express");
const router = express.Router();
const { login, me, register } = require("../controllers/auth.controller");
const { authenticateToken } = require("../middlewares/auth");
const { authorizeRoles } = require("../middlewares/rbac");

router.post("/login", login);
router.get("/me", authenticateToken, me);
router.post("/register", authenticateToken, authorizeRoles("super_admin"), register);

module.exports = router;
