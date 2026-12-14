const {
  testSmtp,
  testWebhook,
  testWhatsApp,
  getWhatsAppConfig,
  listWhatsAppGroups,
} = require("./integrations.service");

async function postTestSmtp(req, res) {
  const { status, body } = await testSmtp(req.body);
  return res.status(status).json(body);
}

async function postTestWebhook(req, res) {
  const { status, body } = await testWebhook(req.body);
  return res.status(status).json(body);
}

async function postTestWhatsApp(req, res) {
  const { status, body } = await testWhatsApp(req.body, req.user?.id);
  return res.status(status).json(body);
}

function getConfig(_req, res) {
  return res.json(getWhatsAppConfig());
}

async function getGroups(_req, res) {
  const { status, body } = await listWhatsAppGroups();
  return res.status(status).json(body);
}

module.exports = {
  postTestSmtp,
  postTestWebhook,
  postTestWhatsApp,
  getConfig,
  getGroups,
};
