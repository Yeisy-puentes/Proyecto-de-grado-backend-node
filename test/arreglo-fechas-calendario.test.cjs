const test = require('node:test');
const assert = require('node:assert/strict');

const dbPath = require.resolve('../src/config/db');
const calls = [];
const fixture = { id_arreglo: 1, fecha_ingreso: '2026-12-09', hora_ingreso: '10:32:00',
  fecha_entrega: '2026-12-10', hora_entrega: '16:30:00', fecha_real_entrega: null };
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  async query(sql, params) { calls.push({ sql, params }); return [[fixture]]; },
} };
const repo = require('../src/repositories/arreglo.repository');

test('historial y detalle consultan días de calendario sin convertirlos a instantes', async () => {
  assert.deepEqual(await repo.findAll({ id_cliente: 7, fecha_entrega: '2026-12-10' }), [fixture]);
  assert.deepEqual(await repo.findById(1), fixture);
  assert.deepEqual(calls[0].params, [7, '2026-12-10']);
  assert.deepEqual(calls[1].params, [1]);
  for (const { sql } of calls) {
    for (const campo of ['fecha_ingreso', 'fecha_entrega', 'fecha_real_entrega']) {
      assert.ok(sql.includes(`DATE_FORMAT(a.${campo}, '%Y-%m-%d') AS ${campo}`));
    }
    assert.match(sql, /a\.hora_ingreso/);
    assert.match(sql, /a\.hora_entrega/);
  }
});
