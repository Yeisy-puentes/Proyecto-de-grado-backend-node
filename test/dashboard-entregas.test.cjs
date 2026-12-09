const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

test('dashboard resume por tipo y entrega solo la página del grupo permitido', async () => {
  const db = require.resolve('../src/config/db');
  const consultas = [];
  require.cache[db] = { exports: {
    async execute(sql,args) {
      consultas.push({sql,args});
      if (sql.includes('GROUP BY tipo')) return [[{tipo:'arreglo',hoy:'2',listos:'4'}, {tipo:'pedido',hoy:'1',listos:'3'}]];
      if (sql.includes('COUNT(*)')) return [[{total:6}]];
      return [[{tipo:'pedido',id:'32'}]];
    },
  } };
  const app = express();
  app.use((req,_,next)=>{
    req.usuario={nombre_rol:'Empleado',permisos:req.headers['x-test-pedidos']?['agenda:ver']:[]};
    next();
  });
  app.use(require('../src/routes/dashboard-entregas.routes'));
  app.use((err,req,res,next)=>res.status(err.status ?? 500).json({message:err.message}));
  const server = await new Promise(resolve=>{
    const s=app.listen(0,'127.0.0.1',()=>resolve(s));
  });
  const base='http://127.0.0.1:'+server.address().port;
  try {
    const autorizado={headers:{'x-test-pedidos':'yes'}};
    const inicio=await fetch(base+'/resumen',autorizado);
    assert.equal(inicio.status,200);
    assert.equal(inicio.headers.get('cache-control'),'no-store');
    const r=await inicio.json();
    assert.equal(r.verPedidos,true);
    assert.deepEqual(r.resumen.hoy,{arreglos:2,pedidos:1});
    assert.deepEqual(r.resumen.atrasadas,{arreglos:0,pedidos:0});
    assert.deepEqual(Object.keys(r).sort(),['hoy','manana','resumen','verPedidos']);
    assert.equal(consultas.length,1);
    assert.match(consultas[0].sql,/UNION ALL/);
    assert.deepEqual(consultas[0].args,[r.hoy,r.manana,r.hoy,r.manana]);
    const diferencia=Date.parse(r.manana)-Date.parse(r.hoy);
    assert.equal(diferencia,24*60*60*1000);

    const restr=await (await fetch(base+'/resumen')).json();
    assert.equal(restr.verPedidos,false);
    assert.equal(restr.resumen.hoy.pedidos,0);
    assert.doesNotMatch(consultas[1].sql,/pedidos_producto/);
    assert.equal((await fetch(base+'/detalle?grupo=hoy&tipo=pedido')).status,403);
    assert.equal((await fetch(base+'/detalle?grupo=constructor',autorizado)).status,400);
    assert.equal((await fetch(base+'/detalle?grupo=listos&porPagina=101',autorizado)).status,400);
    assert.equal(consultas.length,2);

    const detalle=await fetch(base+'/detalle?grupo=listos&tipo=pedido&pagina=50&porPagina=5',autorizado);
    assert.equal(detalle.status,200);
    assert.match(consultas[2].sql,/WHERE estado = 'listo'/);
    assert.doesNotMatch(consultas[2].sql,/FROM arreglos/);
    assert.match(consultas[3].sql,/ORDER BY fecha DESC, hora DESC, tipo, id LIMIT \? OFFSET \?/);
    assert.deepEqual(consultas[3].args,[5,5]);
    const pag=await detalle.json();
    assert.deepEqual(pag.items,[{tipo:'pedido',id:'32'}]);
    assert.equal(pag.paginacion.totalRegistros,6);
    assert.equal(pag.paginacion.paginaActual,2);
    assert.equal(pag.paginacion.tienePaginaSiguiente,false);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
  }
});
