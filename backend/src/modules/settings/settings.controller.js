const { getSettings, updateSettings } = require("./settings.service");

async function getRetentionSettings(_req, res, next) {
  try {
    const settings = await getSettings();
    return res.json(settings);
  } catch (err) {
    return next(err);
  }
}

async function putRetentionSettings(req, res, next) {
  try {
    const settings = await updateSettings(req.body, req.user?.id);
    return res.json(settings);
  } catch (err) {
    if (err?.status >= 400 && err?.status < 500) {
      return res.status(err.status).json({ message: err.message });
    }
    return next(err);
  }
}

module.exports = { getRetentionSettings, putRetentionSettings };
