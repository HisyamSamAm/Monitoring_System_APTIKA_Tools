const express = require("express");
const { authenticateToken } = require("../../shared/middlewares/auth");
const {
  uptimeReport,
  responseTimeReport,
  disruptionsReport,
  statusTrendReport,
} = require("./reports.controller");

const router = express.Router();

router.use(authenticateToken);

router.get("/uptime", uptimeReport);
router.get("/response-time", responseTimeReport);
router.get("/disruptions", disruptionsReport);
router.get("/trend", statusTrendReport);

module.exports = router;
