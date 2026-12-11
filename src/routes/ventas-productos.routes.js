const {clienteDeOperacion,medidaDeOperacion}=require('../utils/operaciones-offline');
const {estadoPedidoSQL}=require('../utils/estado-pedido');
const {Router}=require('express');
const {createHash}=require('node:crypto');
const pool=require('../config/db');
const {id,texto,talla,money,decimal,fecha,hoy,assert,trans}=require('../utils/ventas');
const router=Router();
const {leerPagina,desplazamiento,metadatos}=require('../utils/paginacion');
const {SALDO_VENTAS_CLIENTE,RESUMEN_SALDO_VENTAS_CLIENTE,resumirSaldoVentas}=require('../utils/saldo-ventas-cliente');
const {numeroDeTrabajo,esReserva}=require('../utils/reservas-numeros-trabajo');
const {tipoValido:tipo,bloquearTipo,asignarNumero}=require('../utils/series-documentos');
const numero=x=>texto(x,64)?x.trim().toUpperCase():null;
const importeMaximo=99999999999999n;
const clavePrecio=x=>x==null?null:money(x);
const key=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x);
const refLocal=x=>typeof x==='string'&&/^local-[0-9a-f]{32}$/.test(x);
router.param('cliente',(req,res,next,n)=>id(n)&&Number(n)<=2147483647||req.method==='POST'&&/^\/clientes\/local-[0-9a-f]{32}$/.test(req.path)&&refLocal(n)?next():res.status(400).json({error:'Cliente inválido'}));
router.use((req,res,next)=>{res.set('Cache-Control','no-store');next();});
router.get('/catalogo',async(req,res,next)=>{
 try{
  const [p]=await pool.execute('SELECT CAST(id_producto AS CHAR) id,nombre,referencia,precio FROM catalogo_productos WHERE activo=1 AND precio IS NOT NULL ORDER BY nombre');
  const [s]=await pool.execute('SELECT CAST(id_producto AS CHAR) producto,talla,cantidad FROM inventario_productos WHERE cantidad>0 ORDER BY talla');
  res.json(p.map(x=>({...x,stock:s.filter(y=>y.producto===x.id)})));
 }catch(e){next(e);}
});
router.get('/clientes/:cliente',async(req,res,next)=>{
 try{
  const {desde,anteriores,soloResumen,porPagina}=req.query,c=req.params.cliente;
  if(soloResumen!==undefined&&soloResumen!=='1')return res.status(400).json({error:'Modo de consulta inválido'});
  if(soloResumen==='1'){
   const [[r]]=await pool.execute(RESUMEN_SALDO_VENTAS_CLIENTE,[c,c]);
   return res.json({saldoVentas:{pendiente:r.pendiente,cantidad:Number(r.cantidad),porConciliar:Number(r.porConciliar)}});
  }
  const tamano=leerPagina({porPagina}).porPagina;
  const pagina=v=>v===undefined?1:typeof v==='string'&&/^[1-9]\d{0,5}$/.test(v)?Number(v):null;
  const pd=pagina(req.query.paginaDocumentos),pa=pagina(req.query.paginaAnteriores);
  const pc=pagina(req.query.paginaConfecciones);
  if(!pd||!pa||!pc||desde!==undefined&&!id(desde)||anteriores!==undefined&&!id(anteriores))return res.status(400).json({error:'Página inválida'});
  const enConfeccion=`((p.modalidad <=> 'a_medida') OR (p.modalidad IS NULL AND LOWER(TRIM(COALESCE(p.talla,''))) REGEXP '^(sobre|a) +medidas?$'))
   AND (${estadoPedidoSQL}) IN ('Pendiente','En confección','Listo')`;
  const [[totales]]=await pool.execute(`SELECT
   (SELECT COUNT(*) FROM venta_documentos WHERE id_cliente=?) totalDocumentos,
   (SELECT COUNT(*) FROM pedidos_producto p WHERE p.id_cliente=? AND p.id_documento IS NULL AND NOT (${enConfeccion})) totalAnteriores,
   (SELECT COUNT(*) FROM pedidos_producto p WHERE p.id_cliente=? AND (${enConfeccion})) totalConfecciones`,[c,c,c]);
  const totalDocs=Number(totales.totalDocumentos), totalAnt=Number(totales.totalAnteriores), totalConf=Number(totales.totalConfecciones);
  const docPag={pagina:pd,porPagina:tamano}, antPag={pagina:pa,porPagina:tamano}, confPag={pagina:pc,porPagina:tamano};
  const [d]=await pool.execute("SELECT CAST(id_documento AS CHAR) id,tipo,numero,observaciones,resolucion,DATE_FORMAT(fecha,'%Y-%m-%d') fecha FROM venta_documentos WHERE id_cliente=?"+(desde?' AND id_documento<?':'')+" ORDER BY id_documento DESC LIMIT ? OFFSET ?",desde?[c,desde,tamano+1,0]:[c,tamano+1,desplazamiento(totalDocs,docPag)]);
  const documentos=d.slice(0,tamano), ids=documentos.map(x=>x.id);
  const campos=`CAST(p.id_pedido AS CHAR) id,CAST(p.id_documento AS CHAR) documento,CAST(COALESCE(p.numero_operativo,p.origen_id,p.id_pedido) AS CHAR) numero,
   p.producto_original producto,p.cantidad,p.talla,p.modalidad,${estadoPedidoSQL} estado,p.valor,p.precio_unitario,p.descuento,
   DATE_FORMAT(p.fecha_ingreso,'%Y-%m-%d') fecha, DATE_FORMAT(p.fecha_prevista,'%Y-%m-%d') prevista,
   TIME_FORMAT(p.hora_prevista,'%H:%i') hora,p.observaciones, CAST(p.id_medida AS CHAR) medida`;
  const resumenPago=`p.saldo_verificable,
  CAST(COALESCE((SELECT SUM(ab.monto) FROM pagos_pedido_producto ab WHERE ab.id_pedido=p.id_pedido),0) AS CHAR) pagado`;
 const [lineas]=ids.length?await pool.query('SELECT '+campos+', '+resumenPago+' FROM pedidos_producto p WHERE p.id_cliente=? AND p.id_documento IN (?) ORDER BY p.id_pedido',[c,ids]):[[]];
  const [confecciones]=await pool.execute('SELECT '+campos+', d.tipo documentoTipo,d.numero documentoNumero FROM pedidos_producto p LEFT JOIN venta_documentos d ON d.id_documento=p.id_documento AND d.id_cliente=p.id_cliente WHERE p.id_cliente=? AND ('+enConfeccion+') ORDER BY p.fecha_prevista IS NULL,p.fecha_prevista,p.hora_prevista,p.id_pedido LIMIT ? OFFSET ?',[c,tamano,desplazamiento(totalConf,confPag)]);
  const [prev]=await pool.execute('SELECT '+campos+' FROM pedidos_producto p WHERE p.id_cliente=? AND p.id_documento IS NULL AND NOT ('+enConfeccion+')'+(anteriores?' AND p.id_pedido<?':'')+' ORDER BY p.id_pedido DESC LIMIT ? OFFSET ?',anteriores?[c,anteriores,tamano+1,0]:[c,tamano+1,desplazamiento(totalAnt,antPag)]);
  const [saldosPedidos]=await pool.execute(SALDO_VENTAS_CLIENTE,[c,c]);
  const saldoVentas=resumirSaldoVentas(saldosPedidos);
  res.json({saldoVentas,confecciones,totalConfecciones:Number(totales.totalConfecciones),totalDocumentos:Number(totales.totalDocumentos),totalAnteriores:Number(totales.totalAnteriores),documentos:documentos.map(x=>({...x,lineas:lineas.filter(l=>l.documento===x.id)})),siguiente:d.length>tamano?documentos.at(-1).id:null,
   anteriores:prev.slice(0,tamano),siguienteAnterior:prev.length>tamano?prev[tamano-1].id:null,
   paginacion:{documentos:metadatos(totalDocs,docPag,documentos.length),anteriores:metadatos(totalAnt,antPag,Math.min(tamano,prev.length)),confecciones:metadatos(totalConf,confPag,confecciones.length)}});
 }catch(e){next(e);}
});
function prepararVenta(req){
 const {tipo:doc,fecha:dia,operacion,lineas,observaciones,abono}=req.body||{};
 const cobrado=abono==null?0n:money(abono.monto);
 if(cobrado===null||abono!=null&&(cobrado<=0n||!id(abono.metodo)))
  assert(false,400,'Ingresa un abono válido y selecciona el método de pago.');
 if(!tipo(doc)|| (observaciones!=null && (typeof observaciones!=='string'||observaciones.length>1000)) ||!fecha(dia)||dia>hoy()||!key(operacion)||!Array.isArray(lineas)||lineas.length<1||lineas.length>30||
  lineas.some(l=>!l||!id(l.producto)||!Number.isInteger(l.cantidad)||l.cantidad<1||l.cantidad>999||!['talla','a_medida'].includes(l.modalidad)||
   (l.modalidad==='talla'?!talla(l.talla):(!id(l.medida)&&!refLocal(l.medida))||!fecha(l.prevista)||l.prevista<dia||typeof l.hora!=='string'||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(l.hora))))
  assert(false,400,'Revisa el documento, cantidades, tallas y medidas del pedido');
 if(lineas.some(l=>l.observaciones!=null &&
   (typeof l.observaciones!=='string'||l.observaciones.length>1000||l.modalidad!=='a_medida'&&l.observaciones.trim())))
  assert(false,400,'Las observaciones solo se admiten en productos por confeccionar y deben tener máximo 1.000 caracteres.');
 if(lineas.some(l=>money(l.descuento??'0')===null||l.precioEsperado!=null&&clavePrecio(l.precioEsperado)===null))
  assert(false,400,'Revisa el descuento y el precio unitario de cada producto.');
 const conReserva=lineas.some(l=>l.reserva_numero!==undefined);
 if(conReserva&&(!lineas.every(l=>esReserva(l.reserva_numero))||new Set(lineas.map(l=>l.reserva_numero.numero)).size!==lineas.length))
  assert(false,400,'Faltan números definitivos distintos para los pedidos.');
 const refCliente=req.params.cliente, notaAnterior=observaciones?.trim()||null;
 const notaProducto=l=>l.modalidad==='a_medida'?(l.observaciones?.trim()||null):null;
 const huella=createHash('sha256').update(JSON.stringify([refCliente,doc,dia,notaAnterior,lineas.map(l=>[
  l.producto,l.cantidad,l.modalidad,
  ...(l.modalidad==='talla'?[talla(l.talla)]:[l.medida,l.prevista,l.hora]),
  ...(notaProducto(l)?[notaProducto(l)]:[]),
  ...(conReserva?[l.reserva_numero]:[]),
  ...((money(l.descuento??'0')>0n||l.precioEsperado!=null)?
    [{descuento:decimal(money(l.descuento??'0')),precio:clavePrecio(l.precioEsperado)?.toString()??null}]:[])
 ]),...(cobrado>0n?[{abono:decimal(cobrado),metodo:abono.metodo}]:[])])).digest('hex');
 return async c=>{
  const cId=refLocal(refCliente)?await clienteDeOperacion(c,req.usuario.sub,refCliente):refCliente;
  const [[cliente]]=await c.execute('SELECT id_cliente FROM clientes WHERE id_cliente=? FOR UPDATE',[cId]);assert(cliente,404,'Cliente no encontrado');
  const [[reintento]]=await c.execute('SELECT CAST(id_documento AS CHAR) id,id_cliente,tipo,numero,huella_operacion FROM venta_documentos WHERE operacion=?',[operacion]);
  if(reintento){assert(String(reintento.id_cliente)===cId&&reintento.tipo===doc&&reintento.huella_operacion===huella,409,'La operación ya se usó con otros datos');return [200,{id:reintento.id,numero:reintento.numero}];}
  assert(!notaAnterior,400,'Registra las observaciones dentro de cada producto por confeccionar, no en la venta.');
  const {numero:n,serie,resolucion}=await asignarNumero(c,doc,dia);
  const productos=[...new Set(lineas.map(l=>l.producto))].sort((a,b)=>Number(a)-Number(b));
  const mapa=new Map();
  for(const producto of productos){
   const [[p]]=await c.execute('SELECT referencia,nombre,precio,activo FROM catalogo_productos WHERE id_producto=? FOR UPDATE',[producto]);
   assert(p?.activo&&money(p.precio)!==null,400,'Un producto no está disponible para venta');mapa.set(producto,p);
  }
  let bruto=0n, descuentoTotal=0n;
  const partidas=lineas.map(l=>{
   const p=mapa.get(l.producto), unitario=money(p.precio), esperado=clavePrecio(l.precioEsperado);
   assert(esperado===null||esperado===unitario,409,'Cambió el precio de '+p.nombre+'. Vuelve a cargar el catálogo y verifica el total.');
   const total=unitario*BigInt(l.cantidad), descuento=money(l.descuento??'0');
   assert(total<=importeMaximo,400,'El total de una línea supera el límite.');
   assert(descuento<=total,400,'El descuento supera el subtotal de '+p.nombre+'.');
   bruto+=total;descuentoTotal+=descuento;
   return {l,p,total,descuento};
  });
  const neto=bruto-descuentoTotal;
  assert(cobrado<=neto,400,'El abono no puede superar el total de la venta con descuento.');
  if(cobrado>0n){
   const [[metodo]]=await c.execute('SELECT id_tipo_pago FROM tipo_pago WHERE id_tipo_pago=?',[abono.metodo]);
   assert(metodo,400,'Selecciona un método de pago válido.');
  }
  const [d]=await c.execute("INSERT INTO venta_documentos(id_cliente,tipo,numero,fecha,operacion,origen,huella_operacion,id_serie,resolucion) VALUES(?,?,?,?,?,'venta',?,?,?)",[cId,doc,n,dia,operacion,huella,serie,resolucion]);
  let porAplicar=cobrado;
  for(const {l,p,total,descuento} of partidas){
   const medida=l.modalidad==='a_medida', pres=medida?'Sobre medidas':talla(l.talla);
   const medidaId=medida?(refLocal(l.medida)?await medidaDeOperacion(c,req.usuario.sub,l.medida,cId):l.medida):null;
   if(medida){
    const [[r]]=await c.execute('SELECT id_medida FROM medidas_cliente WHERE id_medida=? AND id_cliente=?',[medidaId,cId]);
    assert(r,400,'Las medidas seleccionadas deben pertenecer a este cliente');
   } else {
    const [r]=await c.execute('UPDATE inventario_productos SET cantidad=cantidad-? WHERE id_producto=? AND talla=? AND cantidad>=?',[l.cantidad,l.producto,pres,l.cantidad]);
    assert(r.affectedRows,409,'No hay existencias suficientes para '+p.nombre+' · '+pres);
    await c.execute('INSERT INTO inventario_movimientos(id_producto,talla,delta,motivo) VALUES(?,?,?,?)',[l.producto,pres,-l.cantidad,(doc==='factura'?'Factura ':'Remisión ')+n]);
   }
   const numeroPedido=await numeroDeTrabajo(c,'pedido',req.usuario.sub,l.reserva_numero);
   const [pedido]=await c.execute(`INSERT INTO pedidos_producto
    (id_cliente,id_producto,id_documento,referencia_original,producto_original,talla,cantidad,precio_unitario,valor,descuento,fecha_ingreso,fecha_prevista,hora_prevista,estado_original,modalidad,id_medida,observaciones,numero_operativo)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,'Pendiente',?,?,?,?)`,
    [cId,l.producto,d.insertId,p.referencia,p.nombre,pres,l.cantidad,p.precio,decimal(total),decimal(descuento),dia,medida?l.prevista:dia,medida?l.hora:null,l.modalidad,medidaId,notaProducto(l),numeroPedido]);
   // Un abono de la venta se reparte por orden de los productos, sin superar el neto de cada uno.
   const disponible=total-descuento, asignado=porAplicar<disponible?porAplicar:disponible;
   if(asignado>0n){
    await c.execute(`INSERT INTO pagos_pedido_producto(id_pedido,fecha_pago,monto,id_tipo_pago,clase)
     VALUES(?,? ,?,?,'abono')`,[pedido.insertId,hoy(),decimal(asignado),abono.metodo]);
    porAplicar-=asignado;
   }
  }
  assert(porAplicar===0n,500,'No se pudo distribuir el abono.');
  return [201,{id:String(d.insertId),numero:n,total:decimal(neto),abono:decimal(cobrado),saldo:decimal(neto-cobrado)}];
 };
}
router.post('/clientes/:cliente',(req,res,next)=>{
 try{return trans(pool,res,next,prepararVenta(req),{lecturaConfirmada:true});}
 catch(e){return e.status?res.status(e.status).json({error:e.message}):next(e);}
});
router.post('/clientes/:cliente/vincular',(req,res,next)=>{
 const {pedido,tipo:doc,numero:folio,fecha:dia}=req.body||{}, n=numero(folio), cliente=req.params.cliente;
 if(!id(pedido)||!tipo(doc)||!n||!fecha(dia)||dia>hoy())return res.status(400).json({error:'Selecciona el pedido y un documento existente'});
 return trans(pool,res,next,async c=>{
  const [[owner]]=await c.execute('SELECT id_cliente FROM clientes WHERE id_cliente=? FOR UPDATE',[cliente]);assert(owner,404,'Cliente no encontrado');
  const [[p]]=await c.execute('SELECT id_documento FROM pedidos_producto WHERE id_pedido=? AND id_cliente=? FOR UPDATE',[pedido,cliente]);assert(p,404,'Pedido no encontrado');
  await bloquearTipo(c,doc);
  let [[d]]=await c.execute("SELECT id_documento,id_cliente,DATE_FORMAT(fecha,'%Y-%m-%d') fecha FROM venta_documentos WHERE tipo=? AND numero=? FOR UPDATE",[doc,n]);
  if(d){
   assert(String(d.id_cliente)===cliente&&d.fecha===dia,409,'Ese documento ya tiene otro cliente o fecha');
   if(String(p.id_documento)===String(d.id_documento))return [200,{id:String(d.id_documento)}];
  }
  assert(!p.id_documento,409,'El pedido ya pertenece a otro documento');
  if(!d){
   const [series]=await c.execute('SELECT prefijo,digitos,CAST(inicial AS CHAR) inicial,CAST(final AS CHAR) final FROM series_documento WHERE tipo=?',[doc]);
   const reservado=series.some(s=>{
    if(!n.startsWith(s.prefijo))return false;
    const parte=n.slice(s.prefijo.length);
    if(!/^[0-9]{1,15}$/.test(parte))return false;
    const valor=BigInt(parte);
    return valor>=BigInt(s.inicial)&&valor<=BigInt(s.final);
   });
   assert(!reservado,409,'El número pertenece a una serie automática y aún no se ha emitido.');
   const [r]=await c.execute("INSERT INTO venta_documentos(id_cliente,tipo,numero,fecha,origen) VALUES(?,?,?,?,'referencia')",[cliente,doc,n,dia]);d={id_documento:r.insertId};}
  await c.execute('UPDATE pedidos_producto SET id_documento=? WHERE id_pedido=? AND id_cliente=?',[d.id_documento,pedido,cliente]);
  return [200,{id:String(d.id_documento)}];
 },{lecturaConfirmada:true});
});
module.exports=router;
module.exports.prepararVenta=prepararVenta;
