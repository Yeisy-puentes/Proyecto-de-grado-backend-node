// Ejecutar únicamente contra la base sintética interfajas_rbac_test del entorno aislado.
const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const bcrypt = require('bcryptjs');
if (process.env.DB_NAME !== 'interfajas_rbac_test' || process.env.DB_HOST !== '127.0.0.1') {
  throw new Error('Pruebas autorizadas solo contra MariaDB sintética local.');
}
const app = require('../src/app');
const pool = require('../src/config/db');
const password = 'synthetic-only-roles-2026';
let server, url, admin, emp, testRole, assigned;
async function call(path, { token, method='GET', body }={}) {
  const res = await fetch(url + path, {
    method, headers:{ ...(token && { Authorization:'Bearer '+token }), ...(body && { 'Content-Type':'application/json' }) },
    ...(body && { body: JSON.stringify(body) }),
  });
  const json = await res.json().catch(() => null);
  return { status:res.status, json };
}
async function signIn(correo) {
  const login = await call('/auth/login', {method:'POST',body:{correo,contrasena:password}});
  assert.equal(login.status,200);
  return login.json;
}
before(async () => {
  const hash = await bcrypt.hash(password, 8);
  await pool.query("INSERT INTO usuarios (nombre_completo,correo,contrasena,id_rol) VALUES ('Admin','admin@example.test',?,1), ('Empleado','empleado@example.test',?,2)",[hash,hash]);
  await pool.query("INSERT INTO clientes (nombre_completo,cedula,correo,telefono,direccion) VALUES ('Cliente sintético','123','cliente@example.test','111','dirección sintética')");
  await pool.query("INSERT INTO arreglos (id_cliente,id_estado,fecha_ingreso,valor) VALUES (1,1,CURDATE(),12345)");
  server = await new Promise(resolve => { const s=app.listen(0,'127.0.0.1',() => resolve(s)); });
  url='http://127.0.0.1:'+server.address().port+'/api';
  admin = (await signIn('admin@example.test')).token;
  emp = (await signIn('empleado@example.test')).token;
});
after(async () => { if(server) await new Promise(resolve=>server.close(resolve)); await pool.end(); });
test('administración exige sesión y contraseña válida; Empleado conserva accesos previos', async () => {
  assert.equal((await call('/roles')).status,401);
  assert.equal((await call('/roles',{token:emp})).status,403);
  assert.equal((await call('/usuarios',{token:emp})).status,403);
  assert.equal((await call('/clientes',{token:emp})).status,200);
  assert.equal((await call('/roles/pantallas',{token:admin})).json.length,5);
});
test('admin crea un perfil, lo asigna y el usuario inicia sesión con esos permisos', async () => {
  const role = await call('/roles',{token:admin,method:'POST',body:{nombre_rol:'Recepción',permisos:['dashboard:ver']}});
  assert.equal(role.status,201);
  testRole=role.json.id_rol;
  const account = await call('/usuarios',{token:admin,method:'POST', body:{
    nombre_completo:'Recepción sintética',correo:'recepcion@example.test',id_rol:testRole,contrasena:password,activo:true
  }});
  assert.equal(account.status,201);
  assigned=account.json.id_usuario;
  const login = await signIn('recepcion@example.test');
  const token = login.token;
  assert.deepEqual(login.usuario.permisos,['dashboard:ver']);
  const dashboard = await call('/arreglos',{token});
  assert.equal(dashboard.status,200);
  assert.equal(dashboard.json.length,1);
  assert.equal(dashboard.json[0].correo,undefined);
  assert.equal(dashboard.json[0].valor,undefined);
  for (const path of ['/clientes','/arreglos/1','/pagos','/reportes/resumen','/recordatorios','/usuarios','/roles']) {
    assert.equal((await call(path,{token})).status,403,path);
  }
  assert.equal((await call('/arreglos',{token,method:'POST',body:{}})).status,403);
});
test('cambiar un rol surte efecto con la sesión ya abierta; editar implica ver', async () => {
  const token=(await signIn('recepcion@example.test')).token;
  const role=await call('/roles/'+testRole,{token:admin,method:'PUT',body:{nombre_rol:'Recepción',permisos:['agenda:gestionar']}});
  assert.equal(role.status,200);
  assert.deepEqual((await call('/auth/me',{token})).json.permisos,['agenda:ver','agenda:gestionar']);
  assert.equal((await call('/recordatorios',{token})).status,200);
  assert.equal((await call('/arreglos/1',{token,method:'PUT',body:{}})).status,403);
  assert.equal((await call('/roles/'+testRole,{token:admin,method:'PUT',body:{nombre_rol:'Recepción',permisos:[]}})).status,200);
  assert.equal((await call('/recordatorios',{token})).status,403);
  assert.equal((await call('/arreglos',{token})).status,403);
});
test('solo lectura permite consultar clientes pero no escribir, y los cambios de asignación son efectivos',async()=>{
  const newRole=await call('/roles',{token:admin,method:'POST',body:{nombre_rol:'Consulta',permisos:['clientes:ver']}});
  assert.equal(newRole.status,201);
  assert.equal((await call('/usuarios/'+assigned,{token:admin,method:'PUT',body:{id_rol:newRole.json.id_rol}})).status,200);
  const token=(await signIn('recepcion@example.test')).token;
  assert.equal((await call('/clientes',{token})).status,200);
  assert.equal((await call('/clientes',{token,method:'POST',body:{}})).status,403);
  assert.equal((await call('/clientes/1',{token,method:'DELETE'})).status,403);
  assert.equal((await call('/pagos',{token,method:'POST',body:{}})).status,403);
  assert.equal((await call('/usuarios/'+assigned,{token:admin,method:'PUT',body:{activo:false}})).status,200);
  assert.equal((await call('/clientes',{token})).status,401);
});
test('el rol administrativo es inmutable y el administrador no puede degradarse ni eliminarse',async()=>{
  assert.equal((await call('/roles/1',{token:admin,method:'PUT',body:{nombre_rol:'Administrador',permisos:[]}})).status,400);
  assert.equal((await call('/roles',{token:admin,method:'POST',body:{nombre_rol:'administradór',permisos:[]}})).status,409);
  assert.equal((await call('/roles',{token:admin,method:'POST',body:{nombre_rol:'Otro',permisos:['usuarios:gestionar']}})).status,400);
  assert.equal((await call('/usuarios/1',{token:admin,method:'PUT',body:{id_rol:2}})).status,400);
  assert.equal((await call('/usuarios/1',{token:admin,method:'PUT',body:{activo:false}})).status,400);
  assert.equal((await call('/usuarios/1',{token:admin,method:'DELETE'})).status,400);
  assert.equal((await call('/usuarios',{token:admin})).status,200);
});
