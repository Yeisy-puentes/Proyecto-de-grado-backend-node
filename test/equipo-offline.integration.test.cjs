'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { createCipheriv, generateKeyPairSync, publicEncrypt, randomBytes, sign } = require('node:crypto');
const { proofMessage } = require('../src/utils/prueba-equipo-offline');
const repo = require('../src/repositories/equipo-offline.repository');

const enabled = process.env.INTERFAJAS_OFFLINE_FIXTURE === '1' &&
  process.env.DB_HOST === '127.0.0.1' && process.env.DB_PORT === '4396' &&
  process.env.DB_NAME === 'taller_arreglos';

test('registra equipos, rechaza otras cuentas y consume el nonce en la transacción de escritura', { skip: !enabled }, async () => {
  const mysql = require('mysql2/promise');
  const c = await mysql.createConnection({ host:'127.0.0.1', port:4396, database:'taller_arreglos',
    user:process.env.DB_USER, password:process.env.DB_PASSWORD });
  const tx = async fn => {
    await c.beginTransaction();
    try { const result = await fn(); await c.commit(); return result; }
    catch (e) { await c.rollback(); throw e; }
  };
  const ec = () => generateKeyPairSync('ec', { namedCurve:'prime256v1' });
  const author = ec(), sender = ec(), other = ec();
  const pem = key => key.publicKey.export({type:'spki',format:'pem'});
  const rsa = generateKeyPairSync('rsa', {modulusLength:2048});
  const recipient = {id:'fixture',privateKey:rsa.privateKey.export({format:'pem',type:'pkcs8'})};
  const ids = {v:1, owner:'21', device:randomBytes(16).toString('hex'),
    operation:randomBytes(16).toString('hex'), keyId:recipient.id};
  const business = {path:'/clientes',body:{nombre_completo:'Persona ficticia'}};
  const h = ['interfajas-queue',1,ids.owner,ids.device,ids.operation,ids.keyId];
  const secret = randomBytes(32), iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm',secret,iv);
  cipher.setAAD(Buffer.from(JSON.stringify(h)));
  const data = Buffer.concat([cipher.update(JSON.stringify(business)),cipher.final(),cipher.getAuthTag()]).toString('base64url');
  const wrapped = publicEncrypt({key:rsa.publicKey,oaepHash:'sha256'},secret).toString('base64url');
  const iv64 = iv.toString('base64url');
  const signature = (key,msg) => sign('sha256',msg,{key:key.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
  const envelope = {...ids,wrapped,iv:iv64,data,signature:signature(author,Buffer.from(JSON.stringify([...h,wrapped,iv64,data])))};
  const session = {sub:'10',active:true,role:'Superadministrador',trustedDevice:ids.device,authenticatedAt:950};
  const args = (r,key=sender,as=session) => ({nonce:r.nonce,signature:signature(key,proofMessage(r,envelope)),
    envelope,session:as,recipient,now:1004});
  try {
    // Session-local tables ensure this test never edits the fixture's persistent tables.
    const ddl = readFileSync(resolve(__dirname,'../sql/migracion_registro_equipos_offline.sql'),'utf8');
    for (const sql of ddl.split(';').filter(x=>x.trim())) {
      await c.query(sql.replace('CREATE TABLE IF NOT EXISTS','CREATE TEMPORARY TABLE'));
    }
    await c.query('CREATE TEMPORARY TABLE recibo_prueba (operacion CHAR(32) PRIMARY KEY) ENGINE=InnoDB');
    await tx(()=>repo.enroll(c,ids.device,ids.owner,pem(author)));
    await assert.rejects(tx(()=>repo.issue(c,envelope,session,1000)),{status:403});
    await tx(()=>repo.enroll(c,ids.device,session.sub,pem(sender)));
    await tx(()=>repo.enroll(c,ids.device,session.sub,pem(sender)));
    await assert.rejects(tx(()=>repo.enroll(c,ids.device,session.sub,pem(other))),{status:409});
    await assert.rejects(tx(()=>repo.issue(c,envelope,{...session,role:'Administrador'},1000)),{status:403});
    const r = await tx(()=>repo.issue(c,envelope,session,1000));
    await assert.rejects(tx(()=>repo.consume(c,args(r,other))),{status:403});
    await assert.rejects(tx(()=>repo.consume(c,args(r,sender,{...session,role:'Empleado'}))),{status:403});
    await assert.rejects(tx(()=>repo.consume(c,{...args(r),now:1121})),{status:403});
    const write = async () => {
      const operation = await repo.consume(c,args(r));
      assert.deepEqual(operation,{author:'21',submittedBy:'10',device:ids.device,operation:ids.operation,body:business});
      await c.execute('INSERT INTO recibo_prueba VALUES (?)',[operation.operation]);
    };
    await assert.rejects(tx(async()=>{ await write(); throw new Error('rollback'); }),/rollback/);
    const [[empty]] = await c.query('SELECT COUNT(*) n FROM recibo_prueba');
    assert.equal(empty.n,0);
    await tx(write);
    await assert.rejects(tx(write),{status:403});
    const [[one]] = await c.query('SELECT COUNT(*) n FROM recibo_prueba');
    assert.equal(one.n,1);
    const fresh = await tx(()=>repo.issue(c,envelope,session,1003));
    assert.notEqual(fresh.nonce,r.nonce);
    await tx(()=>repo.revoke(c,ids.device,ids.owner));
    await assert.rejects(tx(()=>repo.consume(c,args(fresh))),{status:403});
    await assert.rejects(tx(()=>repo.enroll(c,ids.device,ids.owner,pem(author))),{status:409});
  } finally { secret.fill(0); await c.end(); }
});

test('la ruta de prueba exige contraseña actual y prueba de la instalación registrada', { skip: !enabled }, async () => {
  const { once } = require('node:events');
  const app = require('../src/app');
  const pool = require('../src/config/db');
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  const url = 'http://127.0.0.1:'+server.address().port+'/api';
  const call = (p,body,token) => fetch(url+p,{method:'POST',
    headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  const device = randomBytes(16).toString('hex');
  const pwd = 'InterfajasPrueba2026!';
  try {
    const ddl = readFileSync(resolve(__dirname,'../sql/migracion_registro_equipos_offline.sql'),'utf8');
    for (const sql of ddl.split(';').filter(x=>x.trim())) await pool.query(sql);
    const login = await call('/auth/login',{correo:'prueba-offline@example.test',contrasena:pwd});
    assert.equal(login.status,200);
    const {token,usuario}=await login.json();
    const pem = key => key.export({type:'spki',format:'pem'});
    const ec=()=>generateKeyPairSync('ec',{namedCurve:'prime256v1'});
    const signer=ec(), installation=ec(), other=ec();
    const body={device,signing:pem(signer.publicKey),installation:pem(installation.publicKey),issuedAt:Math.floor(Date.now()/1000)};
    const signed = (fields, key) => ({ ...fields, contrasena:pwd,
      proof:sign('sha256',repo.enrollmentMessage({...fields,owner:usuario.sub}),
        {key:key.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url') });
    const path='/sin-conexion/copia/cifrado/equipos';
    const good=signed(body,installation);
    assert.equal((await call(path,good)).status,401);
    assert.equal((await call(path,{...good,contrasena:'incorrecta'},token)).status,401);
    assert.equal((await call(path,signed({...body,issuedAt:body.issuedAt-121},installation),token)).status,403);
    assert.equal((await call(path,signed(body,other),token)).status,403);
    assert.equal((await call(path,{...good,owner:'999999'},token)).status,200);
    const [[association]]=await pool.execute('SELECT usuario FROM equipos_cifrados_offline WHERE equipo=?',[device]);
    assert.equal(association.usuario,String(usuario.sub));
    assert.equal((await call(path,signed({...body,installation:pem(other.publicKey)},other),token)).status,403);
    assert.equal((await call(path,signed({...body,signing:pem(other.publicKey)},installation),token)).status,409);
    const original=process.env.INTERFAJAS_OFFLINE_FIXTURE;
    process.env.INTERFAJAS_OFFLINE_FIXTURE='0';
    try { assert.equal((await call(path,good,token)).status,404); }
    finally { process.env.INTERFAJAS_OFFLINE_FIXTURE=original; }
  } finally {
    await pool.execute('DELETE FROM equipos_cifrados_offline WHERE equipo=?',[device]);
    await pool.execute('DELETE FROM instalaciones_cifradas_offline WHERE equipo=?',[device]);
    await new Promise(ok=>server.close(ok));
    await pool.end();
  }
});
