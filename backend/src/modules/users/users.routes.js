const express = require("express");
const { authenticateToken } = require("../../shared/middlewares/auth");
const { authorizeRoles } = require("../../shared/middlewares/rbac");
const { getUsers, postUser, patchUser } = require("./users.controller");

const router = express.Router();

router.use(authenticateToken, authorizeRoles("super_admin"));

router.get("/", getUsers);
router.post("/", postUser);
router.patch("/:id", patchUser);

module.exports = router;
