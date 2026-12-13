const {createHash}=require('node:crypto');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,20);
function dependencies(a){
 const {contacts,repairs,orders,products,agenda,dashboard,reports}=a;
 const d={};
 if(contacts||repairs)d.clients=['clientes'];
 if(repairs||agenda||dashboard)d.repairs=['arreglos','clientes','estados',...(repairs||agenda?['pagos']:[])];
 if(repairs)d.payments=['pagos','tipo_pago','arreglos'];
 if(orders||agenda)d.orders=['pedidos_producto','clientes','venta_documentos',...(orders?['medidas_cliente']:[])];
 if(orders){d.documents=['venta_documentos'];d.orderPayments=['pagos_pedido_producto','tipo_pago'];}
 if(contacts||repairs||orders)d.measurements=['medidas_cliente'];
 if(products||orders){d.products=['catalogo_productos'];d.stock=['inventario_productos','catalogo_productos'];}
 if(products)d.inventory=['inventario_movimientos'];
 if(repairs||agenda||orders)d.paymentTypes=['tipo_pago'];
 if(repairs||agenda)d.states=['estados'];
 if(agenda)d.reminders=['recordatorios'];
 if(reports){
  if(!repairs){d.reportRepairs=['arreglos','clientes','estados','pagos'];d.reportPayments=['pagos','tipo_pago','arreglos'];}
  if(!orders){d.reportOrders=['pedidos_producto'];d.reportOrderPayments=['pagos_pedido_producto'];}
  d.reportReceivables=['arreglos','clientes','estados','pagos','pedidos_producto','pagos_pedido_producto'];
 }
 return d;
}
function manifest(rows,access,usuario){
 const rev=new Map(rows.map(r=>[r.fuente,r.revision]));
 const epoch=rows.find(r=>r.fuente==='epoch')?.epoca;
 const deps=Object.entries(dependencies(access));
 const scope=digest([1,epoch,String(usuario.sub),usuario.nombre_rol,[...usuario.permisos].sort(),access]);
 if(!epoch||deps.some(([,tables])=>tables.some(t=>!rev.has(t))))throw new Error('No está inicializado el registro de revisiones de Interfajas.');
 return {scope,tables:Object.fromEntries(deps.map(([name,tables])=>[name,digest(tables.map(t=>[t,rev.get(t)]))]))};
}
function readManifest(header){
 if(typeof header!=='string'||header.length>4096)return null;
 try{
  const v=JSON.parse(header);
  if(!v||typeof v.scope!=='string'||!v.tables||typeof v.tables!=='object'||Array.isArray(v.tables))return null;
  if(!/^[0-9a-f]{20}$/.test(v.scope)||Object.values(v.tables).some(x=>typeof x!=='string'||!/^[0-9a-f]{20}$/.test(x)))return null;
  return v;
 }catch{return null;}
}
function diff(current,previous){
 if(!previous||previous.scope!==current.scope||
   Object.keys(previous.tables).sort().join(',')!==Object.keys(current.tables).sort().join(','))return null;
 return new Set(Object.keys(current.tables).filter(k=>current.tables[k]!==previous.tables[k]));
}
module.exports={dependencies,manifest,readManifest,diff};
