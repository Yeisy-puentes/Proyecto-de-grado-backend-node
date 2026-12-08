const {Router}=require('express');
const {moduleAccess}=require('../middlewares/auth.middleware');
const pool=require('../config/db');
const {fecha,hoy,assert,trans}=require('../utils/ventas');
const {tipoValido,bloquearTipo}=require('../utils/series-documentos');

const router=Router();
router.use(moduleAccess(['series-documentos:ver'],['series-documentos:gestionar']));
router.use((req,res,next)=>{res.set('Cache-Control','no-store');next();});
const campos=`id_serie id,tipo,prefijo,resolucion,DATE_FORMAT(desde,'%Y-%m-%d') desde,DATE_FORMAT(hasta,'%Y-%m-%d') hasta,
 CAST(inicial AS CHAR) inicial,CAST(final AS CHAR) final,digitos,CAST(siguiente AS CHAR) siguiente`;
const editables=['prefijo','resolucion','desde','hasta','inicial','final','digitos'];
const numerico=v=>typeof v==='string'&&/^[1-9]\d{0,11}$/.test(v);
const prefijosConfusos=(a,b)=>a!==b&&(a.startsWith(b)&&/^\d+$/.test(a.slice(b.length))||b.startsWith(a)&&/^\d+$/.test(b.slice(a.length)));
const selector=v=>typeof v==='string'&&/^[1-9]\d{0,9}$/.test(v)&&Number(v)<=4294967295;

function normalizar(data){
 const {tipo,desde,inicial,final,digitos}=data;
 const prefijo=typeof data.prefijo==='string'?data.prefijo.trim().toUpperCase():'';
 const resolucion=typeof data.resolucion==='string'?data.resolucion.trim():data.resolucion;
 const hasta=data.hasta==null||data.hasta===''?null:data.hasta;
 assert(tipoValido(tipo)&&/^[A-Z0-9][A-Z0-9/_-]{0,19}$/.test(prefijo),400,'Revisa el tipo y el prefijo.');
 assert(resolucion==null||typeof resolucion==='string'&&resolucion.length<=100,400,'Revisa el número de resolución.');
 assert(fecha(desde)&&(hasta===null||fecha(hasta)&&hasta>=desde),400,'La vigencia no puede terminar antes de su inicio.');
 assert(numerico(inicial)&&numerico(final)&&Number(inicial)<=Number(final)&&Number.isInteger(digitos)&&digitos>=1&&digitos<=12,
  400,'Revisa el rango de numeración y la cantidad de dígitos.');
 return {tipo,prefijo,resolucion:resolucion||null,desde,hasta,inicial,final,digitos};
}
async function validarDisponibilidad(c,s,base,id=0,{cambioInicio=true,cambioRango=true}={}){
 const {tipo,prefijo,desde,hasta,inicial,final}=s;
 if(cambioInicio)assert(desde>=hoy(),400,'El inicio no puede ser anterior a hoy.');
 const [[cruce]]=await c.execute(`SELECT id_serie FROM series_documento
  WHERE tipo=? AND id_serie<>? AND (? IS NULL OR desde<=?) AND (hasta IS NULL OR hasta>=?) LIMIT 1`,[tipo,id,hasta,hasta,desde]);
 assert(!cruce,409,'La vigencia se cruza con otro período del mismo tipo. Si no tiene vencimiento, ajusta primero su fecha de fin.');
 if(!cambioRango)return;
 const [[rango]]=await c.execute(`SELECT id_serie FROM series_documento
  WHERE tipo=? AND id_serie<>? AND prefijo=? AND inicial<=? AND final>=? LIMIT 1`,[tipo,id,prefijo,final,inicial]);
 assert(!rango,409,'Ese prefijo ya tiene números reservados dentro de este rango.');
 const [existentes]=await c.execute('SELECT DISTINCT prefijo FROM series_documento WHERE tipo=? AND id_serie<>?',[tipo,id]);
 assert(![base.prefijo,...existentes.map(r=>r.prefijo)].some(p=>prefijosConfusos(p,prefijo)),409,
  'El prefijo se confunde con otra serie. Usa un separador o termina el prefijo con una letra.');
 if(prefijo===base.prefijo)assert(BigInt(inicial)>BigInt(base.ultimo),409,'El rango incluye consecutivos internos que ya se utilizaron.');
 const [[usado]]=await c.execute(`SELECT id_documento FROM venta_documentos
  WHERE tipo=? AND NOT (id_serie <=> ?) AND LEFT(numero,?)=? AND CASE
   WHEN SUBSTRING(numero,?) REGEXP '^[0-9]{1,15}$'
   THEN CAST(SUBSTRING(numero,?) AS UNSIGNED) BETWEEN ? AND ?
   ELSE FALSE END LIMIT 1`,[tipo,id,prefijo.length,prefijo,prefijo.length+1,prefijo.length+1,inicial,final]);
 assert(!usado,409,'Ya existe al menos un documento con ese prefijo y número dentro del rango.');
}

