const { listDepartments } = require("./departments.service");

async function getDepartments(_req, res, next) {
  try {
    return res.json(await listDepartments());
  } catch (err) {
    return next(err);
  }
}

module.exports = { getDepartments };
