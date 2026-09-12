const repo = require('../repositories/pagos.repository');
const arregloRepo = require('../repositories/arreglo.repository');
const formatMoney = require('../utils/formatMoney');

function notFoundError() {
  const err = new Error('Pago no encontrado');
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

async function getByArreglo(idArreglo) {
  return repo.findByArreglo(idArreglo);
}

async function validarSaldoDisponible(idArreglo, monto, { excluirPagoId } = {}) {
  const arreglo = await arregloRepo.findById(idArreglo);
  if (!arreglo) throw badRequest('id_arreglo inválido');

  let totalPagado = await repo.sumPagosByArreglo(idArreglo);
  if (excluirPagoId) {
    const pagoActual = await repo.findById(excluirPagoId);
    if (pagoActual) totalPagado -= Number(pagoActual.monto);
  }

  const saldoDisponible = Number(arreglo.valor) - totalPagado;
  if (monto > saldoDisponible + 0.001) {
    throw badRequest(
      `El monto (${formatMoney(monto)}) supera el saldo pendiente del arreglo (${formatMoney(saldoDisponible)})`
    );
  }
}

async function create(data) {
  const requeridos = ['monto', 'fecha_pago', 'id_tipo_pago', 'id_arreglo'];
  const faltante = requeridos.find((campo) => !data[campo] && data[campo] !== 0);
  if (faltante) throw badRequest(`${faltante} es requerido`);
  if (Number(data.monto) <= 0) throw badRequest('monto debe ser mayor a 0');

  await validarSaldoDisponible(data.id_arreglo, Number(data.monto));
  return repo.create(data);
}

async function update(id, data) {
  const actual = await getById(id);
  const idArreglo = data.id_arreglo ?? actual.id_arreglo;
  const monto = data.monto !== undefined ? Number(data.monto) : Number(actual.monto);

  if (monto <= 0) throw badRequest('monto debe ser mayor a 0');
  await validarSaldoDisponible(idArreglo, monto, { excluirPagoId: id });

  return repo.update(id, {
    monto,
    fecha_pago: data.fecha_pago ?? actual.fecha_pago,
    id_tipo_pago: data.id_tipo_pago ?? actual.id_tipo_pago,
    id_arreglo: idArreglo,
  });
}

async function remove(id) {
  await getById(id);
  return repo.remove(id);
}

module.exports = { getAll, getById, getByArreglo, create, update, remove };
