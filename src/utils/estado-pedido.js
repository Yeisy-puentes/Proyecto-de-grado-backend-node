// p es el alias de pedidos_producto en las consultas operativas.
const estadoPedidoSQL = `CASE
 WHEN LOWER(TRIM(p.estado_original)) IN ('pedido','pendiente','recibido') THEN 'Pendiente'
 WHEN LOWER(TRIM(p.estado_original)) IN ('en proceso','en taller','confeccion','confección','en confeccion','en confección') THEN 'En confección'
 WHEN LOWER(TRIM(p.estado_original)) IN ('listo','terminado','termidado','arreglado') THEN 'Listo'
 WHEN LOWER(TRIM(p.estado_original))='entregado' THEN 'Entregado'
 WHEN LOWER(TRIM(p.estado_original))='archivado' THEN 'Archivado'
 WHEN LOWER(TRIM(p.estado_original))='dado de baja' THEN 'Dado de baja'
 ELSE COALESCE(p.estado_original,'Sin estado') END`;

const transiciones = {
  confeccion: ['Pendiente'],
  listo: ['Pendiente', 'En confección'],
  entrega: ['Listo'],
  abono: ['Pendiente', 'En confección', 'Listo', 'Entregado'],
};
module.exports = { estadoPedidoSQL, transiciones };
