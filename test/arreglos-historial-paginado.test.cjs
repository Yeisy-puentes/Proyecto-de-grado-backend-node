const { test } = require('node:test');
const assert = require('node:assert/strict');

const dbPath = require.resolve('../src/config/db');
const calls = [];
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  async query(sql, params) {
    calls.push({ sql, params: [...params] });
    if (sql.includes('FROM (SELECT')) return [[{total: 31, cantidad: 2, pendiente:'15000.00', porConciliar: 1}]];
    if (sql.includes('GROUP BY estado')) return [[{estado:'listo',total:21},{estado:'entregado',total:10}]];
    return [[{id_arreglo: 18}]];
  },
} };
const { consultarPagina } = require('../src/repositories/arreglo.repository');

test('historial aplica cliente, número, fechas de recepción y estado antes de devolver la página', async () => {
  const start = calls.length;
  const r = await consultarPagina({pagina:2,porPagina:10}, {
    cliente:'7', vista:'historial', estado:'listo', q:'R_1', desde:'2026-12-01', hasta:'2026-12-10',
  });
  const [count, items] = calls.slice(start);
  assert.deepEqual(count.params, ['7','2026-12-01','2026-12-10','%R=_1%','%R=_1%']);
  assert.deepEqual(items.params, [...count.params,['Listo'],10,10]);
  assert.match(items.sql, /a\.fecha_ingreso>=\?.*a\.fecha_ingreso<=\?/);
  assert.match(items.sql, /a\.id_cliente=\?/);
  assert.match(items.sql, /ABS\(a.id_arreglo\) DESC,a.id_arreglo DESC LIMIT \? OFFSET \?/);
  assert.equal(r.paginacion.totalRegistros,21);
  assert.equal(r.paginacion.paginaActual,2);
  assert.equal(r.paginacion.tienePaginaSiguiente,true);
});
test('arreglo seleccionado y saldos quedan acotados por cliente', async () => {
  let start = calls.length;
  await consultarPagina({pagina:1,porPagina:10},{cliente:'7',vista:'historial',estado:'all',exacto:'18'});
  assert.deepEqual(calls[start].params,['7','18']);
  assert.match(calls[start].sql,/a\.id_cliente=\? AND a\.id_arreglo=\?/);
  start = calls.length;
  await consultarPagina({pagina:1,porPagina:10},{cliente:'7',vista:'historial',estado:'all',conSaldo:'1'});
  assert.deepEqual(calls[start].params,['7','7']);
  assert.match(calls[start].sql,/az\.id_cliente=\?/);
  assert.match(calls[start].sql,/a\.saldo_verificable.*> 0/);
});
test('trabajos activos tienen su orden de agenda y el resumen no envía arreglos', async () => {
  let start = calls.length;
  await consultarPagina({pagina:1,porPagina:5},{cliente:'7',vista:'activos-cliente',estado:'all'});
  assert.match(calls[start].sql,/a\.id_cliente=\?.*'Pendiente','En Proceso','En Taller','Listo'/);
  assert.match(calls[start+1].sql,/ORDER BY COALESCE\(a\.fecha_entrega,'9999-12-31'\)/);
  start = calls.length;
  const r = await consultarPagina({pagina:1,porPagina:1},{cliente:'7',vista:'resumen-cliente',estado:'all'});
  assert.deepEqual(calls[start].params,['7','7']);
  assert.equal(calls.length,start+1);
  assert.deepEqual(r.items,[]);
  assert.deepEqual(r.resumen,{total:31,cantidad:2,pendiente:'15000.00',porConciliar:1});
});
