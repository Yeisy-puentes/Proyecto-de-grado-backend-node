const {Router}=require('express');
const pool=require('../config/db');
const router=Router();
const money=(value)=>{
 if(typeof value!=='string'||!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(value))return null;
 const [i,d='']=value.split('.');return BigInt(i)*100n+BigInt(d.padEnd(2,'0'));
};
const decimal=n=>n/100n+'.'+String(n%100n).padStart(2,'0');
const id=x=>typeof x==='string'&&/^[1-9]\d{0,14}$/.test(x);
const day=x=>typeof x==='string'&&/^[1-9]\d{3}-\d{2}-\d{2}$/.test(x)&&!isNaN(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const invalid=(res,error='Revisa los datos del pedido')=>res.status(400).json({error});
const key=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x);
const time=x=>typeof x==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x);
const text=(x,max)=>typeof x==='string'&&x.length<=max;
router.use((req,res,next)=>{res.set('Cache-Control','no-store');next();});
router.param('cliente',(req,res,next,x)=>id(x)&&Number(x)<=2147483647?next():invalid(res));
router.param('pedido',(req,res,next,x)=>id(x)?next():invalid(res));
router.get('/catalogo',async(req,res,next)=>{
 try{
  const [rows]=await pool.execute('SELECT CAST(id_producto AS CHAR) id,referencia,nombre,descripcion,precio FROM catalogo_productos ORDER BY nombre,id_producto LIMIT 500');
  const [tipos]=await pool.execute('SELECT CAST(id_tipo_pago AS CHAR) id,tipo_pago nombre FROM tipo_pago ORDER BY id_tipo_pago');
  res.json({productos:rows,tipos});
 }catch(e){next(e);}
});
const estadoSQL=`CASE LOWER(TRIM(p.estado_original))
 WHEN 'pedido' THEN 'Pedido' WHEN 'listo' THEN 'Listo' WHEN 'terminado' THEN 'Listo' WHEN 'termidado' THEN 'Listo'
 WHEN 'entregado' THEN 'Entregado' WHEN 'dado de baja' THEN 'Dado de baja' WHEN 'archivado' THEN 'Archivado'
 ELSE COALESCE(p.estado_original,'Sin estado') END`;
