const { nombrePublico } = require('./tipos-rol');
const { efectivos } = require('./permisos');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const repo = require('../repositories/usuario.repository');
const recuperacionRepo = require('../repositories/recuperacion.repository');
const emailService = require('./email.service');
const { firmarToken } = require('../utils/jwt');

const SALT_ROUNDS = 10;
const MINUTOS_VIGENCIA_ENLACE = 30;
/** Entre una solicitud y otra del mismo usuario (evita llenar su bandeja con correos). */
const SEGUNDOS_ENTRE_SOLICITUDES = 60;
const MIN_LONGITUD_CONTRASENA = 8;

function badRequest(mensaje) {
  const err = new Error(mensaje);
  err.status = 400;
  return err;
}

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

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
    nombre_rol: nombrePublico(usuario.nombre_rol),
  };

  return {
    token: firmarToken(payload),
    usuario: { ...payload, permisos: efectivos(usuario.nombre_rol, usuario.permisos) },
  };
}

/**
 * Envía al correo un enlace para restablecer la contraseña.
 * No revela si el correo existe: el controlador responde siempre lo mismo.
 */
async function solicitarRecuperacion(correo) {
  const correoLimpio = String(correo ?? '').trim();
  if (!correoLimpio) throw badRequest('Ingresa tu correo electrónico');

  const usuario = await repo.findByCorreoConPassword(correoLimpio);
  if (!usuario || !usuario.activo) return;
  if (await recuperacionRepo.existeReciente(usuario.id_usuario, SEGUNDOS_ENTRE_SOLICITUDES)) return;

  // Solo el último enlace sirve: los anteriores quedan anulados.
  await recuperacionRepo.invalidarPendientes(usuario.id_usuario);
  const token = crypto.randomBytes(32).toString('hex');
  await recuperacionRepo.create(usuario.id_usuario, hashToken(token), MINUTOS_VIGENCIA_ENLACE);

  const frontend = (process.env.FRONTEND_URL || 'http://localhost:4200').replace(/\/+$/, '');
  try {
    await emailService.enviarRecuperacionContrasena({
      correo: usuario.correo,
      nombre: usuario.nombre_completo,
      enlace: `${frontend}/restablecer-contrasena?token=${token}`,
      minutos: MINUTOS_VIGENCIA_ENLACE,
    });
  } catch (err) {
    // Se registra en el servidor; al usuario no se le dice para no revelar que la cuenta existe.
    console.error('Error enviando correo de recuperación:', err.status ?? err.code ?? 'SMTP');
  }
}

/** Cambia la contraseña con un enlace válido y lo deja inservible. */
async function restablecerContrasena(token, contrasena) {
  if (!token) throw badRequest('El enlace no es válido');
  if (!contrasena || String(contrasena).length < MIN_LONGITUD_CONTRASENA) {
    throw badRequest(`La contraseña debe tener al menos ${MIN_LONGITUD_CONTRASENA} caracteres`);
  }

  const recuperacion = await recuperacionRepo.findVigente(hashToken(String(token)));
  if (!recuperacion || !recuperacion.activo) {
    throw badRequest('El enlace venció o ya fue usado. Solicita uno nuevo.');
  }

  const contrasenaHash = await bcrypt.hash(String(contrasena), SALT_ROUNDS);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('UPDATE usuarios SET contrasena = ? WHERE id_usuario = ?', [contrasenaHash, recuperacion.id_usuario]);
    await recuperacionRepo.invalidarPendientes(recuperacion.id_usuario, conn);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { login, solicitarRecuperacion, restablecerContrasena };
