const {Router}=require('express');
const pool=require('../config/db');
const {requirePermission}=require('../middlewares/auth.middleware');
const {superaTresMeses}=require('../utils/baja-antiguedad');
const router=Router();
// El lector general conserva sus permisos de solo lectura en la vista local.
// Solo esta ruta usa, si está configurada, la cuenta con permisos acotados de bajas.
const poolBajas=process.env.BAJAS_DB_USER&&process.env.BAJAS_DB_PASSWORD
 ?require('mysql2/promise').createPool({host:process.env.DB_HOST,port:process.env.DB_PORT,
 database:process.env.DB_NAME,user:process.env.BAJAS_DB_USER,password:process.env.BAJAS_DB_PASSWORD,
 ssl:process.env.DB_SSL==='true'?{rejectUnauthorized:true}:undefined,connectionLimit:2})
 :pool;

const elegibles=new Set(['pendiente','en proceso','en taller','listo','recibido','arreglado','pedido','terminado','termidado']);
const habilitado=()=>process.env.INTERFAJAS_BAJAS==='1';
const valido=(tipo,ref)=>['arreglo','pedido'].includes(tipo)&&/^-?[1-9]\d{0,14}$/.test(ref)&&!(tipo==='pedido'&&ref.startsWith('-'));
const estadoElegible=item=>elegibles.has(String(item.estado||'').trim().toLowerCase());
async function trabajo(c,tipo,referencia,lock=false){
  const q=tipo==='arreglo'?`SELECT a.id_cliente,e.nombre_estado estado,DATE_FORMAT(a.fecha_entrega,'%Y-%m-%d') fecha FROM arreglos a JOIN estados e USING(id_estado) WHERE a.id_arreglo=?`
   :`SELECT id_cliente,estado_original estado,DATE_FORMAT(fecha_prevista,'%Y-%m-%d') fecha FROM pedidos_producto WHERE id_pedido=?`;
  const [[item]]=await c.execute(q+(lock?' FOR UPDATE':''),[referencia]);
  return item;
}
router.get('/elegibilidad/:tipo/:referencia',(req,res,next)=>requirePermission(req.params.tipo==='pedido'?'pedidos:gestionar':'arreglos:gestionar')(req,res,next),async(req,res,next)=>{
  res.set('Cache-Control','no-store');
  const {tipo,referencia}=req.params;
  if(!habilitado()||!valido(tipo,referencia))return res.json({habilitado:false});
  try{
   const item=await trabajo(pool,tipo,referencia);
   if(!item||!estadoElegible(item)||!superaTresMeses(item.fecha))return res.json({habilitado:false});
   const [[baja]]=await pool.execute('SELECT referencia FROM bajas_trabajo WHERE tipo=? AND referencia=?',[tipo,referencia]);
   if(baja)return res.json({habilitado:false});
   res.json({habilitado:true});
  }catch(e){next(e);}
});
router.post('/:tipo/:referencia',(req,res,next)=>requirePermission(req.params.tipo==='pedido'?'pedidos:gestionar':'arreglos:gestionar')(req,res,next),async(req,res,next)=>{
 if(!habilitado())return res.status(405).json({error:'Las bajas no están habilitadas en esta copia'});
 const {tipo,referencia}=req.params;const {motivo}=req.body||{};
 if(!valido(tipo,referencia)||typeof motivo!=='string'||motivo.trim().length<3||motivo.trim().length>300)return res.status(400).json({error:'Indica el motivo de la baja (3 a 300 caracteres).'});
 let c;
 try{
  c=await poolBajas.getConnection(); await c.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED'); await c.beginTransaction();
  const item=await trabajo(c,tipo,referencia,true);
  if(!item){await c.rollback();return res.status(404).json({error:'No se encontró el trabajo'});}
  const [[previo]]=await c.execute('SELECT referencia FROM bajas_trabajo WHERE tipo=? AND referencia=?',[tipo,referencia]);
  if(previo){await c.commit();return res.json({estado:'Dado de baja'});}
  if(!estadoElegible(item)){await c.rollback();return res.status(409).json({error:'Solo se pueden dar de baja trabajos aún sin entregar.'});}
  if(!superaTresMeses(item.fecha)){await c.rollback();return res.status(409).json({error:'La fecha prevista de entrega debe tener más de tres meses.'});}
  await c.execute('INSERT INTO bajas_trabajo(tipo,referencia,id_cliente,estado_anterior,motivo,actor) VALUES(?,?,?,?,?,?)',[tipo,referencia,item.id_cliente,item.estado,motivo.trim(),req.usuario.sub]);
  if(tipo==='arreglo'){
   const [r]=await c.execute("UPDATE arreglos SET id_estado=(SELECT id_estado FROM estados WHERE nombre_estado='Dado de baja') WHERE id_arreglo=?",[referencia]);
   if(r.affectedRows!==1)throw Error('No se pudo guardar el estado');
  }
  if(tipo==='pedido')await c.execute("UPDATE pedidos_producto SET estado_original='Dado de baja' WHERE id_pedido=?",[referencia]);
  await c.commit();res.status(201).json({estado:'Dado de baja'});
 }catch(e){if(c)await c.rollback();next(e);}finally{c?.release();}
});
module.exports=router;
