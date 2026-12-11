'use strict';

const assert=require('node:assert/strict');
const {test}=require('node:test');
const {once}=require('node:events');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {generateKeyPairSync,createCipheriv,publicEncrypt,sign,randomBytes}=require('node:crypto');
const {proofMessage}=require('../src/utils/prueba-equipo-offline');
const {enrollmentMessage}=require('../src/repositories/equipo-offline.repository');
const {firmarToken}=require('../src/utils/jwt');
const enabled=process.env.INTERFAJAS_OFFLINE_FIXTURE==='1'&&process.env.DB_HOST==='127.0.0.1'&&
 process.env.DB_PORT==='4396'&&process.env.DB_NAME==='taller_arreglos';
const hex=()=>randomBytes(16).toString('hex');
const ec=()=>generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const pem=key=>key.publicKey.export({format:'pem',type:'spki'});
const sig=(key,msg)=>sign('sha256',msg,{key:key.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
const b=value=>Buffer.from(JSON.stringify(value));

test('reenvío cifrado de la cuenta ficticia conserva autor, permisos y un solo pedido y abono', {skip:!enabled}, async()=>{
 const rsa=generateKeyPairSync('rsa',{modulusLength:2048});
 process.env.INTERFAJAS_FIXTURE_REENVIO_KEY=rsa.privateKey.export({format:'pem',type:'pkcs8'});
 const pool=require('../src/config/db'), app=require('../src/app');
 const bcrypt=require('bcryptjs');
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port+'/api';
 const route='/sin-conexion/copia/cifrado/reenvio';
 const registration='/sin-conexion/copia/cifrado/equipos';
 const device=hex(),anotherDevice=hex(),install=ec(),employeeKey=ec(),adminKey=ec(),anotherInstall=ec();
 const pwd='ficticia-'+hex(), correo='prueba-'+hex()+'@example.test';
 let roleId, author, admin, newClient;
 async function http(path,{token,body,status=200}={}){
  const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
   ...(body===undefined?{}:{body:JSON.stringify(body)})});
  const text=await r.text(); assert.equal(r.status,status,text);
  try{return JSON.parse(text);}catch{return text;}
 }
 const login=(correo,contrasena)=>http('/auth/login',{body:{correo,contrasena}});
 const redact=async(r,keys,deviceId,key,emailPass)=>{
  const fields={device:deviceId,signing:pem(key),installation:pem(keys),issuedAt:Math.floor(Date.now()/1000)};
  await http(registration,{token:r.token,body:{...fields,contrasena:emailPass,proof:sig(keys,enrollmentMessage({...fields,owner:r.usuario.sub}))}});
 };
 function envelope(op){
  const meta={v:1,owner:String(author),device,operation:op.body.operacion,keyId:'fixture-v1'};
  const h=['interfajas-queue',1,meta.owner,device,meta.operation,meta.keyId];
  const raw=randomBytes(32), iv=randomBytes(12);
  try{
   const aes=createCipheriv('aes-256-gcm',raw,iv);aes.setAAD(b(h));
   const data=Buffer.concat([aes.update(b(op)),aes.final(),aes.getAuthTag()]).toString('base64url');
   const wrapped=publicEncrypt({key:rsa.publicKey,oaepHash:'sha256'},raw).toString('base64url'), ivStr=iv.toString('base64url');
   return {...meta,wrapped,iv:ivStr,data,signature:sig(employeeKey,b([...h,wrapped,ivStr,data]))};
  }finally{raw.fill(0);}
 }
 const reto=(token,value,status=200)=>http(route+'/reto',{token,body:{envelope:value},status});
 const packet=(challenge,value,key=adminKey)=>({nonce:challenge.nonce,signature:sig(key,proofMessage(challenge,value)),envelope:value});
 const send=(token,body,status)=>http(route,{token,body,status});
 const toggle=perm=>pool.execute('UPDATE rol_permisos SET permisos=? WHERE id_rol=?',[JSON.stringify(perm),roleId]);
 try{
  const ddl=readFileSync(resolve(__dirname,'../sql/migracion_registro_equipos_offline.sql'),'utf8');
  for(const s of ddl.split(';').filter(x=>x.trim()))await pool.query(s);
  const [rol]=await pool.execute('INSERT INTO roles(nombre_rol) VALUES (?)',['Prueba reenvío '+hex().slice(0,15)]);roleId=rol.insertId;
  await pool.execute('INSERT INTO rol_permisos(id_rol,permisos) VALUES (?,?)',[roleId,JSON.stringify(['pedidos:gestionar'])]);
  const [account]=await pool.execute('INSERT INTO usuarios(nombre_completo,correo,contrasena,id_rol) VALUES (?,?,?,?)',[
   'Cuenta ficticia para reenvío',correo,await bcrypt.hash(pwd,10),roleId
  ]);author=account.insertId;
  const adminPwd='InterfajasPrueba2026!';
  const a=await login('prueba-offline@example.test',adminPwd), e=await login(correo,pwd);admin=a.usuario.sub;
  assert.equal(a.usuario.nombre_rol,'Superadministrador');
  await redact(e,install,device,employeeKey,pwd);
  await redact(a,install,device,adminKey,adminPwd);
  const a2=await login('prueba-offline@example.test',adminPwd);
  await redact(a2,anotherInstall,anotherDevice,ec(),adminPwd);
  const client=await http('/clientes',{token:a.token,body:{nombre_completo:'Prueba reenvío cifrado '+hex(),cedula:String(Date.now()),telefono:'3000000099'},status:201});
  newClient=client.id_cliente;
  const day=new Date(Date.now()-18000000).toISOString().slice(0,10);
  const measure=await http('/medidas-clientes/'+newClient,{token:a.token,body:{fecha:day,dimensiones:{cintura:'79'}},status:201});
  const catalogue=await http('/ventas-productos/catalogo',{token:a.token});
  const product=catalogue.find(p=>Number(p.precio)===24000);assert(product);
  const [{id_tipo_pago:m}]=await http('/tipos-pago',{token:a.token});
  const target='/ventas-productos/clientes/'+newClient;
  const op=hex(), abonoOp=hex();
  const sale=envelope({path:target,body:{tipo:'remision',fecha:day,operacion:op,abono:{monto:'20000.00',metodo:String(m)},
    lineas:[{producto:product.id,cantidad:2,modalidad:'a_medida',medida:String(measure.id),prevista:day,hora:'17:30',precioEsperado:product.precio}]}});
  const expired=firmarToken({sub:admin,iat:Math.floor(Date.now()/1000)-301});
  await reto(expired,sale,401);
  const ch=await reto(a.token,sale);
  const first=packet(ch,sale);
  await send(e.token,first,403);
  await send(a.token,packet(ch,sale,employeeKey),403);
  await toggle(['pedidos:ver']);
  await send(a.token,first,403);
  await toggle(['pedidos:gestionar']);
  const result=await send(a.token,first,201);
  await send(a.token,first,403);
  const again=await send(a.token,packet(await reto(a.token,sale),sale),201);
  assert.equal(again.id,result.id);
  const history=await http(target,{token:a.token});
  assert.equal(history.documentos.length,1);
  const pedido=history.documentos[0].lineas[0];
  const pPath='/pedidos-productos/clientes/'+newClient+'/'+pedido.id+'/movimientos';
  const abono=envelope({path:pPath,body:{accion:'abono',monto:'3000.00',metodo:String(m),operacion:abonoOp,saldo_esperado:'28000.00',fecha_pago_local:day}});
  const pay=await reto(a.token,abono);
  await send(a.token,packet(pay,abono),201);
  await send(a.token,packet(await reto(a.token,abono),abono),201);
  const detalle=await http('/pedidos-productos/clientes/'+newClient+'?pedido='+pedido.id,{token:a.token});
  assert.deepEqual(detalle.pedidos[0].pagos.map(x=>Number(x.monto)),[20000,3000]);
  assert.equal(Number(detalle.pedidos[0].saldo),25000);
  const [auditoria]=await pool.execute('SELECT autor,remitente,accion FROM reenvios_cifrados_offline WHERE autor=? ORDER BY accion',[String(author)]);
  assert.deepEqual(auditoria.map(x=>[x.autor,x.remitente,x.accion]),[[String(author),String(admin),'pedido:abono'],[String(author),String(admin),'venta:alta']]);
  const latest=await reto(a.token,abono);
  await pool.execute('UPDATE equipos_cifrados_offline SET activo=0 WHERE equipo=? AND usuario=?',[device,String(author)]);
  await send(a.token,packet(latest,abono),403);
 }finally{
  await new Promise(ok=>server.close(ok));
  if(author){
   await pool.execute('DELETE FROM desafios_equipos_offline WHERE equipo=?',[device]);
   await pool.execute('DELETE FROM reenvios_cifrados_offline WHERE autor=?',[String(author)]);
   await pool.execute('DELETE FROM operaciones_offline WHERE usuario=?',[String(author)]);
   await pool.execute('DELETE FROM equipos_cifrados_offline WHERE equipo IN (?,?)',[device,anotherDevice]);
   await pool.execute('DELETE FROM instalaciones_cifradas_offline WHERE equipo IN (?,?)',[device,anotherDevice]);
   await pool.execute('DELETE FROM usuarios WHERE id_usuario=?',[author]);
  }
  if(roleId)await pool.execute('DELETE FROM roles WHERE id_rol=?',[roleId]);
  delete process.env.INTERFAJAS_FIXTURE_REENVIO_KEY;
  await pool.end();
 }
});
