const {test}=require('node:test');
const assert=require('node:assert/strict');
const {scope,exportOperational}=require('../src/routes/copia-operativa.routes');
const {dependencies,manifest,readManifest,diff}=require('../src/utils/revision-copia-operativa');
test('compara revisiones individuales, no cambia la copia si la fuente no cambió',async()=>{
 const u={sub:1,nombre_rol:'Superadministrador',permisos:[]};
 const a=scope(u);
 const rows=[{fuente:'epoch',epoca:'fixture-epoch',revision:'0'},...Array.from(new Set(Object.values(dependencies(a)).flat()),fuente=>({fuente,revision:'0'}))];
 const initial=manifest(rows,a,u);
 assert.equal(diff(initial,null),null);
 assert.deepEqual([...diff(initial,readManifest(JSON.stringify(initial)))],[]);
 rows.find(r=>r.fuente==='medidas_cliente').revision='1';
 assert.deepEqual([...diff(manifest(rows,a,u),initial)],['orders','measurements']);
 const queries=[];
 await exportOperational({query:async q=>{queries.push(q);return [[]];}},a,new Set());
 assert.equal(queries.length,0);
 assert.equal(diff(manifest(rows,a,{...u,sub:2}),initial),null);
});
test('incluye cascada de arreglo en la revisión de los pagos; las revisiones se limitan al rol',()=>{
 const a=scope({nombre_rol:'Solo agenda',permisos:['agenda:ver']});
 assert(!dependencies(a).clients&&!dependencies(a).payments&&!dependencies(a).reportReceivables);
 assert(dependencies(scope({nombre_rol:'Operativo',permisos:['arreglos:ver']})).payments.includes('arreglos'));
 assert.equal(readManifest('{"scope":"incorrecto","tables":{}}'),null);
});
