const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {once}=require('node:events');
const enabled=process.env.INTERFAJAS_OFFLINE_FIXTURE==='1'&&process.env.DB_HOST==='127.0.0.1'&&
 process.env.DB_PORT==='4396'&&process.env.DB_NAME==='taller_arreglos';
const key=()=>randomBytes(16).toString('hex');
test('reserva por equipo, conserva números al reconectar en orden inverso y no adelanta folios de venta',{skip:!enabled},async()=>{
 const app=require('../src/app'),pool=require('../src/config/db'),{hoy}=require('../src/utils/ventas');
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port+'/api';
 const headers={'Content-Type':'application/json'};
 const req=async(path,body,status=200)=>{
  const r=await fetch(base+path,{headers,...(body?{method:'POST',body:JSON.stringify(body)}:{})});
  const text=await r.text();assert.equal(r.status,status,text);
  return text?JSON.parse(text):null;
 };
 try{
  const login=await req('/auth/login',{correo:'prueba-offline@example.test',contrasena:'InterfajasPrueba2026!'});
  headers.Authorization='Bearer '+login.token;
  const [clientes]=await pool.query('SELECT id_cliente, CAST(id_medida AS CHAR) medida FROM medidas_cliente ORDER BY id_medida LIMIT 1');
  assert(clientes.length,'La base ficticia necesita un cliente con toma');
  const [{id_cliente,medida}]=clientes;
  const dia=hoy();
  const fecha=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
  const [[inicial]]=await pool.query('SELECT COUNT(*) n FROM venta_documentos');
  const pedir=(tipo,dispositivo,cantidad)=>({tipo,dispositivo,cantidad,operacion:key()});
  const a=key(),b=key(),path='/sin-conexion/copia/numeros';
  const [ra,rb,pa,pb]=[pedir('arreglo',a,2),pedir('arreglo',b,2),pedir('pedido',a,2),pedir('pedido',b,2)];
  const [R1,R2,P1,P2]=await Promise.all([ra,rb,pa,pb].map(p=>req(path,p)));
  const [[sinDocumentos]]=await pool.query('SELECT COUNT(*) n FROM venta_documentos');
  assert.equal(sinDocumentos.n,inicial.n);
  const numeros=(x,y)=>new Set([...x.reservas,...y.reservas].map(r=>r.numero));
  assert.equal(numeros(R1,R2).size,4);assert.equal(numeros(P1,P2).size,4);
  assert.deepEqual(await req(path,ra),R1);
  const reparar=(reserva)=>({descripcion:'Arreglo ficticio con etiqueta '+key(),valor:50000,id_cliente,fecha_entrega:fecha,hora_entrega:'17:30',
   operacion:key(),...(reserva?{reserva_numero:reserva}:{})});
  const online=await req('/arreglos',reparar(),201);
  assert(!numeros(R1,R2).has(String(online.numero_visible)));
  const r2=reparar(R2.reservas[0]),r1=reparar(R1.reservas[0]);
  const rr2=await req('/arreglos',r2,201),rr1=await req('/arreglos',r1,201);
  assert.equal(String(rr2.numero_visible),R2.reservas[0].numero);
  assert.equal(String(rr1.numero_visible),R1.reservas[0].numero);
  assert.equal((await req('/arreglos',r1,201)).id_arreglo,rr1.id_arreglo);
  await req('/arreglos',reparar(R1.reservas[0]),409);
  await req('/arreglos',reparar({...R1.reservas[1],dispositivo:b}),409);
  const product=(await req('/ventas-productos/catalogo'))[0];
  assert(product);
  const sale=reserva=>({tipo:'remision',fecha:dia,operacion:key(),lineas:[{producto:product.id,precioEsperado:product.precio,
   cantidad:1,modalidad:'a_medida',medida,prevista:fecha,hora:'17:30',...(reserva?{reserva_numero:reserva}:{})}]});
  const ventas='/ventas-productos/clientes/'+id_cliente;
  const onlineSale=await req(ventas,sale(),201);
  const pv2=sale(P2.reservas[0]),pv1=sale(P1.reservas[0]);
  const v2=await req(ventas,pv2,201),v1=await req(ventas,pv1,201);
  assert.equal((await req(ventas,pv1)).numero,v1.numero);
  const [rows]=await pool.query('SELECT CAST(id_documento AS CHAR) doc,CAST(numero_operativo AS CHAR) numero FROM pedidos_producto WHERE id_documento IN (?)',[[onlineSale.id,v1.id,v2.id]]);
  assert.equal(rows.length,3);
  assert.equal(rows.find(x=>x.doc===v1.id).numero,P1.reservas[0].numero);
  assert.equal(rows.find(x=>x.doc===v2.id).numero,P2.reservas[0].numero);
  assert(!numeros(P1,P2).has(rows.find(x=>x.doc===onlineSale.id).numero));
  await req(ventas,sale(P1.reservas[0]),409);
 }finally{await new Promise(ok=>server.close(ok));await pool.end();}
});
