const bcrypt = require('bcryptjs');
const repo = require('../repositories/usuario.repository');
const rolRepo = require('../repositories/rol.repository');

const SALT_ROUNDS = 10;

function notFoundError() {
  const err = new Error('Usuario no encontrado');
  err.status = 404;
  return err;
}

function badRequest(mensaje) {
  const err = new Error(mensaje);
  err.status = 400;
  return err;
}

async function getAll() {
  return repo.findAll();
}

async function getById(id) {
  const item = await repo.findById(id);
  if (!item) throw notFoundError();
  return item;
}

async function validarRol(id_rol) {
  const rol = await rolRepo.findById(id_rol);
  if (!rol) throw badRequest('id_rol inválido');
}

async function create(data) {
  const requeridos = ['nombre_completo', 'correo', 'contrasena', 'id_rol'];
  const faltante = requeridos.find((campo) => !data[campo]);
  if (faltante) throw badRequest(`${faltante} es requerido`);
  if (data.contrasena.length < 6) throw badRequest('La contraseña debe tener al menos 6 caracteres');

  await validarRol(data.id_rol);

  const contrasena_hash = await bcrypt.hash(data.contrasena, SALT_ROUNDS);
  return repo.create({
    nombre_completo: data.nombre_completo,
    correo: data.correo,
    contrasena_hash,
    id_rol: data.id_rol,
    activo: data.activo === undefined ? 1 : data.activo ? 1 : 0,
  });
}

async function update(id, data) {
  const actual = await getById(id);

  if (data.id_rol) await validarRol(data.id_rol);

  const nuevoActivo = data.activo === undefined ? actual.activo : data.activo ? 1 : 0;
  if (actual.activo === 1 && nuevoActivo === 0) {
    const admins = await repo.countAdminsActivos(id);
    if (actual.nombre_rol === 'Administrador' && admins === 0) {
      throw badRequest('No puedes desactivar al único administrador activo');
    }
  }

  return repo.update(id, {
    nombre_completo: data.nombre_completo ?? actual.nombre_completo,
    correo: data.correo ?? actual.correo,
    id_rol: data.id_rol ?? actual.id_rol,
    activo: nuevoActivo,
  });
}

async function cambiarPassword(id, nuevaContrasena) {
  await getById(id);
  if (!nuevaContrasena || nuevaContrasena.length < 6) {
    throw badRequest('La contraseña debe tener al menos 6 caracteres');
  }
  const contrasena_hash = await bcrypt.hash(nuevaContrasena, SALT_ROUNDS);
  return repo.updatePassword(id, contrasena_hash);
}

async function remove(id) {
  const actual = await getById(id);
  if (actual.nombre_rol === 'Administrador') {
    const admins = await repo.countAdminsActivos(id);
    if (admins === 0) throw badRequest('No puedes eliminar al único administrador activo');
  }
  return repo.remove(id);
}

module.exports = { getAll, getById, create, update, cambiarPassword, remove };
