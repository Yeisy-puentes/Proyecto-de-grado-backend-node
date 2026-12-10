const {randomBytes}=require('node:crypto');
const {assert}=require('./ventas');
const {clave,operarUnaVez}=require('./operaciones-offline');
const {siguienteNumeroTrabajo}=require('./consecutivos-trabajo');
const limites={arreglo:100,pedido:100};
const esTipo=t=>Object.hasOwn(limites,t);
const esNumero=n=>typeof n==='string'&&/^[1-9]\d{0,19}$/.test(n)&&BigInt(n)<=18446744073709551615n;
const esReserva=r=>r!=null&&typeof r==='object'&&esNumero(r.numero)&&clave(r.token)&&clave(r.dispositivo);

async function reservarNumeros(c,usuario,{tipo,dispositivo,operacion,cantidad}){
 assert(esTipo(tipo)&&clave(dispositivo)&&clave(operacion)&&Number.isInteger(cantidad)&&cantidad>=1&&cantidad<=limites[tipo],400,'Solicitud de números no válida.');
 return operarUnaVez(c,usuario,operacion,'numeros:reserva',[tipo,dispositivo,cantidad],async()=>{
  const [[contador]]=await c.execute('SELECT CAST(ultimo AS CHAR) ultimo FROM consecutivos_trabajo WHERE tipo=? FOR UPDATE',[tipo]);
  assert(contador,503,'No se inicializó la numeración.');
  const [[stock]]=await c.execute('SELECT COUNT(*) total FROM reservas_numeros_trabajo WHERE usuario=? AND dispositivo=? AND tipo=? AND usado=0',[usuario,dispositivo,tipo]);
  assert(Number(stock.total)+cantidad<=limites[tipo]*2,409,'Este equipo ya tiene números asignados pendientes de confirmar.');
  const base=BigInt(contador.ultimo);
  assert(base+BigInt(cantidad)<=18446744073709551615n,409,'Se agotó la numeración.');
  await c.execute('UPDATE consecutivos_trabajo SET ultimo=? WHERE tipo=?',[(base+BigInt(cantidad)).toString(),tipo]);
  const reservas=Array.from({length:cantidad},(_,i)=>({numero:(base+BigInt(i+1)).toString(),token:randomBytes(16).toString('hex'),dispositivo}));
  await c.query('INSERT INTO reservas_numeros_trabajo(tipo,numero,usuario,dispositivo,token) VALUES ?',[reservas.map(x=>[tipo,x.numero,usuario,dispositivo,x.token])]);
  return {reservas};
 });
}

async function numeroDeTrabajo(c,tipo,usuario,reserva){
 if(reserva===undefined)return siguienteNumeroTrabajo(c,tipo);
 assert(esReserva(reserva)&&usuario!=null,400,'La reserva del número definitivo no es válida.');
 const [r]=await c.execute('UPDATE reservas_numeros_trabajo SET usado=1 WHERE tipo=? AND numero=? AND usuario=? AND dispositivo=? AND token=? AND usado=0',
  [tipo,reserva.numero,usuario,reserva.dispositivo,reserva.token]);
 assert(r.affectedRows===1,409,'El número no pertenece a este equipo o ya está usado. No se asignó otro.');
 return reserva.numero;
}
module.exports={reservarNumeros,numeroDeTrabajo,esReserva};
