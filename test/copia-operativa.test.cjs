const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fixtureEnabled,scope,exportOperational}=require('../src/routes/copia-operativa.routes');
test('la descarga solo puede habilitarse en la base sintética dedicada',()=>{
 const env={INTERFAJAS_OFFLINE_FIXTURE:'1',DB_HOST:'127.0.0.1',DB_PORT:'4396',DB_NAME:'taller_arreglos'};
 assert.equal(fixtureEnabled(env),true);
 for(const key of Object.keys(env))assert.equal(fixtureEnabled({...env,[key]:'diferente'}),false);
});
test('un rol limitado no consulta cuentas ni tablas completas fuera de su alcance',async()=>{
 const queries=[];
 const db={query:async sql=>{queries.push(sql);return [[]];}};
 const access=scope({nombre_rol:'Solo agenda',permisos:['agenda:ver']});
 const r=await exportOperational(db,access);
 assert(r.repairs&&r.orders);
 assert(!r.clients&&!r.payments&&!r.documents&&!r.measurements&&!r.stock);
 assert(queries.every(q=>!q.match(/\busuarios\b|contrasena|configuracion_smtp|cedula|correo|telefono/)));
});
