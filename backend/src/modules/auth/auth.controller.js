const { loginUser, getCurrentUser, registerUser } = require("./auth.service");

async function login(req, res, next) {
  try {
    const { token, user } = await loginUser(req.body);
    return res.status(200).json({ message: "Login berhasil", token, user });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return next(error);
  }
}

async function me(req, res, next) {
  try {
    const user = await getCurrentUser(req.user.id);
    return res.status(200).json({ user });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return next(error);
  }
}

async function register(req, res, next) {
  try {
    const user = await registerUser(req.body);
    return res.status(201).json({ message: "Registrasi user berhasil", user });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return next(error);
  }
}

module.exports = { login, me, register };
