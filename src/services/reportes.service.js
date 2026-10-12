const repo = require('../repositories/reportes.repository');

const TIPOS_VALIDOS = ['resumen', 'ingresos', 'arreglos', 'clientes'];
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

async function getDatosPorTipo(tipo, rango) {
  if (!TIPOS_VALIDOS.includes(tipo)) {
    const err = new Error(`tipo inválido, debe ser uno de: ${TIPOS_VALIDOS.join(', ')}`);
    err.status = 400;
    throw err;
  }
  const obtenedores = { resumen: getResumen, ingresos: getIngresos, arreglos: getArreglos, clientes: getClientes };
  return obtenedores[tipo](rango);
}

module.exports = { getResumen, getIngresos, getArreglos, getClientes, getDatosPorTipo, TIPOS_VALIDOS };
