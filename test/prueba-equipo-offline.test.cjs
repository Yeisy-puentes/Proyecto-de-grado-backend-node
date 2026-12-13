'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {generateKeyPairSync,sign}=require('node:crypto');
const {challenge,proofMessage,verifyDeviceProof}=require('../src/utils/prueba-equipo-offline');
const kp=()=>generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const actual=kp(), other=kp();
const envelope={v:1,device:'a'.repeat(32),operation:'b'.repeat(32),owner:'21',
  keyId:'fixture',wrapped:'wrapped',iv:'iv',data:'opaque',signature:'author-signature'};
const stored=challenge({...envelope,uploader:'10',now:1000});
const prove=(key, c=stored, e=envelope)=>sign('sha256',proofMessage(c,e),
  {key:key.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
const enrollment={owner:'10',id:envelope.device,active:true,
  signingPublicKey:actual.publicKey.export({format:'pem',type:'spki'})};
const valid={stored,enrollment,authenticatedUser:10,envelope,signature:prove(actual),now:1005};

test('accepts proof only from the enrolled submitter for the complete envelope',()=>{
 assert.equal(verifyDeviceProof(valid),true);
 assert.equal(verifyDeviceProof({...valid,signature:prove(other)}),false);
 for(const replacement of [{data:'other'},{owner:'22'},{operation:'c'.repeat(32)},{signature:'other'}]){
  assert.equal(verifyDeviceProof({...valid,envelope:{...envelope,...replacement}}),false);
 }
});
test('rejects different device, submitter, spent nonce, revoked key and expired proof',()=>{
 for(const replacement of [{authenticatedUser:11},
  {enrollment:{...enrollment,id:'c'.repeat(32)}},{enrollment:{...enrollment,active:false}},
  {stored:{...stored,used:true}},{stored:challenge({...envelope,uploader:'10',now:1000})},
  {now:1121},{now:999}]){
  assert.equal(verifyDeviceProof({...valid,...replacement}),false);
 }
});
