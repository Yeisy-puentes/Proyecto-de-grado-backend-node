'use strict';

const { createPrivateKey, createPublicKey } = require('node:crypto');

const ID=/^[A-Za-z0-9_-]{1,48}$/;
const MAX_KEYS=8;
const validBits=new Set([2048,3072,4096]);

function createKeyring(active, entries) {
  if (typeof active!=='string'||!ID.test(active)||!entries||typeof entries!=='object'||Array.isArray(entries)) return;
  const values=Object.entries(entries);
  if(!values.length||values.length>MAX_KEYS)return;
  const keys=new Map();
  try {
    for (const [id,pem] of values) {
      if(!ID.test(id)||typeof pem!=='string'||pem.length>8192)return;
      const privateKey=createPrivateKey(pem);
      if(privateKey.asymmetricKeyType!=='rsa'||!validBits.has(privateKey.asymmetricKeyDetails?.modulusLength))return;
      const publicKey=createPublicKey(privateKey).export({type:'spki',format:'pem'});
      keys.set(id,Object.freeze({id,privateKey:pem,publicKey}));
    }
  }catch{return;}
  const current=keys.get(active);
  if(!current)return;
  // Publish one active public key. Older private keys remain available only for opening pending envelopes.
  return Object.freeze({
    current:Object.freeze({id:current.id,publicKey:current.publicKey}),
    forEnvelope:(id)=>typeof id==='string' && ID.test(id)?keys.get(id):undefined,
  });
}

function fixtureKeyring(env=process.env) {
  const key=env.INTERFAJAS_FIXTURE_REENVIO_KEY;
  return key ? createKeyring('fixture-v1',{'fixture-v1':key}) : undefined;
}

function configuredKeyring(env=process.env) {
  const raw=env.INTERFAJAS_REENVIO_LLAVES_JSON;
  if (typeof raw!=='string'||!raw||raw.length>MAX_KEYS*9000)return;
  try {return createKeyring(env.INTERFAJAS_REENVIO_LLAVE_ACTIVA,JSON.parse(raw));}
  catch{return;}
}

module.exports={fixtureKeyring,configuredKeyring};
