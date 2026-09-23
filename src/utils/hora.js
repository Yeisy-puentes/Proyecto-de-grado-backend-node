/**
 * Normaliza una hora recibida del frontend ("14:30" o "14:30:00") al formato TIME de MySQL ("14:30:00").
 * Devuelve null si viene vacía. Lanza un error 400 si el formato no es válido.
 */
function normalizarHora(valor, campo) {
  if (valor === undefined || valor === null || valor === '') return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(String(valor).trim());
  if (!match) {
    const err = new Error(`${campo} debe tener el formato HH:MM`);
    err.status = 400;
    throw err;
  }
  return `${match[1]}:${match[2]}:${match[3] ?? '00'}`;
}

/** "14:30:00" -> "2:30 p. m." (para mostrar en correos). */
function formatHora(valor) {
  if (!valor) return '';
  const [h, m] = String(valor).split(':').map(Number);
  const sufijo = h >= 12 ? 'p. m.' : 'a. m.';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${sufijo}`;
}

module.exports = { normalizarHora, formatHora };
