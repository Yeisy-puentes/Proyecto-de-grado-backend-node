const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/auth.service');

const login = asyncHandler(async (req, res) => {
  const { correo, contrasena } = req.body;
  res.json(await service.login(correo, contrasena));
});

const me = asyncHandler(async (req, res) => {
  res.json(req.usuario);
});

const olvideContrasena = asyncHandler(async (req, res) => {
  await service.solicitarRecuperacion(req.body.correo);
  // Misma respuesta exista o no la cuenta.
  res.json({ mensaje: 'Si el correo está registrado, te enviamos un enlace para restablecer la contraseña.' });
});

const restablecerContrasena = asyncHandler(async (req, res) => {
  await service.restablecerContrasena(req.body.token, req.body.contrasena);
  res.json({ mensaje: 'Tu contraseña se actualizó. Ya puedes iniciar sesión.' });
});

module.exports = { login, me, olvideContrasena, restablecerContrasena };
