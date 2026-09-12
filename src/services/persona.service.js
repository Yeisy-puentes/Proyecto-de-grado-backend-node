const repo = require('../repositories/persona.repository');

function notFoundError() {
  const err = new Error('Persona no encontrada');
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

async function search(texto) {
  if (!texto || texto.trim().length < 2) return [];
  return repo.findByCedulaOTelefono(texto.trim());
}

async function create(data) {
  const requeridos = ['nombre_completo', 'cedula', 'correo', 'telefono', 'direccion'];
  const faltante = requeridos.find((campo) => !data[campo]);
  if (faltante) throw badRequest(`${faltante} es requerido`);
  return repo.create(data);
}

async function update(id, data) {
  const actual = await getById(id);
  return repo.update(id, { ...actual, ...data });
}

async function remove(id) {
  await getById(id);
  return repo.remove(id);
}

module.exports = { getAll, getById, search, create, update, remove };
