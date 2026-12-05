const repo = require('../repositories/rol.repository');
const { normalizar, pantallas } = require('./permisos');
const bad = mensaje => Object.assign(new Error(mensaje), { status: 400 });
async function save(id, datos = {}) {
  if (id != null && (!/^\d{1,10}$/.test(id) || Number(id) < 1 || Number(id) > 2147483647)) throw bad('Rol inválido.');
  const nombre = typeof datos.nombre_rol === 'string' ? datos.nombre_rol.trim().normalize('NFC') : '';
  if (!nombre || nombre.length > 50 || /[\p{C}]/u.test(nombre)) throw bad('Escribe un nombre de hasta 50 caracteres.');
  return repo.save({ id, nombre, permisos: normalizar(datos.permisos) });
}
module.exports = { getAll: repo.findAll, save, pantallas };
