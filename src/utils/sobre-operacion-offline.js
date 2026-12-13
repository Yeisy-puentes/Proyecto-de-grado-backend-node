'use strict';

const { createDecipheriv, privateDecrypt, verify, constants, createPrivateKey, createPublicKey } = require('node:crypto');
const { SUPERADMIN } = require('../services/tipos-rol');

const MAX_BYTES = 128 * 1024;
const MAX_AUTH_AGE_SEC = 5 * 60;
const USER = /^[1-9]\d{0,19}$/;
const UUID = /^[0-9a-f]{32}$/;
const KEY_ID = /^[a-zA-Z0-9_-]{1,64}$/;
const invalid = () => Object.assign(new Error('El sobre de sincronización no es válido.'), {status: 400});
const forbidden = () => Object.assign(new Error('No tienes permisos para sincronizar estos cambios.'), {status: 403});
const expired = () => Object.assign(new Error('Vuelve a iniciar sesión antes de sincronizar por otra cuenta.'), {status: 401});
const header = e => ['interfajas-queue',1,e.owner,e.device,e.operation,e.keyId];

function field(value, min, max) {
  if (typeof value !== 'string' || value.length > Math.ceil(max * 4 / 3) || !/^[\w-]+$/.test(value)) throw invalid();
  const bytes = Buffer.from(value, 'base64url');
  if (bytes.length < min || bytes.length > max || bytes.toString('base64url') !== value) throw invalid();
  return bytes;
}

function envelopeIdentity(e) {
  if (!e || e.v !== 1 ||
      typeof e.owner !== 'string' || !USER.test(e.owner) ||
      typeof e.device !== 'string' || !UUID.test(e.device) ||
      typeof e.operation !== 'string' || !UUID.test(e.operation) ||
      typeof e.keyId !== 'string' || !KEY_ID.test(e.keyId)) throw invalid();
}

// session and device must come from the verified JWT and live server registry, not the HTTP body.
function checkSubmission(e, session, device, now = Math.floor(Date.now() / 1000)) {
  envelopeIdentity(e);
  if (!session?.active || !USER.test(String(session.sub)) ||
      !device?.active || device.id !== e.device || String(device.owner) !== e.owner) throw forbidden();
  if (String(session.sub) === e.owner) return;
  if (session.role !== SUPERADMIN || session.trustedDevice !== e.device) throw forbidden();
  if (!Number.isSafeInteger(session.authenticatedAt) || session.authenticatedAt > now ||
      now - session.authenticatedAt > MAX_AUTH_AGE_SEC) throw expired();
}

function openOperation(e, session, device, recipient, now) {
  checkSubmission(e, session, device, now);
  if (!recipient || recipient.id !== e.keyId) throw invalid();
  const iv = field(e.iv, 12, 12);
  const encrypted = field(e.data, 17, MAX_BYTES + 16);
  const wrapped = field(e.wrapped, 256, 512);
  const signature = field(e.signature, 64, 64);

  let secret, clear, prefix, tail;
  try {
    const senderKey = createPublicKey(device.signingPublicKey);
    if (senderKey.asymmetricKeyType !== 'ec' || senderKey.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw invalid();
    const message = JSON.stringify([...header(e), e.wrapped, e.iv, e.data]);
    if (!verify('sha256', Buffer.from(message), {key: senderKey, dsaEncoding: 'ieee-p1363'}, signature)) throw invalid();
    const key = createPrivateKey(recipient.privateKey);
    if (key.asymmetricKeyType !== 'rsa' || key.asymmetricKeyDetails?.modulusLength < 2048) throw invalid();
    secret = privateDecrypt({key, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256'}, wrapped);
    if (secret.length !== 32) throw invalid();
    const decrypt = createDecipheriv('aes-256-gcm', secret, iv, {authTagLength: 16});
    decrypt.setAAD(Buffer.from(JSON.stringify(header(e))));
    decrypt.setAuthTag(encrypted.subarray(-16));
    prefix = decrypt.update(encrypted.subarray(0, -16));
    tail = decrypt.final();
    clear = Buffer.concat([prefix, tail]);
    const body = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(clear));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    return {author: e.owner, submittedBy: String(session.sub), device: e.device, operation: e.operation, body};
  } catch {
    throw invalid();
  } finally {
    for (const sensitive of [secret, clear, prefix, tail]) sensitive?.fill(0);
  }
}

module.exports = {checkSubmission, openOperation};
