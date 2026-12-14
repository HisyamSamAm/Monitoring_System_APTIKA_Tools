const { listUsers, createUser, updateUser, listRoles } = require("./users.service");

async function getUsers(_req, res, next) {
  try {
    return res.json(await listUsers());
  } catch (err) {
    return next(err);
  }
}

async function postUser(req, res, next) {
  try {
    const created = await createUser(req.body, req.user?.id);
    return res.status(201).json(created);
  } catch (err) {
    if (err?.status >= 400 && err?.status < 500) {
      return res.status(err.status).json({ message: err.message });
    }
    return next(err);
  }
}

async function patchUser(req, res, next) {
  try {
    const updated = await updateUser(req.params.id, req.body, req.user?.id);
    return res.json(updated);
  } catch (err) {
    if (err?.status >= 400 && err?.status < 500) {
      return res.status(err.status).json({ message: err.message });
    }
    return next(err);
  }
}

async function getRoles(_req, res, next) {
  try {
    return res.json(await listRoles());
  } catch (err) {
    return next(err);
  }
}

module.exports = { getUsers, postUser, patchUser, getRoles };
