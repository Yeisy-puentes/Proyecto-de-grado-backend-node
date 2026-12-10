'use strict';

const { createPublicKey, createHash, verify, randomBytes } = require('node:crypto');

const UUID = /^[0-9a-f]{32}$/;
const NONCE = /^[0-9a-f]{64}$/;
const UID = /^[1-9]\d{0,19}$/;
const MAX_AGE = 120;

function challenge({device, uploader, operation, owner, now = Math.floor(Date.now() / 1000)}) {
  if (!UUID.test(device) || !UUID.test(operation) ||
      !UID.test(String(uploader)) || !UID.test(String(owner)) || !Number.isSafeInteger(now)) {
    throw new TypeError('Identidad de sincronización incompleta.');
  }
  return Object.freeze({device, uploader:String(uploader), operation, owner:String(owner),
    nonce:randomBytes(32).toString('hex'), issuedAt:now});
}

// A challenge must be read from a server-owned registry and consumed exactly once
// in the same transaction as the verified receipt. A device ID alone proves nothing.
function proofMessage(c, e) {
  const digest = createHash('sha256').update(JSON.stringify(
    [e.v,e.owner,e.device,e.operation,e.keyId,e.wrapped,e.iv,e.data,e.signature]
  )).digest('hex');
  return Buffer.from(JSON.stringify(
    ['interfajas-device-proof',1,c.nonce,c.issuedAt,c.device,c.uploader,c.owner,c.operation,digest]
  ));
}

function verifyDeviceProof({stored, enrollment, authenticatedUser, envelope, signature,
    now = Math.floor(Date.now() / 1000)}) {
  if (!stored || stored.used || !enrollment?.active || !envelope ||
      !NONCE.test(stored.nonce) || !Number.isSafeInteger(stored.issuedAt) || !Number.isSafeInteger(now) ||
      now < stored.issuedAt || now - stored.issuedAt > MAX_AGE ||
      String(authenticatedUser) !== stored.uploader || String(enrollment.owner) !== stored.uploader ||
      enrollment.id !== stored.device || stored.device !== envelope.device ||
      stored.operation !== envelope.operation || stored.owner !== envelope.owner ||
      typeof signature !== 'string' || !/^[A-Za-z0-9_-]{86}$/.test(signature)) return false;
  try {
    const bytes = Buffer.from(signature,'base64url');
    if (bytes.toString('base64url') !== signature) return false;
    const key = createPublicKey(enrollment.signingPublicKey);
    return key.asymmetricKeyType === 'ec' && key.asymmetricKeyDetails?.namedCurve === 'prime256v1' &&
      verify('sha256',proofMessage(stored,envelope),{key,dsaEncoding:'ieee-p1363'},bytes);
  } catch {
    return false;
  }
}

module.exports = {challenge,proofMessage,verifyDeviceProof};
