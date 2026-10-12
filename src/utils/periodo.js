const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const NOMBRES = { dia: 'día', semana: 'semana', mes: 'mes' };

/** Nombre de la agrupación para títulos: 'día', 'semana' o 'mes'. */
function nombreAgrupacion(agrupacion) {
  return NOMBRES[agrupacion] || 'mes';
}

/**
 * Texto de una clave de período:
 * '2026-01' -> 'ene 2026', '2026-01-05' -> '05/01/2026' o 'Semana del 05/01/2026'.
 */
function etiquetaPeriodo(valor, agrupacion) {
  const texto = String(valor ?? '');
  const mes = /^(\d{4})-(\d{2})$/.exec(texto);
  if (mes) return `${MESES[Number(mes[2]) - 1]} ${mes[1]}`;
  const dia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!dia) return texto;
  const fecha = `${dia[3]}/${dia[2]}/${dia[1]}`;
  return agrupacion === 'semana' ? `Semana del ${fecha}` : fecha;
}

module.exports = { nombreAgrupacion, etiquetaPeriodo };
