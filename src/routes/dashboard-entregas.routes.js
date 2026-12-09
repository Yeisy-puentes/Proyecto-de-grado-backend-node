const {estadoPedidoSQL}=require('../utils/estado-pedido');
const { Router } = require('express');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { leerPagina, metadatos, desplazamiento } = require('../utils/paginacion');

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
        CASE (${estadoPedidoSQL})
          WHEN 'Pendiente' THEN 'pendiente' WHEN 'Listo' THEN 'listo' ELSE 'en_proceso' END estado
 FROM pedidos_producto p JOIN clientes c USING(id_cliente)
 WHERE (${estadoPedidoSQL}) IN ('Pendiente','En confección','Listo')`;

const grupos = {
  hoy: ['fecha = ?', ['hoy']],
  manana: ['fecha = ?', ['manana']],
  listos: ["estado = 'listo'", []],
  atrasadas: ['fecha < ?', ['hoy']],
  proximas: ['fecha > ?', ['manana']],
};
const calendario = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota' });
function fechas(now=new Date()) {
  const hoy = calendario.format(now);
  const siguiente = new Date(hoy + 'T00:00:00Z');
  siguiente.setUTCDate(siguiente.getUTCDate()+1);
  return { hoy, manana: siguiente.toISOString().slice(0,10) };
}
function permitePedidos(u) {
  return u.nombre_rol === 'Superadministrador' || u.permisos.some(p => p === 'pedidos:ver' || p === 'agenda:ver');
}
function origen(verPedidos, tipo) {
  if (tipo === 'pedido') return PEDIDOS;
  if (tipo === 'arreglo' || !verPedidos) return ARREGLOS;
  return ARREGLOS + ' UNION ALL ' + PEDIDOS;
}

// Contrato anterior, mantenido para pestañas con el frontend de la versión anterior.
router.get('/', asyncHandler(async (req, res) => {
  const verPedidos = permitePedidos(req.usuario);
  res.set('Cache-Control','no-store');
  const [[arreglos], [pedidos]] = await Promise.all([
    pool.query(ARREGLOS),
    verPedidos ? pool.query(PEDIDOS) : Promise.resolve([[]]),
  ]);
  res.json({ arreglos,pedidos,verPedidos });
}));

router.get('/resumen', asyncHandler(async (req, res) => {
  const verPedidos = permitePedidos(req.usuario);
  const dias = fechas();
  const entries = Object.entries(grupos);
  const columnas = entries.map(([nombre,[where]]) => `SUM(CASE WHEN ${where} THEN 1 ELSE 0 END) AS ${nombre}`);
  const args = entries.flatMap(([, [, keys]]) => keys.map(key=>dias[key]));
  res.set('Cache-Control','no-store');
  const [rows] = await pool.execute(`
    SELECT tipo, ${columnas.join(', ')}
    FROM (${origen(verPedidos,'todos')}) entregas GROUP BY tipo`, args);
  const resumen = Object.fromEntries(entries.map(([nombre]) => [nombre, {
    arreglos: Number(rows.find(r=>r.tipo==='arreglo')?.[nombre] ?? 0),
    pedidos: verPedidos ? Number(rows.find(r=>r.tipo==='pedido')?.[nombre] ?? 0) : 0,
  }]));
  res.json({ resumen, verPedidos, ...dias });
}));

router.get('/detalle', asyncHandler(async (req, res) => {
  const { grupo, tipo='todos' } = req.query;
  if (typeof grupo !== 'string' || !Object.hasOwn(grupos, grupo) || !['todos','arreglo','pedido'].includes(tipo)) {
    return res.status(400).json({ message: 'El grupo o tipo de entrega no es válido.' });
  }
  const solicitud = leerPagina(req.query);
  const verPedidos = permitePedidos(req.usuario);
  res.set('Cache-Control','no-store');
  if (tipo === 'pedido' && !verPedidos) return res.status(403).json({ message:'No tienes permiso para ver pedidos.' });
  const dias = fechas();
  const [where, keys] = grupos[grupo];
  const args = keys.map(key=>dias[key]);
  const desde = `FROM (${origen(verPedidos,tipo)}) entregas WHERE ${where}`;
  const [[{total: cantidad}]] = await pool.execute(`SELECT COUNT(*) total ${desde}`, args);
  const total = Number(cantidad);
  const offset = desplazamiento(total,solicitud);
  const orden = grupo === 'listos' ? 'fecha DESC, hora DESC' : 'fecha, hora IS NULL, hora';
  const [items] = total > 0 ? await pool.execute(
    `SELECT * ${desde} ORDER BY ${orden}, tipo, id LIMIT ? OFFSET ?`,
    [...args,solicitud.porPagina,offset],
  ) : [[]];
  res.json({ items, paginacion: metadatos(total,solicitud,items.length), ...dias });
}));
module.exports = router;
