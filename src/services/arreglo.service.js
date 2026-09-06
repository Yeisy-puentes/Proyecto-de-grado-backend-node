const repo = require('../repositories/arreglo.repository');

const ESTADOS_VALIDOS = ['Recibido', 'En proceso', 'Terminado', 'Entregado'];

function notFoundError() {
  const err = new Error('Arreglo no encontrado');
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
  const requeridos = ['tipo_arreglo', 'fecha_ingreso', 'valor', 'id_persona'];
  const faltante = requeridos.find((campo) => !data[campo] && data[campo] !== 0);
  if (faltante) {
    const err = new Error(`${faltante} es requerido`);
    err.status = 400;
    throw err;
  }
  if (data.estado && !ESTADOS_VALIDOS.includes(data.estado)) {
    const err = new Error(`estado inválido, debe ser uno de: ${ESTADOS_VALIDOS.join(', ')}`);
    err.status = 400;
    throw err;
  }
  return repo.create({ estado: 'Recibido', descripcion: null, fecha_entrega: null, ...data });
}

async function update(id, data) {
  await getById(id);
  if (data.estado && !ESTADOS_VALIDOS.includes(data.estado)) {
    const err = new Error(`estado inválido, debe ser uno de: ${ESTADOS_VALIDOS.join(', ')}`);
    err.status = 400;
    throw err;
  }
  return repo.update(id, data);
}

async function remove(id) {
  await getById(id);
  return repo.remove(id);
}

module.exports = { getAll, getById, create, update, remove };
