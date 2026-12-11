'use strict';

const { createPublicKey } = require('node:crypto');
const { challenge, verifyDeviceProof } = require('../utils/prueba-equipo-offline');
const { checkSubmission, openOperation } = require('../utils/sobre-operacion-offline');

const uid = /^[1-9]\d{0,19}$/;
const deviceId = /^[0-9a-f]{32}$/;
const fail = (status, message) => Object.assign(new Error(message), { status });
const denied = () => fail(403, 'No se pudo verificar el equipo autorizado.');
const clock = () => Math.floor(Date.now() / 1000);

function identity(device, owner) {
  if (typeof device !== 'string' || !deviceId.test(device) || !uid.test(String(owner))) {
    throw fail(400, 'Identificación de equipo inválida.');
  }
}

function publicKeyDer(pem) {
  try {
    if (typeof pem !== 'string' || pem.length > 512 || !pem.startsWith('-----BEGIN PUBLIC KEY-----')) throw new Error();
    const key = createPublicKey(pem);
    if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw new Error();
    return key.export({ type: 'spki', format: 'der' });
  } catch {
    throw fail(400, 'Clave pública del equipo inválida.');
  }
}

async function enrollment(c, device, owner) {
  identity(device, owner);
  const [[row]] = await c.execute(
    'SELECT clave_publica, activo FROM equipos_cifrados_offline WHERE equipo=? AND usuario=? FOR UPDATE',
    [device, String(owner)]
  );
  if (!row) return null;
  return { id: device, owner: String(owner), active: row.activo === 1 || row.activo === true,
    signingPublicKey: createPublicKey({ key: row.clave_publica, type: 'spki', format: 'der' }).export({ type: 'spki', format: 'pem' }) };
}

// The caller must bind owner to the freshly authenticated account; never accept an owner from request JSON.
async function enroll(c, device, owner, pem) {
  identity(device, owner);
  const der = publicKeyDer(pem);
  await c.execute(
    'INSERT INTO equipos_cifrados_offline (equipo,usuario,clave_publica) VALUES (?,?,?) ON DUPLICATE KEY UPDATE equipo=equipo',
    [device, String(owner), der]
  );
  const existing = await enrollment(c, device, owner);
  if (!existing?.active || !publicKeyDer(existing.signingPublicKey).equals(der)) {
    throw fail(409, 'No se puede sustituir la credencial de un equipo ya registrado.');
  }
}

async function revoke(c, device, owner) {
  identity(device, owner);
  await c.execute('UPDATE equipos_cifrados_offline SET activo=FALSE WHERE equipo=? AND usuario=?', [device, String(owner)]);
}

async function checkEnrollments(c, envelope, session, now) {
  const ids = [...new Set([String(session?.sub), String(envelope?.owner)])].sort();
  const enrolled = new Map();
  for (const owner of ids) enrolled.set(owner, await enrollment(c, envelope?.device, owner));
  const author = enrolled.get(String(envelope.owner));
  checkSubmission(envelope, session, author, now);
  const sender = enrolled.get(String(session.sub));
  if (!sender?.active) throw denied();
  return { author, sender };
}

async function issue(c, envelope, session, now = clock()) {
  await checkEnrollments(c, envelope, session, now);
  const entry = challenge({ device: envelope.device, uploader: session.sub, owner: envelope.owner, operation: envelope.operation, now });
  await c.execute(
    'INSERT INTO desafios_equipos_offline (nonce,equipo,remitente,autor,operacion,emitido) VALUES (?,?,?,?,?,?) ' +
    'ON DUPLICATE KEY UPDATE nonce=VALUES(nonce),emitido=VALUES(emitido),usado=FALSE',
    [entry.nonce, entry.device, entry.uploader, entry.owner, entry.operation, entry.issuedAt]
  );
  return entry;
}

// Call in the *same* transaction as permission checks and the domain receipt/write.
// A failure after this function must roll back the nonce consumption too.
async function consume(c, { nonce, signature, envelope, session, recipient, now = clock() }) {
  if (typeof nonce !== 'string' || !/^[0-9a-f]{64}$/.test(nonce)) throw denied();
  const { author, sender } = await checkEnrollments(c, envelope, session, now);
  const [[row]] = await c.execute(
    'SELECT nonce,equipo,remitente,autor,operacion,emitido,usado FROM desafios_equipos_offline WHERE nonce=? FOR UPDATE',
    [nonce]
  );
  const stored = row && { nonce:row.nonce, device:row.equipo, uploader:row.remitente, owner:row.autor,
    operation:row.operacion, issuedAt:Number(row.emitido), used:row.usado !== 0 && row.usado !== false };
  if (!verifyDeviceProof({ stored, enrollment:sender, authenticatedUser:session.sub, envelope, signature, now })) throw denied();
  const body = openOperation(envelope, session, author, recipient, now);
  const [result] = await c.execute('UPDATE desafios_equipos_offline SET usado=TRUE WHERE nonce=? AND usado=FALSE', [nonce]);
  if (result.affectedRows !== 1) throw denied();
  return body;
}

module.exports = { enroll, revoke, issue, consume };
