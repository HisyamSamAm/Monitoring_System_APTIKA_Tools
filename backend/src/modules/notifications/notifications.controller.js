const { listNotifications, markNotificationRead } = require("./notifications.service");

async function getNotifications(_req, res, next) {
  try {
    return res.json(await listNotifications());
  } catch (err) {
    return next(err);
  }
}

async function patchNotificationRead(req, res, next) {
  try {
    return res.json(await markNotificationRead(req.params.id));
  } catch (err) {
    if (err?.status >= 400 && err?.status < 500) {
      return res.status(err.status).json({ message: err.message });
    }
    return next(err);
  }
}

module.exports = { getNotifications, patchNotificationRead };
