const {
  getUptimeReport,
  getResponseTimeReport,
  getDisruptionsReport,
  getStatusTrendReport,
} = require("./reports.service");

async function uptimeReport(req, res, next) {
  try {
    const data = await getUptimeReport({
      days: req.query.days,
      opd: req.query.opd,
      slaStatus: req.query.slaStatus,
      search: req.query.search,
    });
    return res.json(data);
  } catch (err) {
    return next(err);
  }
}

async function responseTimeReport(req, res, next) {
  try {
    const data = await getResponseTimeReport({
      range: req.query.range,
      opd: req.query.opd,
    });
    return res.json(data);
  } catch (err) {
    return next(err);
  }
}

async function disruptionsReport(req, res, next) {
  try {
    const data = await getDisruptionsReport({
      months: req.query.months,
      opd: req.query.opd,
    });
    return res.json(data);
  } catch (err) {
    return next(err);
  }
}

async function statusTrendReport(req, res, next) {
  try {
    const data = await getStatusTrendReport({ days: req.query.days });
    return res.json(data);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  uptimeReport,
  responseTimeReport,
  disruptionsReport,
  statusTrendReport,
};
