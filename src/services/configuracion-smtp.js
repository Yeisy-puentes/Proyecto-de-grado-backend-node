const crypto = require('node:crypto');
const nodemailer = require('nodemailer');
const pool = require('../config/db');

const fail = (status, message) => Object.assign(new Error(message), {status});
const hosts = () => [...new Set((process.env.INTERFAJAS_SMTP_HOSTS || process.env.SMTP_HOST || '')
  .split(',').map(h => h.trim().toLowerCase()).filter(h => /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(h)))];
const key = () => {
  const raw = process.env.INTERFAJAS_SMTP_KEY || '';
  if (!/^[0-9a-f]{64}$/i.test(raw)) throw fail(503, 'Falta habilitar el cifrado de correo en el servidor.');
  return Buffer.from(raw, 'hex');
};
const binding = o => JSON.stringify([o.host,o.port,o.mode,o.user]);
function seal(value, options) {
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(binding(options)));
  const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv,cipher.getAuthTag(),data].map(b=>b.toString('base64url')).join('.');
}
function unseal(value, options) {
  const [iv,tag,data] = value.split('.').map(p=>Buffer.from(p,'base64url'));
  const dec = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  dec.setAAD(Buffer.from(binding(options))); dec.setAuthTag(tag);
  return Buffer.concat([dec.update(data),dec.final()]).toString('utf8');
}
const address = s => /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(s);
function normalize(body, previous) {
  const str = (k, n) => {
    const v = body?.[k] ?? '';
    if (typeof v !== 'string' || v.length > n || /[\x00-\x1f\x7f]/.test(v)) throw fail(400,'Revisa los campos de correo.');
    return v.trim();
  };
  const cfg = {host:str('host',253).toLowerCase(), mode:str('mode',12), port:Number(body?.port),
    user:str('user',254), from:str('from',254), replyTo:str('replyTo',254)};
  if (!hosts().includes(cfg.host)) throw fail(400,'Elige un servidor SMTP autorizado en el hosting.');
  if (!((cfg.mode==='tls'&&cfg.port===465)||(cfg.mode==='starttls'&&cfg.port===587))) throw fail(400,'Usa TLS (465) o STARTTLS (587).');
  if (!cfg.user || !address(cfg.from) || (cfg.replyTo&&!address(cfg.replyTo))) throw fail(400,'Revisa el usuario y las direcciones de correo.');
  const pass = body?.password;
  if (pass != null && (typeof pass!=='string' || pass.length>1024 || /[\x00-\x1f\x7f]/.test(pass))) throw fail(400,'Contraseña de correo inválida.');
  if (pass) cfg.secret = seal(pass,cfg);
  else if (previous?.secret && binding(previous)===binding(cfg)) cfg.secret = previous.secret;
  else throw fail(400,'Ingresa la contraseña al configurar o cambiar la conexión SMTP.');
  return cfg;
}
const decode = v => typeof v==='string' ? JSON.parse(v) : v;
const clean = cfg => {
  if (!cfg) return null;
  const {secret,...safe}=cfg;
  return {...safe, passwordConfigured:!!secret};
};
async function current() {
  const [[row]] = await pool.execute('SELECT revision,activo,ajustes FROM configuracion_smtp WHERE id=1');
  return row ? {...row, ajustes:decode(row.ajustes)} : null;
}
function view(row) {
  const serverReady = /^[0-9a-f]{64}$/i.test(process.env.INTERFAJAS_SMTP_KEY||'') && hosts().length>0;
  return {draft:clean(row?.ajustes), enabled:!!row?.activo, revision:row?.revision??null, allowedHosts:hosts(), serverReady};
}
function transport(cfg) {
  if (!hosts().includes(cfg.host)) throw fail(503,'El servidor SMTP ya no está autorizado.');
  return nodemailer.createTransport({host:cfg.host,port:cfg.port,secure:cfg.mode==='tls',requireTLS:cfg.mode==='starttls',
    tls:{rejectUnauthorized:true,minVersion:'TLSv1.2'},connectionTimeout:6500,greetingTimeout:6500,socketTimeout:8000,
    auth:{user:cfg.user,pass:unseal(cfg.secret,cfg)},disableFileAccess:true,disableUrlAccess:true});
}
async function save(body, who) {
  const old=await current();
  if (old?.activo) throw fail(409,'Desactiva los envíos antes de modificar su configuración.');
  if ((body?.revision??null)!==(old?.revision??null)) throw fail(409,'La configuración cambió. Actualiza la pantalla antes de guardar.');
  const cfg=normalize(body,old?.ajustes);
  if(!old) {
    try { await pool.execute('INSERT INTO configuracion_smtp (id,ajustes,modificado_por) VALUES (1,?,?)',[JSON.stringify(cfg),who]); }
    catch(e) { if(e.code==='ER_DUP_ENTRY') throw fail(409,'La configuración cambió. Actualiza la pantalla.'); throw fail(500,'No se pudo guardar la configuración.'); }
  } else {
    let result;
    try { [result]=await pool.execute('UPDATE configuracion_smtp SET ajustes=?,revision=revision+1,modificado_por=? WHERE id=1 AND revision=? AND activo=0',[JSON.stringify(cfg),who,old.revision]); }
    catch { throw fail(500,'No se pudo guardar la configuración.'); }
    if(!result.affectedRows) throw fail(409,'La configuración cambió. Actualiza la pantalla.');
  }
  return view(await current());
}
let checking=false;
async function verify(cfg) {
  if(checking) throw fail(429,'Ya hay una comprobación en curso.');
  checking=true;
  let smtp;
  try { smtp=transport(cfg); await smtp.verify(); }
  catch (e) { if(e.status) throw e; throw fail(422,'No se pudo verificar SMTP. Revisa el cifrado, la cuenta y la contraseña.'); }
  finally { smtp?.close(); checking=false; }
}
async function action(name, revision, who) {
  const row=await current();
  if(!row?.ajustes) throw fail(409,'Guarda primero la configuración de correo.');
  if(revision!==row.revision) throw fail(409,'La configuración cambió. Actualiza la pantalla.');
  if(name!=='desactivar') await verify(row.ajustes);
  if(name==='probar') return {ok:true};
  const [result]=await pool.execute('UPDATE configuracion_smtp SET activo=?,revision=revision+1,modificado_por=? WHERE id=1 AND revision=?',
    [name==='activar'?1:0,who,revision]);
  if(!result.affectedRows) throw fail(409,'La configuración cambió. Actualiza la pantalla.');
  return view(await current());
}
async function send(message) {
  let row;
  try { row=await current(); }
  catch(e) { if(e.code!=='ER_NO_SUCH_TABLE') throw fail(503,'No se pudo consultar la configuración de correo.'); }
  if (!row) {
    // Preserva instalaciones preexistentes hasta que se configure el panel.
    if(!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD || !process.env.MAIL_FROM)
      throw fail(503,'Los envíos de correo no están configurados.');
    const secure=process.env.SMTP_SECURE!=='false';
    const legacy=nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT)||(secure?465:587),
      secure,requireTLS:!secure,tls:{rejectUnauthorized:true},auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASSWORD}});
    try { return await legacy.sendMail({...message,from:process.env.MAIL_FROM}); } finally { legacy.close(); }
  }
  if(!row.activo) throw fail(503,'Los envíos de correo están desactivados.');
  const smtp=transport(row.ajustes);
  try { return await smtp.sendMail({...message,from:row.ajustes.from,replyTo:row.ajustes.replyTo||undefined}); }
  finally { smtp.close(); }
}
module.exports = { current, view, save, action, send, normalize, seal, unseal };
