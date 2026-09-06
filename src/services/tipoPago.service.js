const repo = require('../repositories/tipoPago.repository');

function notFoundError() {
  const err = new Error('Tipo de pago no encontrado');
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
  if (!data.tipo_pago) {
    const err = new Error('tipo_pago es requerido');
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
