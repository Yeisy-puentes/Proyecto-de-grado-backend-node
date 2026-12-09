const test=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');

test('solo administradores: vista previa sin escrituras y lote atómico e idempotente',async()=>{
 let writes=[], audit=null, current='2000.00', saldoCambiado=false, selects=[], invalidated=0;
 const pool={
  async execute(sql,args) {
   selects.push({sql,args});
   assert.match(sql,/a\.fecha_real_entrega BETWEEN \? AND \?/);
   return [[{id:7,numero:'R7',detalle:'Ajuste de prueba',estado:'Entregado',fecha:'2026-12-08',saldo:'8000.00'}]];
  },
  async getConnection(){
   let pending=[], snapshot=audit;
   return { async beginTransaction(){}, async commit(){writes.push(...pending);},
    async rollback(){audit=snapshot;invalidated++;},release(){},
    async execute(sql,args){
     if(sql.startsWith('INSERT INTO pagos_masivos_lotes')){
      if(!audit)audit={huella:args[1],resultado:null};
      return [{}];
     }
     if(sql.startsWith('SELECT huella')) return [[audit]];
     if(sql.startsWith('SELECT id_tipo_pago'))return [[{id_tipo_pago:1}]];
     if(sql.includes('FROM arreglos')) {
      assert.match(sql,/a\.fecha_real_entrega BETWEEN \? AND \?/);
      assert.equal(args[0],'5');assert.equal(args[3],'7');
      return [[{valor:'10000.00',descuento:0,numero:'R7'}]];
     }
     if(sql.startsWith('SELECT monto'))return [[{monto:saldoCambiado?'3000.00':current}]];
     if(sql.startsWith('INSERT INTO pagos(')){pending.push(args);return [{insertId:19}];}
     if(sql.startsWith('UPDATE pagos_masivos_lotes')){audit.resultado=args[0];return [{}];}
     assert.fail('Unexpected SQL: '+sql);
    }
   };
  }
 };
 const db=require.resolve('../src/config/db');
 require.cache[db]={id:db,filename:db,loaded:true,exports:pool};
 const auth=require.resolve('../src/middlewares/auth.middleware');
 require.cache[auth]={exports:{requireRole:(...roles)=>(req,res,next)=>roles.includes(req.usuario.nombre_rol)?next():res.sendStatus(403)}};
 const app=express(); app.use(express.json(),(req,_res,next)=>{req.usuario={sub:9,nombre_rol:req.get('test-role')};next();},require('../src/routes/pagos-masivos.routes'));
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 const base='http://127.0.0.1:'+server.address().port;
 const filter={cliente:'5',tipo:'arreglos',por:'entrega',desde:'2026-12-07',hasta:'2026-12-09'};
 const p={...filter,filas:[{id:'7',saldo:'8000.00'}],fechaPago:'2026-12-08',metodo:'1',operacion:'b'.repeat(32)};
 const post=(data,rol='Administrador')=>fetch(base+'/confirmar',{method:'POST',headers:{'Content-Type':'application/json','test-role':rol},body:JSON.stringify(data)});
 try {
  assert.equal((await post(p,'Empleado')).status,403);
  const preview=await fetch(base+'/vista-previa?'+new URLSearchParams(filter),{headers:{'test-role':'Superadministrador'}});
  assert.equal(preview.status,200);
  assert.equal((await preview.json()).filas[0].saldo,'8000.00');
  assert.equal(writes.length,0);assert.equal(audit,null);assert.deepEqual(selects[0].args,['5','2026-12-07','2026-12-09']);
  saldoCambiado=true;
  assert.equal((await post(p)).status,409);assert.equal(writes.length,0);assert.equal(invalidated,1);
  saldoCambiado=false;
  const first=await post(p);
  assert.equal(first.status,200);const receipt=await first.json();
  assert.equal(receipt.total,'8000.00');assert.equal(receipt.cantidad,1);
  assert.deepEqual(await (await post(p)).json(),receipt);
  assert.deepEqual(writes,[['8000.00','2026-12-08','1','7']]);
  assert.equal((await post({...p,metodo:'2'})).status,409);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
