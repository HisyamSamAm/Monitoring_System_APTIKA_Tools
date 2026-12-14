const {
  listStatusEvents,
  getStatusEventById,
  createStatusEvent,
  updateStatusEvent,
} = require("./statusEvents.service");

async function getAllStatusEvents(_req, res, next) {
  try {
    return res.json(await listStatusEvents());
  } catch (error) {
    return next(error);
  }
}

async function getOneStatusEvent(req, res, next) {
  try {
    return res.json(await getStatusEventById(req.params.id));
  } catch (error) {
    if (error?.status >= 400 && error?.status < 500) {
      return res.status(error.status).json({ message: error.message });
    }
    return next(error);
  }
}

async function postStatusEvent(req, res, next) {
  try {
    const created = await createStatusEvent(req.body, req.user);
    return res.status(201).json(created);
  } catch (error) {
    if (error?.status >= 400 && error?.status < 500) {
      return res.status(error.status).json({ message: error.message });
    }
    return next(error);
  }
}

async function putStatusEventStatus(req, res, next) {
  try {
    const updated = await updateStatusEvent(req.params.id, req.body, req.user);
    return res.json(updated);
  } catch (error) {
    if (error?.status >= 400 && error?.status < 500) {
      return res.status(error.status).json({ message: error.message });
    }
    return next(error);
  }
}

module.exports = {
  getAllStatusEvents,
  getOneStatusEvent,
  postStatusEvent,
  putStatusEventStatus,
};
