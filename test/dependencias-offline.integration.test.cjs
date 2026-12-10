const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const fixture=process.env.INTERFAJAS_OFFLINE_FIXTURE==='1'&&process.env.DB_HOST==='127.0.0.1'
 &&process.env.DB_PORT==='4396'&&process.env.DB_NAME==='taller_arreglos';
test('resuelve dependencias sin duplicar y protege ediciones obsoletas',{skip:!fixture},async()=>{
const app=require('../src/app');
const user={correo:'prueba-offline@example.test',contrasena:'InterfajasPrueba2026!'};
const server=app.listen(0,'127.0.0.1');
await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port+'/api';
const key=()=>require('node:crypto').randomUUID().replaceAll('-','');
const call=async(method,url,data,token)=>fetch(base+url,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data?{body:JSON.stringify(data)}:{})});
try{
 const token=(await (await call('POST','/auth/login',user)).json()).token;
 const cOp=key(),mOp=key(), sOp=key(), uOp=key();
 const original={nombre_completo:'Flujo dependiente ficticio',cedula:String(Date.now()),correo:null,telefono:'3000000099',direccion:null};
 let r=await call('POST','/clientes',{...original,operacion:cOp},token);assert.equal(r.status,201,await r.clone().text());
 const {id_cliente:id}=await r.json();
 const today=new Date(Date.now()-18000000).toISOString().slice(0,10);
 const medida={fecha:today,dimensiones:{cintura:'79.25'},observaciones:'Medida idempotente',operacion:mOp};
 r=await call('POST','/medidas-clientes/local-'+cOp,medida,token);assert.equal(r.status,201,await r.clone().text());const m=await r.json();
 r=await call('POST','/medidas-clientes/local-'+cOp,medida,token);assert.deepEqual(await r.json(),m);
 assert.equal((await call('POST','/medidas-clientes/local-'+cOp,{...medida,observaciones:'No editar por repetición'},token)).status,409);
 const catalogo=await (await call('GET','/ventas-productos/catalogo',undefined,token)).json();assert(catalogo.length);
 const venta={tipo:'remision',fecha:today,operacion:sOp,lineas:[{producto:catalogo[0].id,cantidad:1,modalidad:'a_medida',medida:'local-'+mOp,prevista:today,hora:'17:30',precioEsperado:catalogo[0].precio}]};
 r=await call('POST','/ventas-productos/clientes/local-'+cOp,venta,token);assert.equal(r.status,201,await r.clone().text());
 const doc=await r.json();
 r=await call('POST','/ventas-productos/clientes/local-'+cOp,venta,token);assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).id,doc.id);
 const historial=await (await call('GET','/ventas-productos/clientes/'+id,undefined,token)).json();assert.equal(historial.documentos.length,1);assert.equal(historial.documentos[0].lineas[0].medida,m.id);
 const ed={...original,nombre_completo:'Ficha ficticia editada',base:original,operacion:uOp};
 r=await call('PUT','/clientes/'+id,ed,token);assert.equal(r.status,200,await r.clone().text());
 r=await call('PUT','/clientes/'+id,ed,token);assert.equal(r.status,200,await r.clone().text());
 assert.equal((await call('PUT','/clientes/'+id,{...ed,nombre_completo:'Cambio de otra sesión',operacion:key()},token)).status,409);
 

}finally{await new Promise(resolve=>server.close(resolve));}
});

