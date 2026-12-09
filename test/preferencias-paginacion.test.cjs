const {test}=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
test('la escritura se limita a la cuenta autenticada y valida vista y tamaño',async()=>{
 const calls=[];
 const db=require.resolve('../src/config/db');
 require.cache[db]={exports:{execute:async(sql,args)=>{calls.push(args);return [{}];}}};
 const app=express();
 app.use(express.json(),(req,res,next)=>{req.usuario={sub:117};next();},require('../src/routes/preferencias-paginacion.routes'));
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 const put=(vista,body)=>fetch('http://127.0.0.1:'+server.address().port+'/'+vista,{
  method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
 });
 try{
  assert.equal((await put('otra',{porPagina:50})).status,400);
  assert.equal((await put('pedidos',{porPagina:70})).status,400);
  assert.equal((await put('pedidos',{porPagina:50,idUsuario:2})).status,400);
  const r=await put('pedidos',{porPagina:50});
  assert.equal(r.status,200);assert.deepEqual(await r.json(),{vista:'pedidos',porPagina:50});
  assert.deepEqual(calls,[[117,'pedidos',50]]);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
