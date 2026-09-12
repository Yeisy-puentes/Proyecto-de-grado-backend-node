const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/auth.service');

const login = asyncHandler(async (req, res) => {
  const { correo, contrasena } = req.body;
  res.json(await service.login(correo, contrasena));
});

const me = asyncHandler(async (req, res) => {
  res.json(req.usuario);
});

module.exports = { login, me };
