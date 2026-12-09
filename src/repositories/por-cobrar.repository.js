const {metadatos,desplazamiento}=require('../utils/paginacion');
const {estadoPedidoSQL}=require('../utils/estado-pedido');
const pool = require('../config/db');

// Los módulos pueden tener colaciones distintas en instalaciones existentes.
const textoUnion = campo => 'CONVERT('+campo+' USING utf8mb4) COLLATE utf8mb4_unicode_ci';
const PARTIDAS = `
 SELECT 'arreglo' tipo, a.id_arreglo id, COALESCE(a.numero_operativo,a.referencia_anterior,a.id_arreglo) numero,
        a.id_cliente clienteId, c.nombre_completo cliente, ${textoUnion('a.descripcion')} detalle, ${textoUnion('e.nombre_estado')} estado,
        a.fecha_ingreso fecha, a.valor-COALESCE(p.pagado,0) saldo,
        CASE WHEN LOWER(TRIM(e.nombre_estado)) IN ('archivado','dado de baja')
          OR LOWER(TRIM(a.estado_anterior))='archivado'
          OR (LOWER(TRIM(e.nombre_estado))='entregado' AND COALESCE(p.pagado,0)=0)
          THEN 1 ELSE 0 END revisar
 FROM arreglos a JOIN clientes c USING(id_cliente) JOIN estados e USING(id_estado)
 LEFT JOIN (SELECT id_arreglo,SUM(monto) pagado FROM pagos GROUP BY id_arreglo) p ON p.id_arreglo=a.id_arreglo
 WHERE a.saldo_verificable=1 AND COALESCE(p.pagado,0)>=0 AND a.valor>COALESCE(p.pagado,0)
 UNION ALL
 SELECT 'pedido',p.id_pedido,COALESCE(p.numero_operativo,p.origen_id,p.id_pedido),
        p.id_cliente,c.nombre_completo,${textoUnion('p.producto_original')},${textoUnion(estadoPedidoSQL)},p.fecha_ingreso,
        p.valor-COALESCE(p.descuento,0)-COALESCE(pg.pagado,0),
        CASE WHEN LOWER(TRIM(p.estado_original)) IN ('archivado','dado de baja')
          OR (LOWER(TRIM(p.estado_original))='entregado' AND COALESCE(pg.pagado,0)=0)
          THEN 1 ELSE 0 END
 FROM pedidos_producto p JOIN clientes c USING(id_cliente)
 LEFT JOIN (SELECT id_pedido,SUM(monto) pagado FROM pagos_pedido_producto GROUP BY id_pedido) pg ON pg.id_pedido=p.id_pedido
 WHERE p.saldo_verificable=1 AND COALESCE(p.descuento,0)>=0 AND COALESCE(pg.pagado,0)>=0
   AND p.valor>COALESCE(p.descuento,0)+COALESCE(pg.pagado,0)`;

const PAGE_SIZE = 20;
function filtro({tipo,vista,q}) {
  const partes=[],params=[];
  if(tipo!=='todos'){partes.push('tipo=?');params.push(tipo);}
  if(vista!=='todos'){partes.push('revisar=?');params.push(vista==='revisar'?1:0);}
  if(q){
    const like='%'+q.replace(/[=%_]/g,c=>'='+c)+'%';
    partes.push("(cliente LIKE ? ESCAPE '=' OR detalle LIKE ? ESCAPE '=' OR CAST(numero AS CHAR)=?)");
    params.push(like,like,q.replace(/^#/,''));
  }
  return {where:partes.length?' WHERE '+partes.join(' AND '):'',params};
}
async function consultar(filtros) {
  const {where,params}=filtro(filtros);
  const fuente=' FROM ('+PARTIDAS+') x'+where;
  const db=await pool.getConnection();
  try {
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await db.beginTransaction();
    const [[resumen]]=await db.execute(`SELECT COUNT(*) cantidad,
      CAST(COALESCE(SUM(saldo),0) AS CHAR) total,
      COUNT(CASE WHEN tipo='arreglo' THEN 1 END) arreglos,
      COUNT(CASE WHEN tipo='pedido' THEN 1 END) pedidos,
      COUNT(CASE WHEN revisar=1 THEN 1 END) revisar,
      CAST(COALESCE(SUM(CASE WHEN revisar=1 THEN saldo ELSE 0 END),0) AS CHAR) totalRevisar` + fuente,params);
    const solicitud={pagina:filtros.pagina,porPagina:filtros.porPagina??PAGE_SIZE};
    const total=Number(resumen.cantidad);
    const [items]=await db.execute(`SELECT tipo,CAST(id AS CHAR) id,CAST(numero AS CHAR) numero,clienteId,cliente,detalle,estado,
      DATE_FORMAT(fecha,'%Y-%m-%d') fecha,CAST(saldo AS CHAR) saldo,revisar` + fuente +
      ' ORDER BY revisar ASC, saldo DESC, fecha ASC, tipo ASC, id ASC LIMIT ? OFFSET ?',
      [...params,solicitud.porPagina,desplazamiento(total,solicitud)]);
    await db.commit();
    const paginacion=metadatos(total,solicitud,items.length);
    return {resumen,pagina:paginacion.paginaActual,pageSize:solicitud.porPagina,items,paginacion};
  }catch(e){await db.rollback();throw e;}
  finally{db.release();}
}
module.exports={consultar,PARTIDAS,filtro};
