const {Router}=require('express');
const {createHash}=require('node:crypto');
const {requireRole}=require('../middlewares/auth.middleware');
const {SUPERADMIN,ADMIN_OPERATIVO}=require('../services/tipos-rol');
const {estadoPedidoSQL}=require('../utils/estado-pedido');
const {monto}=require('../utils/montos');
const pool=require('../config/db');
const router=Router();
router.use(requireRole(SUPERADMIN,ADMIN_OPERATIVO));
router.use((_,res,next)=>{res.set('Cache-Control','no-store');next();});
const MAX=50;
const err=(status,message)=>Object.assign(new Error(message),{status});
const id=x=>typeof x==='string'&&/^[1-9]\d{0,17}$/.test(x);
const itemId=x=>typeof x==='string'&&/^-?[1-9]\d{0,17}$/.test(x);
const day=x=>typeof x==='string'&&/^[1-9]\d{3}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const cop=n=>n/100n+'.'+String(n%100n).padStart(2,'0');
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Bogota'}).format(new Date());
const guard=fn=>async(req,res,next)=>{try{res.json(await fn(req));}catch(e){
 if(e.status)return res.status(e.status).json({error:e.message});
 if(e.code==='ER_NO_SUCH_TABLE')return res.status(503).json({error:'El registro masivo todavía no está habilitado.'});
 next(e);
}};
function filtros(v){
 const {cliente,tipo,por,desde,hasta}=v??{};
 if(!id(cliente)||!['arreglos','pedidos'].includes(tipo)||!['registro','entrega'].includes(por)||
   !day(desde)||!day(hasta)||desde>hasta)throw err(400,'Selecciona un cliente, tipo y rango de fechas válido.');
 return {cliente,tipo,por,desde,hasta};
}
function fuente(f) {
 if(f.tipo==='arreglos')return {
  llave:'a.id_arreglo', cliente:'a.id_cliente',
  fecha:f.por==='registro'?'a.fecha_ingreso':'a.fecha_real_entrega',
  select:`a.id_arreglo id,CAST(COALESCE(a.numero_operativo,a.referencia_anterior,a.id_arreglo) AS CHAR) numero,
  a.descripcion detalle,e.nombre_estado estado,a.saldo_verificable,a.valor,0 descuento,
  LOWER(COALESCE(a.estado_anterior,''))='archivado' archivado`,
  from:'arreglos a JOIN estados e USING(id_estado)',
  pago:'pagos', fk:'id_arreglo',
  estado:"e.nombre_estado IN ('En Proceso','En Taller','Listo','Entregado') AND LOWER(COALESCE(a.estado_anterior,''))<>'archivado'"
 };
 return {
  llave:'p.id_pedido',cliente:'p.id_cliente',fecha:f.por==='registro'?'p.fecha_ingreso':'p.fecha_entrega',
  select:`CAST(p.id_pedido AS CHAR) id,CAST(COALESCE(p.numero_operativo,p.origen_id,p.id_pedido) AS CHAR) numero,
   p.producto_original detalle,${estadoPedidoSQL} estado,p.saldo_verificable,p.valor,COALESCE(p.descuento,0) descuento,0 archivado`,
  from:'pedidos_producto p',pago:'pagos_pedido_producto',fk:'id_pedido',
  estado:`${estadoPedidoSQL} IN ('Pendiente','En confección','Listo','Entregado')`
 };
}
function base(t){return `${t.cliente}=? AND ${t.fecha} BETWEEN ? AND ? AND ${t.estado} AND ${t.llave} IS NOT NULL AND ${t.llave}<>0 AND`}
const elig=t=>base(t)+` ${t.llave.split('.')[0]}.saldo_verificable=1`;
router.get('/clientes',guard(async req=>{
 const q=String(req.query.q??'').trim();
 if(q.length<2)return [];
 if(q.length>100)throw err(400,'La búsqueda es demasiado larga.');
 const [rows]=await pool.execute(
  "SELECT CAST(id_cliente AS CHAR) id,nombre_completo nombre,cedula FROM clientes WHERE nombre_completo LIKE ? ESCAPE '=' OR cedula=? ORDER BY nombre_completo,id_cliente LIMIT 20",
  ['%'+q.replace(/[=%_]/g,'=$&')+'%',q]);
 return rows;
}));
router.get('/metodos',guard(async()=>{const [r]=await pool.execute('SELECT CAST(id_tipo_pago AS CHAR) id,tipo_pago nombre FROM tipo_pago ORDER BY tipo_pago');return r;}));
router.get('/vista-previa',guard(async req=>{
 const f=filtros(req.query), t=fuente(f), alias=t.llave.split('.')[0], descuento=f.tipo==='pedidos'?'COALESCE(p.descuento,0)':'0';
 const saldo=`${alias}.valor-${descuento}-COALESCE((SELECT SUM(pg.monto) FROM ${t.pago} pg WHERE pg.${t.fk}=${t.llave}),0)`;
 const [rows]=await pool.execute(`SELECT ${t.select},DATE_FORMAT(${t.fecha},'%Y-%m-%d') fecha,CAST(${saldo} AS CHAR) saldo
 FROM ${t.from} WHERE ${elig(t)} AND (${saldo})>0 ORDER BY ${t.fecha},${t.llave} LIMIT ${MAX+1}`,[f.cliente,f.desde,f.hasta]);
 return {filas:rows.slice(0,MAX).map(r=>({id:String(r.id),numero:r.numero,detalle:r.detalle,estado:r.estado,fecha:r.fecha,saldo:cop(monto(r.saldo))})),limitado:rows.length>MAX,max:MAX};
}));
router.post('/confirmar',guard(async req=>{
 const f=filtros(req.body), t=fuente(f), {filas,metodo,fechaPago,operacion}=req.body;
 if(!id(metodo)||!day(fechaPago)||fechaPago>today()||typeof operacion!=='string'||!/^[a-f0-9]{32}$/.test(operacion)||
   !Array.isArray(filas)||filas.length<1||filas.length>MAX||filas.some(r=>!r||!itemId(r.id)||monto(r.saldo)===null||monto(r.saldo)<=0n)||
   new Set(filas.map(r=>r.id)).size!==filas.length)throw err(400,'Revisa la selección, el método y la fecha del pago.');
 const seleccion=filas.map(r=>({id:r.id,saldo:cop(monto(r.saldo))})).sort((a,b)=>BigInt(a.id)<BigInt(b.id)?-1:1);
 const actor=req.usuario.sub;
 const huella=createHash('sha256').update(JSON.stringify({f,seleccion,metodo,fechaPago,actor})).digest('hex');
 const c=await pool.getConnection();
 try{
  await c.beginTransaction();
  await c.execute('INSERT INTO pagos_masivos_lotes(operacion,huella,id_usuario,id_cliente,tipo,fecha_pago,id_tipo_pago) VALUES(?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE operacion=operacion',
   [operacion,huella,actor,f.cliente,f.tipo,fechaPago,metodo]);
  const [[lote]]=await c.execute('SELECT huella,resultado FROM pagos_masivos_lotes WHERE operacion=? FOR UPDATE',[operacion]);
  if(lote.huella!==huella)throw err(409,'La operación ya existe con otros datos.');
  if(lote.resultado){await c.commit();return typeof lote.resultado==='string'?JSON.parse(lote.resultado):lote.resultado;}
  const [[method]]=await c.execute('SELECT id_tipo_pago FROM tipo_pago WHERE id_tipo_pago=?',[metodo]);
  if(!method)throw err(400,'Selecciona un método de pago válido.');
  const detalle=[];let total=0n;
  for(const row of seleccion){
   const [[trabajo]]=await c.execute(`SELECT ${t.select} FROM ${t.from} WHERE ${elig(t)} AND ${t.llave}=? FOR UPDATE`,[f.cliente,f.desde,f.hasta,row.id]);
   if(!trabajo)throw err(409,'Cambió un registro seleccionado. Genera otra vista previa.');
   const [pagos]=await c.execute(`SELECT monto FROM ${t.pago} WHERE ${t.fk}=? FOR UPDATE`,[row.id]);
   const bruto=monto(trabajo.valor),descuento=monto(trabajo.descuento);
   const importes=pagos.map(p=>monto(p.monto));
   if(bruto===null||descuento===null||importes.some(m=>m===null))throw err(409,'Un saldo necesita conciliación.');
   const saldo=bruto-descuento-importes.reduce((sum,x)=>sum+x,0n);
   if(saldo<=0n||saldo!==monto(row.saldo))throw err(409,'Cambió un saldo seleccionado. Genera otra vista previa.');
   const [pago]=f.tipo==='arreglos'
    ? await c.execute('INSERT INTO pagos(monto,fecha_pago,id_tipo_pago,id_arreglo) VALUES(?,?,?,?)',[row.saldo,fechaPago,metodo,row.id])
    : await c.execute("INSERT INTO pagos_pedido_producto(id_pedido,fecha_pago,monto,id_tipo_pago,clase) VALUES(?,?,?,?,'abono')",[row.id,fechaPago,row.saldo,metodo]);
   detalle.push({id:row.id,numero:trabajo.numero,pago:String(pago.insertId),saldo:row.saldo});
   total+=saldo;
  }
  const resultado={operacion,cantidad:seleccion.length,total:cop(total),detalle};
  await c.execute('UPDATE pagos_masivos_lotes SET resultado=? WHERE operacion=?',[JSON.stringify(resultado),operacion]);
  await c.commit();return resultado;
 }catch(e){await c.rollback();throw e;}finally{c.release();}
}));
module.exports=router;
