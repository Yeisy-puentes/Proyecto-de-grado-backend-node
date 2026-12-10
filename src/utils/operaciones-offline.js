const {createHash}=require('node:crypto');
const {assert}=require('./ventas');
const clave=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x);

// Invoke within the same transaction as the domain write.
async function operarUnaVez(c,usuario,operacion,accion,canon,write){
 if(operacion==null)return write();
 assert(usuario!=null&&clave(operacion),400,'Identificador de operación inválido.');
 const hash=createHash('sha256').update(JSON.stringify([accion,canon])).digest('hex');
 await c.execute('INSERT INTO operaciones_offline(usuario,operacion,huella) VALUES(?,?,?) ON DUPLICATE KEY UPDATE operacion=operacion',[String(usuario),operacion,hash]);
 const [[recibo]]=await c.execute('SELECT huella,resultado FROM operaciones_offline WHERE usuario=? AND operacion=? FOR UPDATE',[String(usuario),operacion]);
 assert(recibo.huella===hash,409,'Esta operación ya se usó con otros datos.');
 if(recibo.resultado!=null)return typeof recibo.resultado==='string'?JSON.parse(recibo.resultado):recibo.resultado;
 const result=await write();
 await c.execute('UPDATE operaciones_offline SET resultado=? WHERE usuario=? AND operacion=?',[JSON.stringify(result),String(usuario),operacion]);
 return result;
}
async function clienteDeOperacion(c,usuario,ref){
 assert(typeof ref==='string'&&/^local-[0-9a-f]{32}$/.test(ref)&&usuario!=null,400,'Cliente inválido.');
 const [[r]]=await c.execute('SELECT cliente FROM operaciones_creacion_cliente WHERE usuario=? AND operacion=?',[usuario,ref.slice(6)]);
 assert(r?.cliente,409,'No se confirmó el cliente de esta operación.');
 return String(r.cliente);
}
async function medidaDeOperacion(c,usuario,ref,cliente){
 assert(typeof ref==='string'&&/^local-[0-9a-f]{32}$/.test(ref)&&usuario!=null,400,'Medida inválida.');
 const [[row]]=await c.execute('SELECT resultado FROM operaciones_offline WHERE usuario=? AND operacion=?',[String(usuario),ref.slice(6)]);
 const data=typeof row?.resultado==='string'?JSON.parse(row.resultado):row?.resultado;
 assert(data?.tipo==='medida'&&data.cliente===String(cliente)&&/^[1-9]\d{0,14}$/.test(data.id),409,'No se confirmó la toma de medidas de este cliente.');
 return data.id;
}
module.exports={operarUnaVez,clienteDeOperacion,medidaDeOperacion,clave};
