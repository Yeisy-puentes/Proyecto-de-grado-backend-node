'use strict';

const { Router } = require('express');
const { createPrivateKey, createPublicKey } = require('node:crypto');
const pool = require('../config/db');
const { findSessionById } = require('../repositories/usuario.repository');
const { issue, consume } = require('../repositories/equipo-offline.repository');
const { nombrePublico, SUPERADMIN } = require('../services/tipos-rol');
const { efectivos } = require('../services/permisos');
const { operarUnaVez } = require('../utils/operaciones-offline');
const { assert, trans } = require('../utils/ventas');

const usuario = /^[1-9]\d{0,19}$/;
const cliente = x => Number(x) <= 2147483647;
function recipient() {
  const pem = process.env.INTERFAJAS_FIXTURE_REENVIO_KEY;
  if (!pem) return;
  try {
    const privateKey = createPrivateKey(pem);
    const bits = privateKey.asymmetricKeyDetails?.modulusLength;
    if (privateKey.asymmetricKeyType !== 'rsa' || ![2048,3072,4096].includes(bits)) return;
    return {id:'fixture-v1',privateKey:pem,publicKey:createPublicKey(privateKey).export({type:'spki',format:'pem'})};
  } catch { return undefined; }
}

async function identities(c, req, envelope) {
  const sub = String(req.usuario.sub);
  const owner = envelope?.owner;
  assert(typeof owner==='string' && usuario.test(owner),400,'Sobre inválido.');
  const byId = new Map();
  for (const id of [...new Set([sub,owner])].sort()) {
    const row = await findSessionById(id,c,true);
    assert(row?.activo,403,'No se puede sincronizar por una cuenta inactiva.');
    byId.set(id,row);
  }
  const rem = byId.get(sub), author = byId.get(owner);
  // Device membership is cryptographically checked by consume, not inferred from this selection.
  const session = {sub, active:true, role:nombrePublico(rem.nombre_rol),
    trustedDevice:envelope.device, authenticatedAt:req.authenticatedAt};
  return {session,author:{sub:owner,role:nombrePublico(author.nombre_rol),
    permisos:efectivos(author.nombre_rol,author.permisos)}};
}

function plan(operation, author) {
  assert(author.role===SUPERADMIN || author.permisos.includes('pedidos:gestionar'),403,'El autor no tiene permiso actual para gestionar pedidos.');
  const {path,method='POST',body} = operation.body;
  assert(method==='POST' && typeof path==='string' && body?.operacion===operation.operation,400,'Operación no admitida.');
  let m = path.match(/^\/ventas-productos\/clientes\/([1-9]\d{0,9}|local-[0-9a-f]{32})$/);
  if (m && (m[1].startsWith('local-')||cliente(m[1]))) {
    const {prepararVenta}=require('./ventas-productos.routes');
    return {action:'venta:alta',work:prepararVenta({params:{cliente:m[1]},body,usuario:author})};
  }
  m = path.match(/^\/pedidos-productos\/clientes\/([1-9]\d{0,9})\/([1-9]\d{0,14})\/movimientos$/);
  if (m && cliente(m[1]) && body.accion==='abono') {
    const {prepararMovimiento}=require('./pedidos-productos.routes');
    const mover=prepararMovimiento({params:{cliente:m[1],pedido:m[2]},body,usuario:author});
    return {action:'pedido:abono',work:async c=>{
      const result=await mover(c);
      assert(result.status<400,result.status,result.data.error);
      return [result.status,result.data];
    }};
  }
  throw Object.assign(new Error('Operación no admitida.'),{status:400});
}

module.exports = function createFixtureRouter({fixtureEnabled}) {
  const router = Router();
  router.use((req,res,next)=>{
    if(!fixtureEnabled())return res.sendStatus(404);
    res.set('Cache-Control','private, no-store');
    const key=recipient();
    if(!key)return res.sendStatus(404);
    req.offlineRecipient=key;
    next();
  });
  router.get('/llave',(req,res)=>res.json({id:req.offlineRecipient.id,publicKey:req.offlineRecipient.publicKey}));
  router.post('/reto',(req,res,next)=> trans(pool,res,next,async c=>{
    const {envelope}=req.body??{};
    const {session}=await identities(c,req,envelope);
    return [200,await issue(c,envelope,session)];
  }));
  router.post('/',(req,res,next)=> trans(pool,res,next,async c=>{
    const {nonce,signature,envelope}=req.body??{};
    const {session,author}=await identities(c,req,envelope);
    const op=await consume(c,{nonce,signature,envelope,session,recipient:req.offlineRecipient});
    const {action,work}=plan(op,author);
    return operarUnaVez(c,op.author,op.operation,action,op.body,async()=>{
      const result=await work(c);
      await c.execute('INSERT INTO reenvios_cifrados_offline (autor,operacion,remitente,equipo,accion) VALUES (?,?,?,?,?)',
        [op.author,op.operation,op.submittedBy,op.device,action]);
      return result;
    });
  },{lecturaConfirmada:true}));
  return router;
};
