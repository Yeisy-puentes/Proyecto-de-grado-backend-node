const {estadoPedidoSQL}=require('../utils/estado-pedido');
const {Router}=require('express');
const pool=require('../config/db');
const router=Router();
const day=v=>{
 if(typeof v!=='string'||!(/^[1-9]\d{3}-\d{2}-\d{2}$/).test(v))return false;
 const d=new Date(v+'T00:00:00Z');
 return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v;
};
const text=v=>typeof v==='string'&&v.trim()?v.trim():null;
const hour=v=>typeof v==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(v)?v.slice(0,5):null;
router.get('/',async(req,res,next)=>{
 try{
  res.set('Cache-Control','no-store');
  const {desde,hasta}=req.query;
  if(!day(desde)||!day(hasta)||hasta<desde||Date.parse(hasta)-Date.parse(desde)>41*86400000)return res.status(400).json({error:'Selecciona hasta 42 días válidos'});
  const [arreglos]=await pool.execute(`SELECT a.id_arreglo,CAST(COALESCE(a.numero_operativo,a.referencia_anterior,a.id_arreglo) AS CHAR) numero_visible,a.id_cliente,c.nombre_completo,
   DATE_FORMAT(a.fecha_ingreso,'%Y-%m-%d') fecha_ingreso,a.hora_ingreso,
   DATE_FORMAT(a.fecha_entrega,'%Y-%m-%d') fecha_entrega,a.hora_entrega,
   a.descripcion,a.id_estado,e.nombre_estado,a.valor,a.referido_por,
   IF(LOWER(a.estado_anterior)='archivado' AND e.nombre_estado='Entregado','Archivado',NULL) estado_visible,
   COALESCE(SUM(pg.monto),0) pagado,
   IF(a.saldo_verificable AND a.valor>=COALESCE(SUM(pg.monto),0),a.valor-COALESCE(SUM(pg.monto),0),NULL) saldo_pendiente
   FROM arreglos a JOIN clientes c ON c.id_cliente=a.id_cliente JOIN estados e ON e.id_estado=a.id_estado
   LEFT JOIN pagos pg ON pg.id_arreglo=a.id_arreglo
   WHERE a.fecha_entrega BETWEEN ? AND ? AND e.nombre_estado<>'Dado de baja'
   GROUP BY a.id_arreglo ORDER BY a.fecha_entrega,a.hora_entrega,a.id_arreglo LIMIT 5001`,[desde,hasta]);
  const eventos=[];
  const [pedidos]=await pool.execute(`SELECT CAST(p.id_pedido AS CHAR) pedidoId, CAST(COALESCE(p.numero_operativo,p.origen_id,p.id_pedido) AS CHAR) id,
   p.id_cliente,c.nombre_completo,DATE_FORMAT(p.fecha_prevista,'%Y-%m-%d') fecha,
   TIME_FORMAT(p.hora_prevista,'%H:%i:%s') hora,p.modalidad,p.talla,${estadoPedidoSQL} estado,
   p.producto_original detalle,p.referido_por referidoPor,d.tipo documentoTipo,d.numero documentoNumero
   FROM pedidos_producto p JOIN clientes c ON c.id_cliente=p.id_cliente
   LEFT JOIN venta_documentos d ON d.id_documento=p.id_documento AND d.id_cliente=p.id_cliente
   WHERE p.fecha_prevista BETWEEN ? AND ? AND LOWER(TRIM(COALESCE(p.estado_original,'')))<>'dado de baja'
   LIMIT 5001`,[desde,hasta]);
  if(arreglos.length+pedidos.length>5000)return res.status(422).json({error:'Reduce el intervalo de fechas'});
  for(const p of pedidos){
   const cita=hour(p.hora);
   const sobreMedidas=p.modalidad==='a_medida'||!p.modalidad&&/^(?:sobre|a) +medidas?$/i.test(String(p.talla??'').trim());
   if(!day(p.fecha)||!sobreMedidas&&!cita)continue;
   eventos.push({tipo:sobreMedidas?'confeccion':'producto',id:p.id,pedidoId:p.pedidoId,clienteId:p.id_cliente,cliente:p.nombre_completo,fecha:p.fecha,hora:cita,
    estado:text(p.estado),detalle:text(p.detalle),referidoPor:text(p.referidoPor),documentoTipo:p.documentoTipo,documentoNumero:p.documentoNumero});
  }
  eventos.sort((a,b)=>a.fecha.localeCompare(b.fecha)||(a.hora||'99:00').localeCompare(b.hora||'99:00')||a.tipo.localeCompare(b.tipo)||Number(a.id)-Number(b.id));
  res.json({arreglos,eventos});
 }catch(e){next(e);}
});
module.exports=router;
