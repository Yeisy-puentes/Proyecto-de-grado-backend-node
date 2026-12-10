'use strict';

const assert = require('node:assert/strict');
const {test, before} = require('node:test');
const {generateKeyPairSync, webcrypto} = require('node:crypto');
const {openOperation, checkSubmission} = require('../src/utils/sobre-operacion-offline');

const id = {v:1, owner:'12', device:'a'.repeat(32), operation:'b'.repeat(32), keyId:'k1'};
const requester = {sub:34, active:true, role:'Superadministrador', trustedDevice:id.device, authenticatedAt:950};
const device = {id:id.device, owner:12, active:true};
const example = {path:'/clientes', body:{nombre_completo:'Persona ficticia'}};
let recipient, envelope;

before(async () => {
  const rsa = generateKeyPairSync('rsa', {modulusLength:2048});
  const ec = generateKeyPairSync('ec', {namedCurve:'prime256v1'});
  device.signingPublicKey = ec.publicKey.export({type:'spki', format:'pem'});
  recipient = {id:'k1', privateKey:rsa.privateKey.export({type:'pkcs8', format:'pem'})};
  const s = webcrypto.subtle;
  const pub = await s.importKey('spki', rsa.publicKey.export({type:'spki',format:'der'}), {name:'RSA-OAEP',hash:'SHA-256'}, false, ['encrypt']);
  const signer = await s.importKey('pkcs8', ec.privateKey.export({type:'pkcs8',format:'der'}), {name:'ECDSA',namedCurve:'P-256'}, false, ['sign']);
  const key = webcrypto.getRandomValues(new Uint8Array(32));
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const aes = await s.importKey('raw', key, 'AES-GCM', false, ['encrypt']);
  const h = ['interfajas-queue',1,id.owner,id.device,id.operation,id.keyId];
  const bytes = data => Buffer.from(JSON.stringify(data));
  const base64 = data => Buffer.from(data).toString('base64url');
  const wrapped = base64(await s.encrypt({name:'RSA-OAEP'}, pub, key));
  const ivEncoded = base64(iv);
  const data = base64(await s.encrypt({name:'AES-GCM',iv,additionalData:bytes(h)}, aes, bytes(example)));
  const signature = base64(await s.sign({name:'ECDSA',hash:'SHA-256'}, signer, bytes([...h, wrapped, ivEncoded, data])));
  envelope = {...id, wrapped, iv:ivEncoded, data, signature};
});

test('sincronización propia conserva la identidad del autor', () => {
  const result = openOperation(envelope,{sub:12,active:true,role:'Empleado'},device,recipient,1000);
  assert.deepEqual(result, {author:'12',submittedBy:'12',device:id.device,operation:id.operation,body:example});
});
test('solo superadministrador del mismo equipo y autenticado recientemente puede remitir cola ajena', () => {
  assert.equal(openOperation(envelope,requester,device,recipient,1000).submittedBy,'34');
  for (const changes of [{role:'Administrador'}, {role:'Empleado'}, {active:false}, {trustedDevice:'otro'}]) {
    assert.throws(() => checkSubmission(id,{...requester,...changes},device,1000), {status:403});
  }
  assert.throws(() => checkSubmission(id,requester,{...device,active:false},1000),{status:403});
  for (const time of [600,1001,undefined]) {
    assert.throws(() => checkSubmission(id,{...requester,authenticatedAt:time},device,1000),{status:401});
  }
});
test('el servidor rechaza cambiar el identificador firmado o el contenido cifrado', () => {
  assert.throws(() => openOperation({...envelope,operation:'c'.repeat(32)},requester,device,recipient,1000),{status:400});
  const data = Buffer.from(envelope.data,'base64url');
  data[0] ^= 1;
  assert.throws(() => openOperation({...envelope,data:data.toString('base64url')},requester,device,recipient,1000),{status:400});
});
