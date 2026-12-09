const { test }=require('node:test');
const assert=require('node:assert/strict');
const {leerPagina,metadatos,desplazamiento,comoLike}=require('../src/utils/paginacion');
test('calcula totales, ventana y enlaces sin listar todas las páginas',()=>{
 const solicitud=leerPagina({pagina:'2',porPagina:'10'});
 assert.equal(desplazamiento(34,solicitud),10);
 assert.deepEqual(metadatos(34,solicitud,10),{
  totalRegistros:34,registrosEnPagina:10,registrosPorPagina:10,totalPaginas:4,paginaActual:2,
  numerosDePagina:[1,2,3,4],tienePaginaPrevia:true,tienePaginaSiguiente:true,paginaPrevia:1,paginaSiguiente:3});
 assert.equal(metadatos(30000,leerPagina({pagina:'1200'}),20).numerosDePagina.length,10);
});
test('vacío, última página y entradas inválidas',()=>{
 const vacio=metadatos(0,leerPagina({pagina:'3'}),0);
 assert.deepEqual([vacio.totalPaginas,vacio.paginaActual,vacio.tienePaginaPrevia,vacio.tienePaginaSiguiente,vacio.numerosDePagina],[0,1,false,false,[]]);
 const ultima=metadatos(21,leerPagina({pagina:'99'}),1);
 assert.deepEqual([ultima.paginaActual,ultima.paginaPrevia,ultima.paginaSiguiente],[2,1,null]);
 for(const params of [{pagina:'0'},{pagina:['1','2']},{porPagina:'101'},{porPagina:'1.5'}])
  assert.throws(()=>leerPagina(params),{status:400});
 assert.equal(comoLike('A_100%='),'%A=_100=%==%');
});
