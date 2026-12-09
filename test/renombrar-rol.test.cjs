const assert = require('node:assert/strict');
const test = require('node:test');
const path = require.resolve('../src/config/db');
const conn = {
  row: 'Empleado',
  query: async (sql, args) => {
    if (sql.endsWith('FOR UPDATE')) return [[{ nombre_rol: conn.row }]];
    if (sql.startsWith('UPDATE roles')) { assert.equal(args[1], '2'); conn.row = args[0]; return []; }
    if (sql.startsWith('INSERT INTO rol_permisos')) { assert.equal(args[0], '2'); conn.access = args[1]; return []; }
    if (sql.startsWith('SELECT r.id_rol')) return [[{id_rol:2,nombre_rol:conn.row,permisos:conn.access}]];
    throw new Error('Consulta inesperada');
  },
  beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release() {},
};
require.cache[path] = { id:path,filename:path,loaded:true,exports:{getConnection:async()=>conn} };
const { save } = require('../src/services/rol.service');

test('cambia únicamente el nombre sin reasignar el perfil ni alterar sus permisos', async () => {
  const dto = await save('2',{nombre_rol:'Atención',permisos:['clientes:ver']});
  assert.deepEqual(dto,{id_rol:2,nombre_rol:'Atención',permisos:['clientes:ver'],protegido:false});
});
test('un nombre reservado no permite elevar privilegios', async () => {
  await assert.rejects(save('2',{nombre_rol:'Superadministrador',permisos:[]}), /reservado/);
});
