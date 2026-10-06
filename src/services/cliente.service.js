const repo = require('../repositories/cliente.repository');

function notFoundError() {
  const err = new Error('Cliente no encontrado');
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

/**
 * Correo y dirección son opcionales: si llegan vacíos se guardan como NULL
 * (un correo vacío '' chocaría con el índice único de correo).
 */
function normalizarOpcionales(data) {
  const limpio = { ...data };
  for (const campo of ['correo', 'direccion']) {
    if (campo in limpio) {
      const valor = typeof limpio[campo] === 'string' ? limpio[campo].trim() : limpio[campo];
      limpio[campo] = valor || null;
    }
  }
  return limpio;
}

async function create(data) {
  const requeridos = ['nombre_completo', 'cedula', 'telefono'];
  const faltante = requeridos.find((campo) => !data[campo]);
  if (faltante) throw badRequest(`${faltante} es requerido`);
  return repo.create(normalizarOpcionales({ correo: null, direccion: null, ...data }));
}

async function update(id, data) {
  const actual = await getById(id);
  return repo.update(id, { ...actual, ...normalizarOpcionales(data) });
}

async function remove(id) {
  await getById(id);
  return repo.remove(id);
}

module.exports = { getAll, getById, search, create, update, remove };
