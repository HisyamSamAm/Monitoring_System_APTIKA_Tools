const express = require("express");
const { authenticateToken } = require("../../shared/middlewares/auth");
const { authorizeRoles } = require("../../shared/middlewares/rbac");
const {
  postTestSmtp,
  postTestWebhook,
  postTestWhatsApp,
  getConfig,
  getGroups,
} = require("./integrations.controller");

const router = express.Router();

// Semua endpoint integrasi dibatasi khusus Super Admin
router.use(authenticateToken, authorizeRoles("super_admin"));

router.post("/test-smtp", postTestSmtp);
router.post("/test-webhook", postTestWebhook);
router.post("/test-whatsapp", postTestWhatsApp);
router.get("/whatsapp/config", getConfig);
router.get("/whatsapp/groups", getGroups);

module.exports = router;
