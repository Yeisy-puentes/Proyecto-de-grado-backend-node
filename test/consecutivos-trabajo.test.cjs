const test = require('node:test');
const assert = require('node:assert/strict');
const { siguienteNumeroTrabajo } = require('../src/utils/consecutivos-trabajo');

test('incrementa la serie solicitada y conserva el número como texto', async () => {
  const llamadas = [];
  const conn = { execute: async (sql, args) => {
    llamadas.push([sql, args]);
    return llamadas.length === 1 ? [{ affectedRows: 1 }] : [[{ numero: '9007199254740993' }]];
  }};
  assert.equal(await siguienteNumeroTrabajo(conn, 'pedido'), '9007199254740993');
  assert.deepEqual(llamadas.map(([, args]) => args), [['pedido'], ['pedido']]);
  assert.match(llamadas[0][0], /^UPDATE .* ultimo=ultimo\+1 WHERE tipo=\?$/);
});

test('rechaza una serie no inicializada sin inventar un número', async () => {
  const conn = { execute: async () => [{ affectedRows: 0 }] };
  await assert.rejects(siguienteNumeroTrabajo(conn, 'arreglo'), /Falta inicializar/);
});
