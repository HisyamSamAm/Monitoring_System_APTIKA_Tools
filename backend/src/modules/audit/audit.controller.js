const { listAuditLogs } = require("./audit.service");

async function getAuditLogs(req, res, next) {
  try {
    const formatted = await listAuditLogs({ limit: req.query.limit });
    return res.json(formatted);
  } catch (err) {
    return next(err);
  }
}

module.exports = { getAuditLogs };
