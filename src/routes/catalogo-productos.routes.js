const {Router}=require('express');
const pool=require('../config/db');
const {moduleAccess}=require('../middlewares/auth.middleware');
const {id,texto,talla,money,assert,trans}=require('../utils/ventas');
const {paginado,leerPagina,metadatos,desplazamiento,buscar,comoLike}=require('../utils/paginacion');
const router=Router();
router.use(moduleAccess(['productos:ver'],['productos:gestionar']));
router.param('id',(req,res,next,n)=>id(n)?next():res.status(400).json({error:'Producto inválido'}));
router.get('/',async(req,res,next)=>{
 try{
  const solicitud=paginado(req.query)?leerPagina(req.query):null;
  const condiciones=[], params=[];
  if(solicitud){
   const q=buscar(req.query.buscar);
   if(req.query.incluirRetirados!==undefined&&!['0','1'].includes(req.query.incluirRetirados))
    return res.status(400).json({error:'Filtro de productos inválido'});
   if(req.query.incluirRetirados!=='1')condiciones.push('activo=1');
   if(q){condiciones.push("CONCAT_WS(' ',nombre,referencia) LIKE ? ESCAPE '='");params.push(comoLike(q));}
  }
  const where=condiciones.length?' WHERE '+condiciones.join(' AND '):'';
  const [[r]]=solicitud?await pool.query('SELECT COUNT(*) total FROM catalogo_productos'+where,params):[[{total:0}]];
  const total=Number(r.total);
  const [productos]=await pool.query('SELECT CAST(id_producto AS CHAR) id,referencia,nombre,descripcion,precio,activo FROM catalogo_productos'+where+' ORDER BY nombre,id_producto'+(solicitud?' LIMIT ? OFFSET ?':''),
   solicitud?[...params,solicitud.porPagina,desplazamiento(total,solicitud)]:params);
  const [stock]=productos.length?await pool.query('SELECT CAST(id_producto AS CHAR) id,talla,cantidad FROM inventario_productos WHERE id_producto IN (?) ORDER BY talla',[productos.map(p=>p.id)]):[[]];
  const porProducto=new Map();
  for(const {id,...fila} of stock){const p=porProducto.get(id)||[];p.push(fila);porProducto.set(id,p);}
  const items=productos.map(p=>({...p,stock:porProducto.get(p.id)||[]}));
  res.set('Cache-Control','no-store').json(solicitud?{items,paginacion:metadatos(total,solicitud,items.length)}:items);
 }catch(e){next(e);}
});
const datos=v=>[v.referencia.trim(),v.nombre.trim(),v.descripcion.trim()||null,v.precio];
function guardar(req,res,next){
 const v=req.body||{};
 if(!texto(v.referencia,128)||!texto(v.nombre,255)||typeof v.descripcion!=='string'||v.descripcion.length>1500||money(v.precio)===null)
  return res.status(400).json({error:'Revisa la referencia, nombre, descripción y precio'});
 return trans(pool,res,next,async c=>{
  const editar=req.params.id;
  const [[existe]]=await c.execute('SELECT id_producto FROM catalogo_productos WHERE UPPER(TRIM(referencia))=UPPER(TRIM(?)) AND (? IS NULL OR id_producto<>?) LIMIT 1 FOR UPDATE',[v.referencia,editar||null,editar||null]);
  assert(!existe,409,'Ya existe un producto con esa referencia');
  if(editar){
   const [r]=await c.execute('UPDATE catalogo_productos SET referencia=?,nombre=?,descripcion=?,precio=? WHERE id_producto=?',[...datos(v),editar]);
   assert(r.affectedRows,404,'Producto no encontrado');return [200,{id:editar}];
  }
  const [r]=await c.execute('INSERT INTO catalogo_productos(referencia,nombre,descripcion,precio) VALUES(?,?,?,?)',datos(v));return [201,{id:String(r.insertId)}];
 });
}
router.post('/',guardar);router.put('/:id',guardar);
function activo(activo){return (req,res,next)=>trans(pool,res,next,async c=>{
 const [r]=await c.execute('UPDATE catalogo_productos SET activo=? WHERE id_producto=?',[activo,req.params.id]);
 assert(r.affectedRows,404,'Producto no encontrado');return [200,{activo}];
});}
router.delete('/:id',activo(false));router.post('/:id/reactivar',activo(true));
router.get('/:id/inventario',async(req,res,next)=>{
 try{const [r]=await pool.execute("SELECT talla,delta,motivo,DATE_FORMAT(fecha,'%Y-%m-%d %H:%i') fecha FROM inventario_movimientos WHERE id_producto=? ORDER BY id DESC LIMIT 30",[req.params.id]);res.set('Cache-Control','no-store').json(r);}
 catch(e){next(e);}
});
router.post('/:id/inventario',(req,res,next)=>{
 const {cantidad,motivo}=req.body||{}, presentacion=talla(req.body?.talla);
 if(!presentacion||!Number.isInteger(cantidad)||cantidad<0||cantidad>999999||!texto(motivo,180))return res.status(400).json({error:'Indica talla o presentación, existencias y motivo'});
 return trans(pool,res,next,async c=>{
  const [[p]]=await c.execute('SELECT activo FROM catalogo_productos WHERE id_producto=? FOR UPDATE',[req.params.id]);assert(p?.activo,404,'Producto activo no encontrado');
  const [[r]]=await c.execute('SELECT cantidad FROM inventario_productos WHERE id_producto=? AND talla=? FOR UPDATE',[req.params.id,presentacion]);
  await c.execute('INSERT INTO inventario_productos(id_producto,talla,cantidad) VALUES(?,?,?) ON DUPLICATE KEY UPDATE cantidad=VALUES(cantidad)',[req.params.id,presentacion,cantidad]);
  const delta=cantidad-(r?.cantidad??0);
  if(delta)await c.execute('INSERT INTO inventario_movimientos(id_producto,talla,delta,motivo) VALUES(?,?,?,?)',[req.params.id,presentacion,delta,motivo.trim()]);
  return [200,{cantidad}];
 });
});
module.exports=router;
