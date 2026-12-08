// Día colombiano y tres meses calendario; un último día corto se ajusta al fin de mes.
function superaTresMeses(fecha, ahora = new Date()) {
  if (typeof fecha !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(fecha)) return false;
  const base = new Date(fecha + 'T00:00:00Z');
  if (!Number.isFinite(+base) || base.toISOString().slice(0, 10) !== fecha) return false;
  const ano = base.getUTCFullYear(), mes = base.getUTCMonth() + 3;
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const umbral = new Date(Date.UTC(ano, mes, Math.min(base.getUTCDate(), ultimo))).toISOString().slice(0, 10);
  const hoy = new Date(+ahora - 5 * 3600000).toISOString().slice(0, 10);
  return hoy > umbral;
}
module.exports = { superaTresMeses };
