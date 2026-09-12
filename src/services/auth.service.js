const bcrypt = require('bcryptjs');
const repo = require('../repositories/usuario.repository');
const { firmarToken } = require('../utils/jwt');

function unauthorizedError() {
  const err = new Error('Correo o contraseña incorrectos');
  err.status = 401;
  return err;
}

async function login(correo, contrasena) {
  if (!correo || !contrasena) {
    const err = new Error('correo y contrasena son requeridos');
    err.status = 400;
    throw err;
  }

  const usuario = await repo.findByCorreoConPassword(correo);
  if (!usuario) throw unauthorizedError();
  if (!usuario.activo) {
    const err = new Error('Este usuario está desactivado');
    err.status = 403;
    throw err;
  }

  const passwordOk = await bcrypt.compare(contrasena, usuario.contrasena);
  if (!passwordOk) throw unauthorizedError();

  const payload = {
    sub: usuario.id_usuario,
    nombre_completo: usuario.nombre_completo,
    correo: usuario.correo,
    id_rol: usuario.id_rol,
    nombre_rol: usuario.nombre_rol,
  };

  return {
    token: firmarToken(payload),
    usuario: payload,
  };
}

module.exports = { login };
