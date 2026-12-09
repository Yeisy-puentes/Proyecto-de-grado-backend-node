const test = require('node:test');
const assert = require('node:assert/strict');
const dbPath = require.resolve('../src/config/db');

const llamadas = [];
require.cache[dbPath] = { exports: {
  async query(sql, valores = []) {
    llamadas.push({ sql, valores });
    if (sql.startsWith('SELECT id_cliente, nombre_completo, cedula')) return [[{ id_cliente: 1 }]];
    if (sql.includes('AS arreglos_periodo')) return [[{ arreglos_periodo: 7, cobrado: '30000.00' }]];
    if (sql.includes('AS cobrado, COUNT(*) AS pagos') && !sql.includes('GROUP BY')) return [[{ cobrado: '30000.00', pagos: 7 }]];
    if (sql.includes('AS total_facturado')) return [[{ id_cliente: 1 }, { id_cliente: 2 }]];
    return [[]];
  },
  async execute(sql, valores = []) {
    llamadas.push({ sql, valores });
    if (sql.includes('LIMIT ? OFFSET ?')) return [[{ id_cliente: 7, id_arreglo: 7, id_pago: 7 }]];
    return [[{ total: 7, cobrado: '23000.00', total_facturado: '34000.00' }]];
  },
} };
const servicio = require('../src/services/reportes.service');

const rango = { desde: '2026-12-01', hasta: '2026-12-07', agrupar: 'semana' };
function reiniciar() { llamadas.length = 0; }

test('Clientes pagina y filtra el detalle sin traer contactos y conserva el total de todo lo filtrado', async () => {
  reiniciar();
  const res = await servicio.getClientes(rango, { pagina: 3, porPagina: 5, buscar: 'Álvarez%_' });
  assert.equal(res.resumenPorCliente.length, 1);
  assert.equal(res.paginacion.paginaActual, 2);
  assert.equal(res.paginacion.totalRegistros, 7);
  assert.equal(res.totalesFiltrados.total_facturado, '34000.00');
  assert.ok(!Object.hasOwn(res, 'todosClientes'));
  assert.ok(!llamadas.some(({ sql }) => sql.startsWith('SELECT id_cliente, nombre_completo, cedula')));
  const lista = llamadas.find(({ sql }) => sql.includes('LIMIT ? OFFSET ?'));
  assert.match(lista.sql, /COLLATE utf8mb4_unicode_ci LIKE \? ESCAPE '='/);
  assert.deepEqual(lista.valores, [rango.desde, rango.hasta, '%Álvarez=%=_%', 5, 5]);
  assert.match(lista.sql, /ORDER BY nombre_completo, id_cliente/);
});

test('Ingresos mantiene los totales separados y filtra por referencia, cliente, tipo o fecha', async () => {
  reiniciar();
  const res = await servicio.getIngresos(rango, { pagina: 1, porPagina: 5, buscar: '07/12' });
  assert.equal(res.detalle.length, 1);
  assert.equal(res.totalesFiltrados.cobrado, '23000.00');
  assert.equal(res.totalesPeriodo.cobrado, '30000.00');
  assert.ok(llamadas.some(({ sql }) => sql.includes('WEEKDAY(fecha_pago)')));
  const lista = llamadas.find(({ sql }) => sql.includes('LIMIT ? OFFSET ?'));
  assert.match(lista.sql, /ORDER BY fecha_pago DESC, id_pago DESC/);
  assert.deepEqual(lista.valores, [rango.desde, rango.hasta, ...Array(6).fill('%07/12%'), 5, 0]);
});

test('Arreglos conserva gráficos y permite buscar el estado visible, sin descargar todos los arreglos', async () => {
  reiniciar();
  const res = await servicio.getArreglos(rango, { pagina: 1, porPagina: 5, buscar: 'en taller' });
  assert.equal(res.listado.length, 1);
  assert.equal(res.paginacion.totalRegistros, 7);
  assert.ok(llamadas.some(({ sql }) => sql.includes('WEEKDAY(fecha_ingreso)')));
  const lista = llamadas.find(({ sql }) => sql.includes('LIMIT ? OFFSET ?'));
  assert.match(lista.sql, /THEN 'En Taller'/);
  assert.match(lista.sql, /ORDER BY fecha_ingreso DESC, id_arreglo DESC/);
});

test('solo la exportación incluye el directorio completo, sin paginar la tabla por cliente', async () => {
  reiniciar();
  const interactivo = await servicio.getClientes(rango);
  assert.ok(!Object.hasOwn(interactivo, 'todosClientes'));
  const data = await servicio.getDatosPorTipo('clientes', rango);
  assert.equal(data.resumenPorCliente.length, 2);
  assert.equal(data.todosClientes.length, 1);
  assert.equal(data.desde, rango.desde);
  assert.equal(data.hasta, rango.hasta);
  assert.ok(!llamadas.some(({ sql }) => sql.includes('LIMIT ? OFFSET ?')));
});
