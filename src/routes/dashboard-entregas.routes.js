const { Router } = require('express');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');

const router = Router();
const ARREGLOS = `
 SELECT 'arreglo' tipo,CAST(a.id_arreglo AS CHAR) id,
        CAST(COALESCE(a.numero_operativo,a.referencia_anterior,a.id_arreglo) AS CHAR) numero,
        a.id_cliente clienteId,c.nombre_completo cliente,a.descripcion detalle,
        DATE_FORMAT(a.fecha_entrega,'%Y-%m-%d') fecha,TIME_FORMAT(a.hora_entrega,'%H:%i') hora,
        CASE LOWER(TRIM(e.nombre_estado))
          WHEN 'listo' THEN 'listo' WHEN 'arreglado' THEN 'listo'
          WHEN 'pendiente' THEN 'pendiente' ELSE 'en_proceso' END estado
 FROM arreglos a JOIN clientes c USING(id_cliente) JOIN estados e USING(id_estado)
 WHERE LOWER(TRIM(e.nombre_estado)) IN ('pendiente','en proceso','en taller','listo','arreglado')`;
const PEDIDOS = `
 SELECT 'pedido' tipo,CAST(p.id_pedido AS CHAR) id,
        CAST(COALESCE(p.numero_operativo,p.origen_id,p.id_pedido) AS CHAR) numero,
        p.id_cliente clienteId,c.nombre_completo cliente,p.producto_original detalle,
        DATE_FORMAT(p.fecha_prevista,'%Y-%m-%d') fecha,TIME_FORMAT(p.hora_prevista,'%H:%i') hora,
        CASE LOWER(TRIM(p.estado_original))
          WHEN 'pedido' THEN 'pendiente' WHEN 'recibido' THEN 'pendiente' WHEN 'pendiente' THEN 'pendiente'
          WHEN 'listo' THEN 'listo' WHEN 'terminado' THEN 'listo' WHEN 'termidado' THEN 'listo'
          WHEN 'arreglado' THEN 'listo' ELSE 'en_proceso' END estado
 FROM pedidos_producto p JOIN clientes c USING(id_cliente)
 WHERE LOWER(TRIM(p.estado_original)) IN ('pedido','recibido','pendiente','listo','terminado','termidado',
   'arreglado','en proceso','en taller','confeccion','confección')`;

router.get('/', asyncHandler(async (req, res) => {
  const u = req.usuario;
  const verPedidos = u.nombre_rol === 'Superadministrador'
    || u.permisos.some(p => p === 'pedidos:ver' || p === 'agenda:ver');
  res.set('Cache-Control','no-store');
  // Proyección operativa del Dashboard: sin correo, teléfono, datos financieros ni documentos.
  const [[arreglos], [pedidos]] = await Promise.all([
    pool.query(ARREGLOS),
    verPedidos ? pool.query(PEDIDOS) : Promise.resolve([[]]),
  ]);
  res.json({ arreglos, pedidos, verPedidos });
}));
module.exports = router;
