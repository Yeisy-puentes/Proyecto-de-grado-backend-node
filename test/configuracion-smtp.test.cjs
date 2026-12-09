const { test } = require('node:test');
const assert = require('node:assert/strict');
process.env.INTERFAJAS_SMTP_KEY='a1'.repeat(32);
process.env.INTERFAJAS_SMTP_HOSTS='smtp.example.com, alternate.example.com';

let row = null, sent = [], checks = 0;
const dbPath=require.resolve('../src/config/db');
require.cache[dbPath]={id:dbPath,filename:dbPath,loaded:true,exports:{
  async execute(sql,args){
    if(sql.startsWith('SELECT')) return [[row].filter(Boolean)];
    if(sql.startsWith('INSERT')) { row={revision:1,activo:0,ajustes:args[0]}; return [{affectedRows:1}]; }
    if(sql.includes('SET ajustes=')){
      if(row.revision!==args[2]||row.activo) return [{affectedRows:0}];
      row.ajustes=args[0];
    } else {
      if(row.revision!==args[2]) return [{affectedRows:0}];
      row.activo=args[0];
    }
    row.revision++; return [{affectedRows:1}];
  },
}};
const nodemailer=require('nodemailer');
nodemailer.createTransport=options=>({
  async verify(){ checks++; assert.ok(options.secure || options.requireTLS); assert.equal(options.tls.rejectUnauthorized,true); if(options.auth.pass==='incorrecta') throw new Error('fake failure'); },
  async sendMail(m){ sent.push(m); }, close(){},
});
const smtp=require('../src/services/configuracion-smtp');
const draft={host:'smtp.example.com',mode:'tls',port:465,user:'avisos@example.com',from:'avisos@example.com',replyTo:'contacto@example.com',password:'ficticia'};
test('valida servidores, modos y custodia de contraseña',()=>{
  const cfg=smtp.normalize(draft);
  assert.notEqual(cfg.secret,draft.password);
  assert.equal(smtp.unseal(cfg.secret,cfg),draft.password);
  assert.throws(()=>smtp.unseal(cfg.secret,{...cfg,host:'alternate.example.com'}));
  assert.equal(smtp.normalize({...draft,password:''},cfg).secret,cfg.secret);
  for(const update of [{host:'127.0.0.1'},{host:'unauthorized.example.com'},{port:25},{from:'nombre\r\nother@example.com'}]){
    assert.throws(()=>smtp.normalize({...draft,...update}),{status:400});
  }
  assert.throws(()=>smtp.normalize({...draft,host:'alternate.example.com',password:''},cfg),{status:400});
});
test('guardar y probar no envían; activar verifica y solo luego habilita', async()=>{
  const saved=await smtp.save({...draft,revision:null,password:'incorrecta'},8);
  assert.equal(saved.enabled,false);
  assert.equal(saved.draft.passwordConfigured,true);
  assert.ok(!JSON.stringify(saved).includes('secret'));
  assert.ok(!JSON.stringify(row).includes('incorrecta'));
  await assert.rejects(smtp.action('activar',saved.revision,8),{status:422});
  await assert.rejects(smtp.send({to:'prueba@example.com'}),{status:503});
  const valid=await smtp.save({...draft,revision:saved.revision},8);
  await smtp.action('probar',valid.revision,8);
  assert.equal(sent.length,0);
  assert.equal((await smtp.current()).activo,0);
  await assert.rejects(smtp.action('activar',saved.revision,8),{status:409});
  const active=await smtp.action('activar',valid.revision,8);
  assert.equal(active.enabled,true);
  assert.equal(checks,3);
  assert.equal(sent.length,0);
  await assert.rejects(smtp.save({...draft,revision:active.revision},8),{status:409});
  await smtp.send({to:'prueba@example.com',from:'no-usar@example.com'});
  assert.equal(sent[0].from,draft.from);
  assert.equal(sent[0].replyTo,draft.replyTo);
  await smtp.action('desactivar',active.revision,8);
  await assert.rejects(smtp.send({to:'prueba@example.com'}),{status:503});
});
test('el API niega todas las operaciones SMTP al administrador operativo', async()=>{
  const app=require('express')();
  app.use((req,res,next)=>{req.usuario={nombre_rol:'Administrador',sub:8};next();});
  app.use('/api/configuracion/correo',require('../src/routes/configuracion-correo.routes'));
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  try {
    const url='http://127.0.0.1:'+server.address().port+'/api/configuracion/correo';
    for(const [method,path] of [['GET',''],['PUT',''],['POST','/probar'],['POST','/activar'],['POST','/desactivar']]){
      assert.equal((await fetch(url+path,{method})).status,403);
    }
  } finally { server.close(); }
});
