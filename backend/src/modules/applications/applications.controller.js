const {
  listBotApplications,
  listApplications,
  createApplication,
  updateApplication,
  deleteApplication,
} = require("./applications.service");

async function getBotApplications(_req, res, next) {
  try {
    return res.json(await listBotApplications());
  } catch (error) {
    return next(error);
  }
}

async function getAllApplications(req, res, next) {
  try {
    const data = await listApplications({ opdCode: req.query.opd });
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

async function postApplication(req, res, next) {
  try {
    const newApp = await createApplication(req.body, req.user);
    return res.status(201).json({
      success: true,
      message: "Aplikasi berhasil ditambahkan.",
      data: newApp,
    });
  } catch (error) {
    if (error?.status >= 400 && error?.status < 500) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    return next(error);
  }
}

async function putApplication(req, res, next) {
  try {
    const updatedApp = await updateApplication(req.params.id, req.body, req.user);
    return res.json({
      success: true,
      message: "Aplikasi berhasil diperbarui.",
      data: updatedApp,
    });
  } catch (error) {
    if (error?.status >= 400 && error?.status < 500) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    return next(error);
  }
}

async function removeApplication(req, res, next) {
  try {
    await deleteApplication(req.params.id, req.user);
    return res.json({ success: true, message: "Aplikasi berhasil dihapus." });
  } catch (error) {
    if (error?.status >= 400 && error?.status < 500) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    return next(error);
  }
}

module.exports = {
  getBotApplications,
  getAllApplications,
  postApplication,
  putApplication,
  removeApplication,
};
