const assert = require('node:assert/strict');
const { test } = require('node:test');
const express = require('express');

test('los estados de pedidos se guardan antes de avisar y un reintento no duplica el correo', async () => {
  let estado = 'Pendiente', commit = false, fail = false;
  const claves = new Set(), correos = [];
  const db = require.resolve('../src/config/db');
  require.cache[db] = { exports: { async getConnection() {
    return {
      async beginTransaction() { commit = false; },
      async commit() { commit = true; },
      async rollback() {},
      release() {},
      async execute(sql, args) {
        if (sql.includes('FOR UPDATE')) return [[{ estado_original: estado,
          valor: '15.00', descuento: null, saldo_verificable: true, numero: '7796', producto: '<Prueba>' }]];
        if (sql.startsWith('SELECT id_pedido')) return [claves.has(args[1]) ? [{}] : []];
        if (sql.includes('SUM(monto)')) return [[{ pagado: '0' }]];
        if (sql.startsWith('UPDATE pedidos_producto')) {
          estado = /estado_original='([^']+)'/.exec(sql)[1];
          return [{}];
        }
        if (sql.startsWith('INSERT INTO pedidos_producto_movimientos')) { claves.add(args[1]); return [{}]; }
        if (sql.startsWith('SELECT nombre_completo,correo')) return [[{ nombre_completo: 'Cliente <Prueba>', correo: 'cliente@example.test' }]];
        assert.fail(sql);
      },
    };
  } } };
  const smtp = require.resolve('../src/services/configuracion-smtp');
  require.cache[smtp] = { exports: { async send(correo) {
    assert.ok(commit, 'el correo se intenta después de confirmar la transacción');
    assert.equal(estado, 'Listo');
    correos.push(correo);
    if (fail) throw new Error('SMTP de prueba sin confirmación');
  } } };
  const app = express();
  app.use(express.json(), require('../src/routes/pedidos-productos.routes'));
  const server = await new Promise(resolve => { const server = app.listen(0, '127.0.0.1', () => resolve(server)); });
  try {
    const mover = async (accion, n, monto) => {
      const r = await fetch('http://127.0.0.1:'+server.address().port+'/clientes/1/2/movimientos', {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ accion, operacion: n.toString(16).padStart(32,'0'), monto }),
      });
      return [r.status, await r.json()];
    };
    assert.equal((await mover('entrega',1))[0], 409);
    assert.equal((await mover('confeccion',2))[0], 201);
    assert.equal(estado, 'En confección');
    assert.equal(correos.length, 0);
    assert.deepEqual(await mover('listo',3), [201,{ok:true,notificacion:{enviado:true}}]);
    assert.equal((await mover('listo',3))[0], 200);
    assert.equal((await mover('listo',4))[0], 409);
    assert.equal(correos.length, 1);
    assert.equal(correos[0].to, 'cliente@example.test');
    assert.match(correos[0].subject, /#7796/);
    assert.match(correos[0].html, /&lt;Prueba&gt;/);
    assert.equal((await mover('entrega',5))[0], 201);
    assert.equal(estado, 'Entregado');
    assert.equal(correos.length, 1);
    // Simula otro pedido: el fallo de SMTP no deshace la transición.
    estado = 'Pendiente'; fail = true;
    const [status, body] = await mover('listo',6);
    assert.equal(status, 201);
    assert.equal(body.notificacion.enviado, false);
    assert.equal(estado, 'Listo');
    assert.equal((await mover('listo',6))[0], 200);
    assert.equal(correos.length, 2);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
