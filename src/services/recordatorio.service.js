const repo = require('../repositories/recordatorio.repository');
const { normalizarHora } = require('../utils/hora');

const COLORES_VALIDOS = ['blue', 'green', 'yellow', 'red', 'purple'];

function notFoundError() {
  const err = new Error('Recordatorio no encontrado');
  err.status = 404;
  return err;
}

function badRequest(mensaje) {
  const err = new Error(mensaje);
  err.status = 400;
  return err;
}

function validarColor(color) {
  if (!COLORES_VALIDOS.includes(color)) {
    throw badRequest(`color inválido, debe ser uno de: ${COLORES_VALIDOS.join(', ')}`);
  }
  return color;
}

async function getAll(filtros) {
  return repo.findAll(filtros);
}

async function getById(id) {
  const item = await repo.findById(id);
  if (!item) throw notFoundError();
  return item;
}

async function create(data, idUsuario) {
  const titulo = (data.titulo ?? '').trim();
  if (!titulo) throw badRequest('titulo es requerido');
  if (!data.fecha) throw badRequest('fecha es requerida');
  const hora = normalizarHora(data.hora, 'hora');
  if (!hora) throw badRequest('hora es requerida');

  return repo.create({
    titulo,
    descripcion: data.descripcion?.trim() || null,
    fecha: data.fecha,
    hora,
    color: validarColor(data.color ?? 'blue'),
    id_usuario: idUsuario ?? null,
  });
}

async function update(id, data) {
  const actual = await getById(id);
  const titulo = data.titulo !== undefined ? String(data.titulo).trim() : actual.titulo;
  if (!titulo) throw badRequest('titulo no puede quedar vacío');

  return repo.update(id, {
    titulo,
    descripcion: data.descripcion !== undefined ? data.descripcion?.trim() || null : actual.descripcion,
    fecha: data.fecha ?? actual.fecha,
    hora: data.hora !== undefined ? normalizarHora(data.hora, 'hora') ?? actual.hora : actual.hora,
    color: data.color !== undefined ? validarColor(data.color) : actual.color,
  });
}

async function remove(id) {
  await getById(id);
  return repo.remove(id);
}

module.exports = { getAll, getById, create, update, remove };
