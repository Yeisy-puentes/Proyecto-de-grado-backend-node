const repo = require('../repositories/reportes.repository');

const TIPOS_VALIDOS = ['resumen', 'ingresos', 'arreglos', 'clientes', 'productos'];
const AGRUPACIONES_VALIDAS = ['dia', 'semana', 'mes'];

function hoyISO() {
  return new Date().toISOString().slice(0, 10);
}

function resolverRango({ desde, hasta, agrupar }) {
  const agrupacion = agrupar || 'mes';
  if (!AGRUPACIONES_VALIDAS.includes(agrupacion)) {
    const err = new Error(`agrupar inválido, debe ser uno de: ${AGRUPACIONES_VALIDAS.join(', ')}`);
    err.status = 400;
    throw err;
  }
  return {
    desde: desde || '1970-01-01',
    hasta: hasta || hoyISO(),
    agrupacion,
  };
}

async function getResumen(rango) {
  const { desde, hasta, agrupacion } = resolverRango(rango);
  return { desde, hasta, agrupacion, ...(await repo.getResumenGeneral(desde, hasta, agrupacion)) };
}

async function getIngresos(rango) {
  const { desde, hasta, agrupacion } = resolverRango(rango);
  return { desde, hasta, agrupacion, ...(await repo.getIngresos(desde, hasta, agrupacion)) };
}

async function getArreglos(rango) {
  const { desde, hasta, agrupacion } = resolverRango(rango);
  return { desde, hasta, agrupacion, ...(await repo.getArreglosReporte(desde, hasta, agrupacion)) };
}

async function getClientes(rango) {
  const { desde, hasta } = resolverRango(rango);
  return { desde, hasta, ...(await repo.getClientesReporte(desde, hasta)) };
}

async function getProductos(rango) {
  const { desde, hasta, agrupacion } = resolverRango(rango);
  const fechaValida = s => {
    if (typeof s !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(s + 'T00:00:00Z');
    return Number.isFinite(+d) && d.toISOString().slice(0,10) === s;
  };
  if (!fechaValida(desde) || !fechaValida(hasta) || desde > hasta) {
    const error = new Error('Selecciona un rango de fechas válido');
    error.status = 400;
    throw error;
  }
  return { desde, hasta, agrupacion, ...(await repo.getProductosReporte(desde, hasta, agrupacion)) };
}

async function getDatosPorTipo(tipo, rango) {
  if (!TIPOS_VALIDOS.includes(tipo)) {
    const err = new Error(`tipo inválido, debe ser uno de: ${TIPOS_VALIDOS.join(', ')}`);
    err.status = 400;
    throw err;
  }
  const obtenedores = { resumen: getResumen, ingresos: getIngresos, arreglos: getArreglos, clientes: getClientes, productos: getProductos };
  return obtenedores[tipo](rango);
}

module.exports = { getResumen, getIngresos, getArreglos, getClientes, getProductos, getDatosPorTipo, TIPOS_VALIDOS };
