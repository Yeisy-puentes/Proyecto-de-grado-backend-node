// Prototype: allow only the dedicated synthetic fixture, never a deployed database.
const {manifest,readManifest,diff}=require('../utils/revision-copia-operativa');
const {Router}=require('express');
const pool=require('../config/db');
const {PARTIDAS}=require('../repositories/por-cobrar.repository');
const {estadoPedidoSQL}=require('../utils/estado-pedido');
const router=Router();
const {reservarNumeros}=require('../utils/reservas-numeros-trabajo');
const {trans}=require('../utils/ventas');
router.post('/numeros',(req,res,next)=>{
 if(!fixtureEnabled())return res.sendStatus(404);
 const tipo=req.body?.tipo,modulo=tipo==='arreglo'?'arreglos':tipo==='pedido'?'pedidos':null;
 if(!modulo)return res.status(400).json({error:'Tipo de trabajo inválido.'});
 if(req.usuario.nombre_rol!=='Superadministrador'&&!req.usuario.permisos?.includes(modulo+':gestionar'))return res.sendStatus(403);
 const admin=['Administrador','Superadministrador'].includes(req.usuario.nombre_rol);
 if(!admin&&req.body.cantidad>40)return res.status(403).json({error:'Solo un administrador puede ampliar ese límite.'});
 res.set('Cache-Control','private, no-store');
 return trans(pool,res,next,async c=>[200,await reservarNumeros(c,req.usuario.sub,req.body)]);
});
const maxRows=100000;
const limit=' LIMIT '+(maxRows+1);
const date=(column)=>"DATE_FORMAT("+column+",'%Y-%m-%d')";
const textId=column=>'CAST('+column+' AS CHAR)';
function fixtureEnabled(env=process.env){
  return env.INTERFAJAS_OFFLINE_FIXTURE==='1' && env.DB_HOST==='127.0.0.1' &&
    env.DB_PORT==='4396' && env.DB_NAME==='taller_arreglos';
}
function scope(u){
  const has=name=>u.nombre_rol==='Superadministrador'||u.permisos.includes(name+':ver');
  return {contacts:has('clientes'),repairs:has('clientes')||has('arreglos'),orders:has('pedidos'),
    products:has('productos'),agenda:has('agenda'),dashboard:has('dashboard'),reports:has('informes')};
}
async function exportOperational(db,access,only=null){
 const snapshot={version:2,at:Date.now(),access};
 async function get(key,sql){
  if(only!==null&&!only.has(key))return;
  const [rows]=await db.query(sql+limit);
  if(rows.length>maxRows)throw Object.assign(new Error('La copia supera el límite de esta versión de prueba.'),{status:413});
  snapshot[key]=rows;
 }
 const {contacts,repairs,orders,products,agenda,dashboard,reports}=access;
 if(contacts||repairs)await get('clients',`SELECT id_cliente,nombre_completo,cedula,telefono
  ${contacts?',correo,direccion,UNIX_TIMESTAMP(modificado_en)*1000000 modificacion_us':''}
  FROM clientes ORDER BY ${contacts?'modificado_en DESC,':''}id_cliente DESC`);
 if(repairs||agenda||dashboard){
  await get('repairs',`SELECT a.id_arreglo,a.id_cliente,c.nombre_completo,a.descripcion,a.id_estado,e.nombre_estado,
   ${textId('COALESCE(a.numero_operativo,a.referencia_anterior,a.id_arreglo)')} numero_visible,
   ${date('a.fecha_ingreso')} fecha_ingreso,a.hora_ingreso,${date('a.fecha_entrega')} fecha_entrega,a.hora_entrega
   ${repairs||agenda?`,a.valor,a.referido_por,COALESCE(pg.pagado,0) pagado,
     IF(a.saldo_verificable AND a.valor>=COALESCE(pg.pagado,0),a.valor-COALESCE(pg.pagado,0),NULL) saldo_pendiente,
     IF(LOWER(a.estado_anterior)='archivado' AND e.nombre_estado='Entregado','Archivado',NULL) estado_visible`:''}
   ${repairs?`,c.cedula,c.correo,c.telefono,e.orden estado_orden,${date('a.fecha_real_entrega')} fecha_real_entrega`:''}
   FROM arreglos a JOIN clientes c USING(id_cliente) JOIN estados e USING(id_estado)
   ${repairs||agenda?'LEFT JOIN (SELECT id_arreglo,SUM(monto) pagado FROM pagos GROUP BY id_arreglo) pg USING(id_arreglo)':''}
   ${!repairs&&!agenda?"WHERE e.nombre_estado IN ('Pendiente','En Proceso','En Taller','Listo')":''}
   ORDER BY a.id_arreglo DESC`);
 }
 if(repairs)await get('payments',`SELECT pg.id_pago,pg.monto,${date('pg.fecha_pago')} fecha_pago,pg.id_tipo_pago,pg.id_arreglo,
  COALESCE(tp.tipo_pago,'Sin método registrado') tipo_pago FROM pagos pg LEFT JOIN tipo_pago tp USING(id_tipo_pago)
  ORDER BY pg.fecha_pago,pg.id_pago`);
 if(orders||agenda)await get('orders',`SELECT ${textId('p.id_pedido')} id,${textId('COALESCE(p.numero_operativo,p.origen_id,p.id_pedido)')} numero,
   p.id_cliente cliente_id,c.nombre_completo cliente,p.producto_original producto,p.talla,p.modalidad,${estadoPedidoSQL} estado,
   ${date('p.fecha_prevista')} prevista,TIME_FORMAT(p.hora_prevista,'%H:%i') hora,p.referido_por,
   d.numero documento_numero,d.tipo documento_tipo
   ${orders?`,${textId('p.id_documento')} documento,p.referencia_original referencia,p.cantidad,p.valor,p.precio_unitario,p.descuento,p.bono,
      p.observaciones,p.saldo_verificable,${date('p.fecha_ingreso')} ingreso,${date('p.fecha_entrega')} entrega,
      TIME_FORMAT(p.hora_entrega,'%H:%i') hora_entrega,${textId('p.id_medida')} medida,${date('m.fecha')} fecha_medida,
      c.cedula buscador_cedula`:''}
   FROM pedidos_producto p JOIN clientes c USING(id_cliente)
   LEFT JOIN venta_documentos d ON d.id_documento=p.id_documento AND d.id_cliente=p.id_cliente
   ${orders?'LEFT JOIN medidas_cliente m ON m.id_medida=p.id_medida AND m.id_cliente=p.id_cliente':''}
   ORDER BY p.id_pedido DESC`);
 if(orders){
  await get('documents',`SELECT ${textId('id_documento')} id,id_cliente,tipo,numero,observaciones,resolucion,${date('fecha')} fecha
    FROM venta_documentos ORDER BY id_documento DESC`);
  await get('orderPayments',`SELECT ${textId('p.id_pedido')} pedido,${textId('p.id_pago')} id,p.clase,p.monto,
   ${date('p.fecha_pago')} fecha,t.tipo_pago metodo FROM pagos_pedido_producto p LEFT JOIN tipo_pago t USING(id_tipo_pago)
   ORDER BY p.id_pago`);
 }
 if(contacts||repairs||orders)await get('measurements',`SELECT id_cliente,${textId('id_medida')} id,${date('fecha')} fecha,dimensiones,observaciones
  FROM medidas_cliente ORDER BY fecha DESC,id_medida DESC`);
 if(products||orders){
  await get('products',`SELECT ${textId('id_producto')} id,referencia,nombre,descripcion,precio,activo FROM catalogo_productos
    ${products?'':'WHERE activo=1 AND precio IS NOT NULL'} ORDER BY nombre,id_producto`);
  await get('stock',`SELECT ${textId('i.id_producto')} id,i.talla,i.cantidad FROM inventario_productos i JOIN catalogo_productos c USING(id_producto)
    ${products?'':'WHERE c.activo=1 AND c.precio IS NOT NULL'} ORDER BY i.talla`);
 }
 if(products)await get('inventory',`SELECT ${textId('id_producto')} producto,talla,delta,motivo,DATE_FORMAT(fecha,'%Y-%m-%d %H:%i') fecha
   FROM inventario_movimientos ORDER BY id DESC`);
 if(repairs||agenda||orders)await get('paymentTypes','SELECT id_tipo_pago,tipo_pago FROM tipo_pago ORDER BY id_tipo_pago');
 if(repairs||agenda)await get('states','SELECT id_estado,nombre_estado,orden FROM estados ORDER BY orden');
 if(agenda)await get('reminders',`SELECT id_recordatorio,titulo,descripcion,${date('fecha')} fecha,hora,color
  FROM recordatorios ORDER BY fecha,hora,id_recordatorio`);
 if(reports){
  if(!repairs){
   await get('reportRepairs',`SELECT a.id_arreglo,a.id_cliente,c.nombre_completo,a.descripcion,e.nombre_estado,
    ${textId('COALESCE(a.numero_operativo,a.referencia_anterior,a.id_arreglo)')} numero_visible,
    ${date('a.fecha_ingreso')} fecha_ingreso,${date('a.fecha_entrega')} fecha_entrega,a.valor,
    COALESCE(pg.pagado,0) pagado,IF(a.saldo_verificable AND a.valor>=COALESCE(pg.pagado,0),a.valor-COALESCE(pg.pagado,0),NULL) saldo_pendiente
    FROM arreglos a JOIN clientes c USING(id_cliente) JOIN estados e USING(id_estado)
    LEFT JOIN (SELECT id_arreglo,SUM(monto) pagado FROM pagos GROUP BY id_arreglo) pg USING(id_arreglo) ORDER BY a.id_arreglo DESC`);
   await get('reportPayments',`SELECT pg.id_pago,pg.monto,${date('pg.fecha_pago')} fecha_pago,pg.id_arreglo,
    COALESCE(tp.tipo_pago,'Sin método registrado') tipo_pago FROM pagos pg LEFT JOIN tipo_pago tp USING(id_tipo_pago) ORDER BY pg.id_pago`);
  }
  if(!orders){
   await get('reportOrders',`SELECT ${date('fecha_ingreso')} ingreso,producto_original producto,cantidad,valor,descuento FROM pedidos_producto`);
   await get('reportOrderPayments',`SELECT ${date('fecha_pago')} fecha,monto FROM pagos_pedido_producto`);
  }
  await get('reportReceivables',`SELECT tipo,${textId('id')} id,${textId('numero')} numero,clienteId,cliente,detalle,estado,
    ${date('fecha')} fecha,${textId('saldo')} saldo,revisar FROM (${PARTIDAS}) x`);
 }
 return snapshot;
}
// Registration requires the account password and proof of possession of the
// installation key. Never expose this route outside the synthetic fixture.
router.post('/cifrado/equipos', (req,res,next)=>{
 if(!fixtureEnabled())return res.sendStatus(404);
 res.set('Cache-Control','private, no-store');
 if(!Object.values(scope(req.usuario)).some(Boolean))return res.sendStatus(403);
 const {contrasena,device,signing,installation,issuedAt,proof}=req.body??{};
 if(typeof contrasena!=='string'||!contrasena||Buffer.byteLength(contrasena)>72)return res.sendStatus(401);
 const bcrypt=require('bcryptjs');
 const {enrollInstallation}=require('../repositories/equipo-offline.repository');
 return trans(pool,res,next,async c=>{
  const [[user]]=await c.execute('SELECT activo, contrasena FROM usuarios WHERE id_usuario=? FOR UPDATE',[req.usuario.sub]);
  if(!user?.activo||!await bcrypt.compare(contrasena,user.contrasena))return [401,{error:'La contraseña no es válida.'}];
  await enrollInstallation(c,{owner:req.usuario.sub,device,signing,installation,issuedAt,proof});
  return [200,{registrado:true}];
 });
});
router.use('/cifrado/reenvio', require('./reenvio-cifrado-fixture.routes')({fixtureEnabled}));
router.get('/cifrado',(req,res)=>{
 if(!fixtureEnabled())return res.sendStatus(404);
 if(!Object.values(scope(req.usuario)).some(Boolean))return res.sendStatus(403);
 return res.set('Cache-Control','private, no-store').json({cifrado:true});
});
router.get('/',async(req,res,next)=>{
 if(!fixtureEnabled())return res.sendStatus(404);
 const access=scope(req.usuario);
 if(!Object.values(access).some(Boolean))return res.sendStatus(403);
 let db;
 try{
  db=await pool.getConnection();
  await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
  await db.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
  const [revisions]=await db.query('SELECT fuente,CAST(revision AS CHAR) revision,epoca FROM copia_operativa_revision');
  const current=manifest(revisions,access,req.usuario);
  const changed=diff(current,readManifest(req.get('X-Interfajas-Copia')));
  const data=await exportOperational(db,access,changed);
  const tables=Object.keys(data).filter(k=>Array.isArray(data[k]));
  const expected=changed??new Set(Object.keys(current.tables));
  if(tables.length!==expected.size||tables.some(k=>!expected.has(k)))throw new Error('Los datos exportados no coinciden con el manifiesto.');
  const body=JSON.stringify({...data,manifest:current,partial:changed!==null});
  if(Buffer.byteLength(body)>48*1024*1024)throw Object.assign(new Error('La copia excede 48 MB en esta versión de prueba.'),{status:413});
  await db.commit();
  res.set('Cache-Control','private, no-store').type('application/json').send(body);
 }catch(e){
  if(db)await db.rollback().catch(()=>{});
  next(e);
 }finally{db?.release();}
});
module.exports={router,fixtureEnabled,scope,exportOperational};
