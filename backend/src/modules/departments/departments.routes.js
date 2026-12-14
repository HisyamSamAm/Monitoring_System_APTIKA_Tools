const express = require("express");
const { authenticateToken } = require("../../shared/middlewares/auth");
const { getDepartments } = require("./departments.controller");

const router = express.Router();

router.get("/", authenticateToken, getDepartments);

module.exports = router;
