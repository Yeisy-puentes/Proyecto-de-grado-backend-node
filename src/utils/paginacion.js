const MAX_POR_PAGINA = 100;

function leerPagina(query, porDefecto = 20) {
  function entero(valor, limite) {
    if (typeof valor !== 'string' || !/^[1-9]\d{0,8}$/.test(valor) || Number(valor) > limite) {
      throw Object.assign(new Error('La página o el tamaño solicitado no es válido.'), { status: 400 });
    }
    return Number(valor);
  }
  return {
    pagina: query.pagina === undefined ? 1 : entero(query.pagina, 100000000),
    porPagina: query.porPagina === undefined ? porDefecto : entero(query.porPagina, MAX_POR_PAGINA),
  };
}

function metadatos(total, solicitud, cantidad) {
  const totalPaginas = Math.ceil(total / solicitud.porPagina);
  const paginaActual = Math.min(solicitud.pagina, Math.max(1, totalPaginas));
  const desde = Math.min(Math.max(1, paginaActual - 4), Math.max(1, totalPaginas - 9));
  return {
    totalRegistros: total,
    registrosEnPagina: cantidad,
    registrosPorPagina: solicitud.porPagina,
    totalPaginas,
    paginaActual,
    numerosDePagina: Array.from({ length: Math.min(totalPaginas, 10) }, (_, i) => desde + i),
    tienePaginaPrevia: paginaActual > 1,
    tienePaginaSiguiente: paginaActual < totalPaginas,
    paginaPrevia: paginaActual > 1 ? paginaActual - 1 : null,
    paginaSiguiente: paginaActual < totalPaginas ? paginaActual + 1 : null,
  };
}
const desplazamiento=(total,solicitud)=>(metadatos(total,solicitud,0).paginaActual-1)*solicitud.porPagina;
const paginado=(q)=>q.pagina!==undefined||q.porPagina!==undefined;
const buscar=(valor='')=>{
  if(typeof valor!=='string'||valor.length>100)throw Object.assign(new Error('La búsqueda no es válida.'),{status:400});
  return valor.trim();
};
const comoLike=valor=>'%'+valor.replace(/[=%_]/g,'=$&')+'%';
module.exports={leerPagina,metadatos,desplazamiento,paginado,buscar,comoLike};
