const {estadoPedidoSQL}=require('./estado-pedido');
const { decimal, money } = require('./ventas');

// Una fila por pedido: cada abono se resta una sola vez.
const SALDO_VENTAS_CLIENTE = `
 SELECT CAST(p.id_pedido AS CHAR) id,
        CAST(COALESCE(p.numero_operativo,p.origen_id,p.id_pedido) AS CHAR) numero,
        p.producto_original producto,
        ${estadoPedidoSQL} estado,
        DATE_FORMAT(p.fecha_ingreso,'%Y-%m-%d') fecha,
        d.tipo documentoTipo,d.numero documentoNumero,
        CAST(CASE WHEN p.saldo_verificable=1 AND p.valor IS NOT NULL
           AND COALESCE(p.descuento,0)>=0 AND COALESCE(pg.pagado,0)>=0
           AND p.valor>=COALESCE(p.descuento,0)+COALESCE(pg.pagado,0)
           THEN p.valor-COALESCE(p.descuento,0)-COALESCE(pg.pagado,0) END AS CHAR) saldo
 FROM pedidos_producto p
 LEFT JOIN (
   SELECT ab.id_pedido,SUM(ab.monto) pagado
   FROM pedidos_producto pp JOIN pagos_pedido_producto ab ON ab.id_pedido=pp.id_pedido
   WHERE pp.id_cliente=? GROUP BY ab.id_pedido
 ) pg ON pg.id_pedido=p.id_pedido
 LEFT JOIN venta_documentos d ON d.id_documento=p.id_documento AND d.id_cliente=p.id_cliente
 WHERE p.id_cliente=?
 ORDER BY p.fecha_ingreso DESC,p.id_pedido DESC`;

function resumirSaldoVentas(filas) {
  const detalle = [];
  let total = 0n;
  let porConciliar = 0;
  for (const fila of filas) {
    const saldo = money(fila.saldo);
    if (saldo === null) porConciliar++;
    else if (saldo > 0n) {
      total += saldo;
      detalle.push({ ...fila, saldo: decimal(saldo) });
    }
  }
  return { pendiente: decimal(total), cantidad: detalle.length, porConciliar, detalle };
}

module.exports = { SALDO_VENTAS_CLIENTE, resumirSaldoVentas };
