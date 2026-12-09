const test = require('node:test');
const assert = require('node:assert/strict');

test('cobrar el saldo de un arreglo entregado no vuelve a registrar su entrega', async () => {
  const queries = [];
  const lifecycle = [];
  const payment = { id_pago: 21, id_arreglo: 8, monto: '10000.00' };
  const conn = {
    async beginTransaction() { lifecycle.push('begin'); },
    async commit() { lifecycle.push('commit'); },
    async rollback() { lifecycle.push('rollback'); },
    release() { lifecycle.push('release'); },
    async execute(sql, args) {
      queries.push({ sql, args });
      if (sql.includes('FOR UPDATE')) return [[{ valor: '15000.00', saldo_verificable: 1, nombre_estado: 'Entregado', archivado: 0 }]];
      if (sql.includes('AND operacion')) return [[]];
      if (sql.includes('SUM(monto)')) return [[{ monto: '5000.00' }]];
      if (sql.includes('FROM tipo_pago')) return [[{ id_tipo_pago: 1 }]];
      if (sql.startsWith('INSERT INTO pagos')) return [{ insertId: 21 }];
      assert.fail('No debe escribir en la tabla de arreglos');
    }
  };
  const inject = (name, exports) => {
    const id = require.resolve(name);
    require.cache[id] = { id, filename: id, loaded: true, exports };
  };
  inject('../src/config/db', { async getConnection() { return conn; } });
  inject('../src/repositories/pagos.repository', { async findById(id) { assert.equal(id, 21); return payment; } });
  const service = require('../src/services/pagos.service');
  const operacion = 'a'.repeat(32);
  assert.deepEqual(await service.create({ id_arreglo: 8, monto: '10000.00', fecha_pago: '2026-12-10', id_tipo_pago: 1, operacion }), payment);
  assert.deepEqual(lifecycle, ['begin', 'commit', 'release']);
  assert.deepEqual(queries.filter(x => x.sql.startsWith('INSERT')).map(x => x.args), [['10000.00', '2026-12-10', 1, 8, operacion]]);
  assert.equal(queries.some(x => x.sql.includes('UPDATE arreglos')), false);
});
