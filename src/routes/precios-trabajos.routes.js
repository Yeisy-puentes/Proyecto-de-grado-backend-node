const { Router } = require('express');
const pool = require('../config/db');
const { requireRole, requirePermission } = require('../middlewares/auth.middleware');
const { SUPERADMIN, ADMIN_OPERATIVO } = require('../services/tipos-rol');
const { estadoPedidoSQL } = require('../utils/estado-pedido');
const { money, decimal, assert, trans } = require('../utils/ventas');

const router = Router();
const roles = requireRole(SUPERADMIN, ADMIN_OPERATIVO);
const estadosArreglo = ['Pendiente', 'En Proceso', 'En Taller', 'Listo'];
const estadosPedido = ['Pendiente', 'En confección', 'Listo'];
const maximo = 99999999999999n;

async function actualizar(c, tipo, id, precio) {
  const arreglo = tipo === 'arreglo';
  const [[fila]] = arreglo
    ? await c.execute('SELECT e.nombre_estado estado, a.fecha_real_entrega entrega FROM arreglos a JOIN estados e USING(id_estado) WHERE a.id_arreglo=? FOR UPDATE', [id])
    : await c.execute(`SELECT ${estadoPedidoSQL} estado, p.cantidad, p.descuento, p.fecha_entrega entrega FROM pedidos_producto p WHERE p.id_pedido=? FOR UPDATE`, [id]);
  assert(fila, 404, 'No se encontró el trabajo.');
  assert(!fila.entrega && (arreglo ? estadosArreglo : estadosPedido).includes(fila.estado),
    409, 'Solo puedes cambiar el precio de un trabajo activo que no se haya entregado.');
  const cantidad = arreglo ? 1 : Number(fila.cantidad);
  assert(Number.isSafeInteger(cantidad) && cantidad > 0, 409, 'La cantidad del pedido no es válida.');
  const total = precio * BigInt(cantidad);
  assert(total <= maximo, 400, 'El nuevo subtotal supera el máximo permitido.');
  const descuento = arreglo ? 0n : money(String(fila.descuento ?? '0'));
  const [[suma]] = arreglo
    ? await c.execute('SELECT CAST(COALESCE(SUM(monto),0) AS CHAR) pagado FROM pagos WHERE id_arreglo=?', [id])
    : await c.execute('SELECT CAST(COALESCE(SUM(monto),0) AS CHAR) pagado FROM pagos_pedido_producto WHERE id_pedido=?', [id]);
  const pagado = money(suma.pagado);
  assert(descuento !== null && pagado !== null, 409, 'No se pudo validar el descuento o los pagos.');
  assert(total >= descuento + pagado, 400, 'El nuevo total no puede ser menor a lo ya pagado.');
  if (arreglo) await c.execute('UPDATE arreglos SET valor=? WHERE id_arreglo=?', [decimal(total), id]);
  else await c.execute('UPDATE pedidos_producto SET precio_unitario=?, valor=? WHERE id_pedido=?', [decimal(precio), decimal(total), id]);
  return { valor: decimal(total) };
}

function editar(tipo) {
  return (req, res, next) => {
    const { id } = req.params;
    const precio = money(req.body?.precio);
    if (!(tipo === 'arreglo' ? /^-?[1-9]\d{0,9}$/ : /^[1-9]\d{0,14}$/).test(id) || precio === null) {
      return res.status(400).json({ error: 'Ingresa un precio válido, con hasta dos decimales.' });
    }
    return trans(pool, res, next, async c => [200, await actualizar(c, tipo, id, precio)]);
  };
}
router.patch('/arreglos/:id', roles, requirePermission('arreglos:gestionar'), editar('arreglo'));
router.patch('/pedidos/:id', roles, requirePermission('pedidos:gestionar'), editar('pedido'));
module.exports = router;
module.exports.actualizar = actualizar;
