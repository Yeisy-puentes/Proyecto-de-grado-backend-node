const test = require('node:test');
const assert = require('node:assert/strict');
const { nombrePublico, nombreReservado } = require('../src/services/tipos-rol');
const { efectivos, normalizar } = require('../src/services/permisos');
const { requireRole, requirePermission } = require('../src/middlewares/auth.middleware');
const gate = (fn, raw, permissions) => { let status; fn({
 usuario:{nombre_rol:nombrePublico(raw), permisos:efectivos(raw,permissions)}
},{status:code=>({json:()=>{status=code;}})},()=>{status=200;}); return status; };
test('El rol histórico conserva privilegios; el operativo no administra accesos',()=>{
 const accounts=requireRole('Superadministrador');
 assert.equal(gate(accounts,'Administrador',null),200);
 assert.equal(gate(accounts,'Administrador operativo',['series-documentos:gestionar']),403);
 assert.equal(gate(accounts,'Empleado',null),403);
 assert.equal(gate(accounts,'Superadministrador',null),403);
});
test('El permiso de facturación es explícito y no habilita Productos ni Pedidos',()=>{
 const admin='Administrador operativo', write=['series-documentos:gestionar'];
 assert.equal(nombrePublico(admin),'Administrador');
 assert.equal(gate(requirePermission('series-documentos:gestionar'),admin,write),200);
 assert.equal(gate(requirePermission('series-documentos:gestionar'),admin,['series-documentos:ver']),403);
 assert.equal(gate(requirePermission('series-documentos:ver'),admin,null),403);
 assert.equal(gate(requirePermission('productos:ver','pedidos:ver'),admin,write),403);
 assert.throws(()=>normalizar(['roles:gestionar']));
});
test('Reserva los nombres de los roles administrativos',()=>{
 for(const name of ['Administrador','ADMINISTRADOR','Administrador operativo','Superadministrador','Super administrador'])
   assert.equal(nombreReservado(name),true);
 assert.equal(nombreReservado('Operador de ventas'),false);
});
