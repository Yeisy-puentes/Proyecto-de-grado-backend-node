const formatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

function formatMoney(value) {
  return formatter.format(Number(value) || 0);
}

module.exports = formatMoney;
