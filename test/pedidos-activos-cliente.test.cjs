const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

test('el resumen limita y pagina solo trabajos activos del cliente indicado', async () => {
  const db = require.resolve('../src/config/db');
  const where = /WHERE p\.id_cliente=\? AND .+ IN \('Pendiente','En confección','Listo'\)/s;
  require.cache[db] = { exports: {
    async execute(sql, args) {
      assert.deepEqual(args, ['8']);
      if (sql.startsWith('SELECT nombre_completo')) return [[{ nombre: 'Cliente ficticio' }]];
      assert.match(sql, where);
      if (sql.includes('GROUP BY estado')) return [[{ estado: 'Listo', cantidad: 6 }]];
      assert.match(sql, /ORDER BY p\.fecha_prevista IS NULL.+LIMIT 5 OFFSET 5/);
      return [[{ id: '41', cliente_id: 8, estado: 'Listo', valor: '15000.00', descuento: null, saldo_verificable: 1 }]];
    },
    async query(_sql, args) {
      assert.deepEqual(args, [['41']]);
      return [[]];
    },
  } };
  const mail = require.resolve('../src/services/email.service');
  require.cache[mail] = { exports: {} };
  const app = express();
  app.use(require('../src/routes/pedidos-productos.routes'));
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  try {
    const url = 'http://127.0.0.1:' + server.address().port;
    const response = await fetch(url + '/clientes/8?activos=1&pagina=2');
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.total, 6);
    assert.equal(data.pagina, 2);
    assert.deepEqual(data.pedidos.map(p => [p.id, p.estado]), [['41', 'Listo']]);
    assert.equal((await fetch(url + '/?activos=1&pagina=1')).status, 400);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
