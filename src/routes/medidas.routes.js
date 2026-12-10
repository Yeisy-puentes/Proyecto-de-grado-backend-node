const {Router}=require('express');
const pool=require('../config/db');
const {assert,trans}=require('../utils/ventas');
const {operarUnaVez,clienteDeOperacion}=require('../utils/operaciones-offline');
const router=Router();
const names=['contornobajobusto','cintura','cadera','altopierna','contornopiernabajo','largopierna','talle','espalda','pecho','largobusto','axila','largomanga','altomanga','bajomanga','largocostado','largofrente','escote','contornoaxilar','estaura','talla'];
const idOk=s=>/^[1-9][0-9]{0,9}$/.test(s)&&Number(s)<=2147483647;
router.param('cliente',(req,res,next,id)=>(idOk(id)||req.method==='POST'&&/^local-[0-9a-f]{32}$/.test(id))?next():res.status(400).json({error:'Cliente inválido'}));
router.get('/:cliente',async(req,res,next)=>{
 try {
  res.set('Cache-Control','no-store');
  const [owner]=await pool.execute('SELECT nombre_completo FROM clientes WHERE id_cliente=?',[req.params.cliente]);
  if(!owner.length)return res.status(404).json({error:'Cliente no encontrado'});
  const [rows]=await pool.execute("SELECT CAST(id_medida AS CHAR) id, DATE_FORMAT(fecha,'%Y-%m-%d') fecha, dimensiones, observaciones FROM medidas_cliente WHERE id_cliente=? ORDER BY fecha DESC,id_medida DESC",[req.params.cliente]);
  res.json({cliente:owner[0].nombre_completo,medidas:rows.map(r=>({...r,dimensiones:typeof r.dimensiones==='string'?JSON.parse(r.dimensiones):r.dimensiones}))});
 }catch(e){next(e);}
});
router.post('/:cliente',async(req,res,next)=>{
 const {fecha,dimensiones,observaciones,operacion}=req.body||{};
 const validDate=typeof fecha==='string'&&/^[1-9]\d{3}-\d{2}-\d{2}$/.test(fecha)&&!Number.isNaN(Date.parse(fecha))&&new Date(fecha).toISOString().slice(0,10)===fecha;
 if(!validDate||!dimensiones||typeof dimensiones!=='object'||Array.isArray(dimensiones)||!Object.keys(dimensiones).length||
   Object.entries(dimensiones).some(([k,v])=>!names.includes(k)||typeof v!=='string'||v.length>32||!v.trim()||(k!=='talla'&&!/^\d{1,3}(?:\.\d{1,2})?$/.test(v)))||
   (observaciones!==undefined&&(typeof observaciones!=='string'||observaciones.length>1000)))return res.status(400).json({error:'Revisa la fecha, las medidas y las observaciones'});
 const datos=Object.fromEntries(Object.entries(dimensiones).sort(([a],[b])=>a.localeCompare(b)));
 const nota=observaciones?.trim()||null;
 return trans(pool,res,next,async c=>{
  const cliente=idOk(req.params.cliente)?req.params.cliente:await clienteDeOperacion(c,req.usuario.sub,req.params.cliente);
  const resultado=await operarUnaVez(c,req.usuario.sub,operacion,'medida:alta',[cliente,fecha,datos,nota],async()=>{
    const [r]=await c.execute('INSERT INTO medidas_cliente(id_cliente,fecha,dimensiones,observaciones) SELECT id_cliente,?,?,? FROM clientes WHERE id_cliente=?',[fecha,JSON.stringify(datos),nota,cliente]);
    assert(r.affectedRows,404,'Cliente no encontrado');
    return {id:String(r.insertId),cliente,tipo:'medida'};
  });
  return [201,{id:resultado.id}];
 });
});
module.exports=router;
