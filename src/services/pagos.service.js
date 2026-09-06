const repo = require('../repositories/pagos.repository');

function notFoundError() {
  const err = new Error('Pago no encontrado');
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

async function getByArreglo(idArreglo) {
  return repo.findByArreglo(idArreglo);
}

async function create(data) {
  const requeridos = ['monto', 'fecha_pago', 'id_tipo_pago', 'id_arreglo'];
  const faltante = requeridos.find((campo) => !data[campo] && data[campo] !== 0);
  if (faltante) {
    const err = new Error(`${faltante} es requerido`);
    err.status = 400;
    throw err;
  }
  if (Number(data.monto) <= 0) {
    const err = new Error('monto debe ser mayor a 0');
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

module.exports = { getAll, getById, getByArreglo, create, update, remove };