function saldoPedido(p,pagado){
 const valor=money(String(p.valor??'')),descuento=money(String(p.descuento??''));
 if(!p.saldo_verificable||valor===null||descuento===null||pagado===null)return null;
 const saldo=valor-descuento-pagado;
 return saldo<0n?null:saldo;
}
async function cargar(req,res,next){
 try{
  let cliente=null;
  if(req.params.cliente){
   const [[c]]=await pool.execute('SELECT nombre_completo nombre FROM clientes WHERE id_cliente=?',[req.params.cliente]);
   if(!c)return res.status(404).json({error:'Cliente no encontrado'});
   cliente=c.nombre;
  }
  const {desde,estado,buscar,pedido,fecha,pagina}=req.query;
  const paginado=pagina!==undefined;
  if(desde!==undefined&&!id(desde)||pedido!==undefined&&!id(pedido)||
    estado!==undefined&&!['Pedido','Listo','Entregado','Archivado','Dado de baja'].includes(estado)||
    buscar!==undefined&&!text(buscar,100)||fecha!==undefined&&!day(fecha)||
    paginado&&(!id(pagina)||Number(pagina)>100000||!!desde))return invalid(res);
  const condiciones=[], params=[];
  if(req.params.cliente){condiciones.push('p.id_cliente=?');params.push(req.params.cliente);}
  if(desde){condiciones.push('p.id_pedido < ?');params.push(desde);}
  if(pedido){condiciones.push('p.id_pedido=?');params.push(pedido);}
  if(fecha){condiciones.push('p.fecha_prevista=?');params.push(fecha);}
  if(buscar?.trim()){
   const q=buscar.trim().replace(/^#(?=[0-9]+$)/,'');
   const term='%'+q.replace(/[=%_]/g,'=$&')+'%';
   condiciones.push(`(c.nombre_completo LIKE ? ESCAPE '=' OR p.producto_original LIKE ? ESCAPE '=' OR p.referencia_original LIKE ? ESCAPE '=' OR c.cedula=? OR CAST(p.id_pedido AS CHAR)=? OR CAST(COALESCE(p.numero_operativo,p.origen_id,p.id_pedido) AS CHAR)=? OR EXISTS (SELECT 1 FROM venta_documentos v WHERE v.id_documento=p.id_documento AND v.id_cliente=p.id_cliente AND v.numero LIKE ? ESCAPE '='))`);
   params.push(term,term,term,q,q,q,term);
  }
  const where=sentencias=>sentencias.length?'WHERE '+sentencias.join(' AND '):'';
  const conteos=paginado?(await pool.execute(`SELECT ${estadoSQL} estado,COUNT(*) cantidad
    FROM pedidos_producto p JOIN clientes c USING(id_cliente) ${where(condiciones)} GROUP BY estado`,params))[0]:[];
  const total=paginado?conteos.filter(f=>!estado||f.estado===estado).reduce((n,f)=>n+Number(f.cantidad),0):null;
  const pageSize=20;
  const page=paginado?Math.min(Number(pagina),Math.max(1,Math.ceil(total/pageSize))):1;
  if(estado){condiciones.push(estadoSQL+'=?');params.push(estado);}
  const detalle=!!(req.params.cliente&&pedido);
  const [rows]=await pool.execute(`SELECT CAST(p.id_pedido AS CHAR) id,CAST(COALESCE(p.numero_operativo,p.origen_id,p.id_pedido) AS CHAR) numero,p.id_cliente cliente_id,c.nombre_completo cliente,
   p.producto_original producto,p.referencia_original referencia,p.talla,p.cantidad,p.valor,p.descuento,p.bono,p.observaciones,p.referido_por,${estadoSQL} estado,
   DATE_FORMAT(p.fecha_prevista,'%Y-%m-%d') prevista,TIME_FORMAT(p.hora_prevista,'%H:%i') hora,DATE_FORMAT(p.fecha_entrega,'%Y-%m-%d') entrega,
   p.modalidad,CAST(p.id_medida AS CHAR) medida, DATE_FORMAT(m.fecha,'%Y-%m-%d') fecha_medida,p.saldo_verificable
   ${detalle?`, DATE_FORMAT(p.fecha_ingreso,'%Y-%m-%d') ingreso, TIME_FORMAT(p.hora_entrega,'%H:%i') hora_entrega, p.precio_unitario,
   d.numero documento_numero,d.tipo documento_tipo, m.dimensiones dimensiones_medida, m.observaciones observaciones_medida`:''}
   FROM pedidos_producto p JOIN clientes c USING(id_cliente) LEFT JOIN medidas_cliente m ON m.id_medida=p.id_medida AND m.id_cliente=p.id_cliente
   ${detalle?'LEFT JOIN venta_documentos d ON d.id_documento=p.id_documento AND d.id_cliente=p.id_cliente':''}
   ${where(condiciones)} ORDER BY p.id_pedido DESC ${paginado?`LIMIT ${pageSize} OFFSET ${(page-1)*pageSize}`:'LIMIT 31'}`,params);
  const pedidos=rows.slice(0,30);
  const [nuevos]=pedidos.length?await pool.query(`SELECT CAST(p.id_pedido AS CHAR) pedido,CAST(p.id_pago AS CHAR) id,p.clase,p.monto,DATE_FORMAT(p.fecha_pago,'%Y-%m-%d') fecha,t.tipo_pago metodo FROM pagos_pedido_producto p LEFT JOIN tipo_pago t USING(id_tipo_pago) WHERE p.id_pedido IN (?) ORDER BY p.id_pago`,[pedidos.map(r=>r.id)]):[[]];
  const porPedido=new Map(),local=new Map();
  for(const pago of nuevos){local.set(pago.pedido,(local.get(pago.pedido)||0n)+(money(String(pago.monto))??0n));}
  for(const pago of nuevos){const a=porPedido.get(pago.pedido)||[];a.push(pago);porPedido.set(pago.pedido,a);}
  const dto=pedidos.map(p=>{
   const pagado=local.get(p.id)||0n;
   const saldo=saldoPedido(p,pagado);
   const {saldo_verificable,dimensiones_medida,observaciones_medida,...visible}=p;
   const toma=detalle&&dimensiones_medida!=null?{
    dimensiones:typeof dimensiones_medida==='string'?JSON.parse(dimensiones_medida):dimensiones_medida,
    observaciones:observaciones_medida
   }:null;
   return {...visible,pagado:decimal(pagado),...(detalle?{toma}:{}),saldo:saldo===null?null:decimal(saldo),pagos:porPedido.get(p.id)||[]};
  });
  res.json({cliente,pedidos:dto,siguiente:!paginado&&rows.length>30?pedidos.at(-1).id:null,...(paginado?{total,pagina:page,conteos}:{})});
 }catch(e){next(e);}
}
router.get('/',cargar);
router.get('/clientes/:cliente',cargar);
async function transaction(res,next,work){
 let c;try{c=await pool.getConnection();await c.beginTransaction();const result=await work(c);if(result.status>=400)await c.rollback();else await c.commit();return res.status(result.status).json(result.data);}
 catch(e){if(c)await c.rollback();next(e);}finally{if(c)c.release();}
}
const result=(status,data)=>({status,data});
const error=(status,msg)=>result(status,{error:msg});
async function tipoExiste(c,t){const [[r]]=await c.execute('SELECT id_tipo_pago FROM tipo_pago WHERE id_tipo_pago=?',[t]);return !!r;}
// Las ventas nuevas se registran en un documento, con control de stock.
router.post('/clientes/:cliente',(_req,res)=>res.status(410).json({error:'Registra la venta en Compras con su factura o remisión'}));
router.post('/clientes/:cliente/:pedido/movimientos',async(req,res,next)=>{
 const {accion,monto='0',metodo,operacion}=req.body||{};const amount=money(monto);
 if(!['abono','listo','entrega'].includes(accion)||amount===null||!key(operacion)||(amount>0n&&!id(metodo))||(accion==='abono'&&amount===0n)||(accion==='listo'&&amount!==0n))return invalid(res);
 return transaction(res,next,async c=>{
  const [[p]]=await c.execute(`SELECT ${estadoSQL} estado_original,p.valor,p.descuento,p.saldo_verificable FROM pedidos_producto p WHERE p.id_cliente=? AND p.id_pedido=? FOR UPDATE`,[req.params.cliente,req.params.pedido]);
  if(!p)return error(404,'Pedido no encontrado');
  const [[anterior]]=await c.execute('SELECT id_pedido FROM pedidos_producto_movimientos WHERE id_pedido=? AND operacion=?',[req.params.pedido,operacion]);
  if(anterior)return result(200,{ok:true});
  if(!['Pedido','Listo','Entregado'].includes(p.estado_original)||p.estado_original==='Entregado'&&accion!=='abono'||accion==='listo'&&p.estado_original!=='Pedido')return error(409,'El estado del pedido ya cambió');
  const [[paid]]=await c.execute('SELECT CAST(COALESCE(SUM(monto),0) AS CHAR) pagado FROM pagos_pedido_producto WHERE id_pedido=?',[req.params.pedido]);
  const saldo=saldoPedido(p,money(paid.pagado));
  if(accion!=='listo'&&saldo===null)return error(409,'Confirma el saldo antes de registrar un pago o una entrega');
  if(saldo!==null&&amount>saldo)return error(400,'El pago supera el saldo pendiente');
  if(amount>0n){
   if(!await tipoExiste(c,metodo))return error(400,'Selecciona un método de pago válido');
   await c.execute(`INSERT INTO pagos_pedido_producto(id_pedido,fecha_pago,monto,id_tipo_pago,clase) VALUES(?,DATE(CONVERT_TZ(UTC_TIMESTAMP(),'+00:00','-05:00')),?,?,?)`,[req.params.pedido,decimal(amount),metodo,accion==='entrega'?'entrega':'abono']);
  }
  if(accion==='listo')await c.execute("UPDATE pedidos_producto SET estado_original='Listo' WHERE id_pedido=?",[req.params.pedido]);
  if(accion==='entrega')await c.execute("UPDATE pedidos_producto SET estado_original='Entregado',fecha_entrega=DATE(CONVERT_TZ(UTC_TIMESTAMP(),'+00:00','-05:00')),hora_entrega=TIME(CONVERT_TZ(UTC_TIMESTAMP(),'+00:00','-05:00')) WHERE id_pedido=?",[req.params.pedido]);
  await c.execute('INSERT INTO pedidos_producto_movimientos(id_pedido,operacion) VALUES(?,?)',[req.params.pedido,operacion]);
  return result(201,{ok:true});
 });
});
module.exports=router;
