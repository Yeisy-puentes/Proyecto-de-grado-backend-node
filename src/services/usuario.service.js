const bcrypt = require('bcryptjs');
const repo = require('../repositories/usuario.repository');
const rolRepo = require('../repositories/rol.repository');

const { nombrePublico, esSuper } = require('./tipos-rol');
const publico = usuario => ({ ...usuario, nombre_rol: nombrePublico(usuario.nombre_rol) });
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
  return (await repo.findAll()).map(publico);
}

async function getById(id, db) {
  const item = await repo.findById(id, db);
  if (!item) throw notFoundError();
  return item;
}

async function validarRol(id_rol, db) {
  if (!Number.isSafeInteger(id_rol) || id_rol < 1) throw badRequest('Rol inválido');
  const rol = await rolRepo.findById(id_rol, db);
  if (!rol) throw badRequest('Rol inválido');
  return rol;
}

async function create(data) {
  const requeridos = ['nombre_completo', 'correo', 'contrasena', 'id_rol'];
  const faltante = requeridos.find((campo) => !data[campo]);
  if (faltante) throw badRequest(`${faltante} es requerido`);
  if (typeof data.contrasena !== 'string' || data.contrasena.length < 12 || Buffer.byteLength(data.contrasena, 'utf8') > 72) {
    throw badRequest('La contraseña debe tener al menos 12 caracteres y no superar 72 bytes.');
  }

  await validarRol(data.id_rol);

  const contrasena_hash = await bcrypt.hash(data.contrasena, SALT_ROUNDS);
  return publico(await repo.create({
    nombre_completo: data.nombre_completo,
    correo: data.correo,
    contrasena_hash,
    id_rol: data.id_rol,
    activo: data.activo === undefined ? 1 : data.activo ? 1 : 0,
  }));
}

async function update(id, data, actorId) {
  return repo.serializeAdminChange(async db => {
    const actor = await getById(actorId, db);
    if (!actor.activo || !esSuper(actor.nombre_rol)) {
      throw Object.assign(new Error('Solo un superadministrador activo puede gestionar cuentas.'), { status: 403 });
    }
    const actual = await getById(id, db);
    const nextId = data.id_rol === undefined ? actual.id_rol : data.id_rol;
    const role = await validarRol(nextId, db);
    const activo = data.activo === undefined ? Number(actual.activo) : data.activo ? 1 : 0;
    const pierdeAdmin = esSuper(actual.nombre_rol) && actual.activo &&
      (!activo || !role.protegido);
    if (pierdeAdmin && Number(id) === Number(actorId)) {
      throw badRequest('No puedes desactivar tu propia cuenta ni quitarte el rol Superadministrador.');
    }
    if (pierdeAdmin && Number(await repo.countAdminsActivos(id, db)) === 0) {
      throw badRequest('Debe quedar al menos un superadministrador activo.');
    }
    return publico(await repo.update(id, {
      nombre_completo: data.nombre_completo ?? actual.nombre_completo,
      correo: data.correo ?? actual.correo,
      id_rol: nextId,
      activo,
    }, db));
  });
}

async function cambiarPassword(id, nuevaContrasena) {
  await getById(id);
  if (!nuevaContrasena || nuevaContrasena.length < 6) {
    throw badRequest('La contraseña debe tener al menos 6 caracteres');
  }
  const contrasena_hash = await bcrypt.hash(nuevaContrasena, SALT_ROUNDS);
  return publico(await repo.updatePassword(id, contrasena_hash));
}

async function remove(id, actorId) {
  return repo.serializeAdminChange(async db => {
    const actor = await getById(actorId, db);
    if (!actor.activo || !esSuper(actor.nombre_rol)) {
      throw Object.assign(new Error('Solo un superadministrador activo puede gestionar cuentas.'), { status: 403 });
    }
    if (Number(id) === Number(actorId)) throw badRequest('No puedes eliminar tu propia cuenta.');
    const actual = await getById(id, db);
    if (actual.activo && esSuper(actual.nombre_rol) && Number(await repo.countAdminsActivos(id, db)) === 0) {
      throw badRequest('Debe quedar al menos un superadministrador activo.');
    }
    return repo.remove(id, db);
  });
}

module.exports = { getAll, getById: async id => publico(await getById(id)), create, update, cambiarPassword, remove };