router.get('/',async(req,res,next)=>{
 try{
  const [series]=await pool.execute('SELECT '+campos+' FROM series_documento ORDER BY desde DESC,id_serie DESC');
  const [base]=await pool.execute('SELECT tipo,prefijo_predeterminado prefijo,CAST(ultimo+1 AS CHAR) siguiente FROM consecutivos_venta ORDER BY tipo');
  res.json({series,base,hoy:hoy()});
 }catch(e){next(e);}
});
router.post('/',(req,res,next)=>trans(pool,res,next,async c=>{
 const s=normalizar(req.body||{});
 const base=await bloquearTipo(c,s.tipo);
 await validarDisponibilidad(c,s,base);
 const [row]=await c.execute(`INSERT INTO series_documento(tipo,prefijo,resolucion,desde,hasta,inicial,final,digitos,siguiente,creado_por)
  VALUES(?,?,?,?,?,?,?,?,?,?)`,[s.tipo,s.prefijo,s.resolucion,s.desde,s.hasta,s.inicial,s.final,s.digitos,s.inicial,req.usuario.sub]);
 return [201,{id:row.insertId}];
},{lecturaConfirmada:true}));

router.patch('/:serie',(req,res,next)=>{
 const id=req.params.serie, camposNuevos=Object.keys(req.body||{});
 if(!selector(id)||!camposNuevos.length||camposNuevos.some(k=>!editables.includes(k))){
  return res.status(400).json({error:'Selecciona un período y al menos un campo editable.'});
 }
 return trans(pool,res,next,async c=>{
  const [[ref]]=await c.execute('SELECT tipo FROM series_documento WHERE id_serie=?',[id]);
  assert(ref,404,'Período no encontrado.');
  const base=await bloquearTipo(c,ref.tipo);
  const [[anterior]]=await c.execute('SELECT '+campos+' FROM series_documento WHERE id_serie=?',[id]);
  const s=normalizar({...anterior,...req.body});
  const emitida=BigInt(anterior.siguiente)>BigInt(anterior.inicial);
  if(emitida){
   assert(['prefijo','desde','inicial','digitos'].every(k=>s[k]===anterior[k]),409,
    'La serie ya tiene documentos. No se pueden cambiar el prefijo, la fecha de inicio, el número inicial ni los dígitos.');
   assert(BigInt(s.final)>=BigInt(anterior.siguiente)-1n,409,'El número final no puede quedar por debajo del último consecutivo emitido.');
   if(s.hasta!==null){
    const [[posterior]]=await c.execute('SELECT id_documento FROM venta_documentos WHERE id_serie=? AND fecha>? LIMIT 1',[id,s.hasta]);
    assert(!posterior,409,'Ya hay documentos registrados después de esa fecha.');
   }
  }
  await validarDisponibilidad(c,s,base,id,{
   cambioInicio:s.desde!==anterior.desde,
   cambioRango:['prefijo','inicial','final','digitos'].some(k=>s[k]!==anterior[k])
  });
  await c.execute(`UPDATE series_documento
   SET prefijo=?,resolucion=?,desde=?,hasta=?,inicial=?,final=?,digitos=?,siguiente=? WHERE id_serie=?`,
   [s.prefijo,s.resolucion,s.desde,s.hasta,s.inicial,s.final,s.digitos,emitida?anterior.siguiente:s.inicial,id]);
  return [200,{id:Number(id)}];
 },{lecturaConfirmada:true});
});
module.exports=router;
