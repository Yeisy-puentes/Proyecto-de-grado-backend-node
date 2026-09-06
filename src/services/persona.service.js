const repo = require('../repositories/persona.repository');

function notFoundError() {
  const err = new Error('Persona no encontrada');
  err.status = 404;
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

async function create(data) {
  const requeridos = ['nombre_completo', 'cedula', 'id_tipo_usuario'];
  const faltante = requeridos.find((campo) => !data[campo]);
  if (faltante) {
    const err = new Error(`${faltante} es requerido`);
    err.status = 400;
    throw err;
  }
  return repo.create(data);
}

async function update(id, data) {
  await getById(id);
  return repo.update(id, data);
}

async function remove(id) {
  await getById(id);
  return repo.remove(id);
}

module.exports = { getAll, getById, create, update, remove };
