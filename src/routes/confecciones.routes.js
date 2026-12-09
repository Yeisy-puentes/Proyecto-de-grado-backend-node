// Módulo de confecciones.
//  confecciones:ver       -> la confeccionista: ve lo suyo, marca pedidos terminados y registra lo que hizo.
//  confecciones:gestionar -> la administradora: tarifas, control propio, cruce de cuentas y pagos.
const { Router } = require('express');
const pool = require('../config/db');
const { requirePermission } = require('../middlewares/auth.middleware');
const { estadoPedidoSQL } = require('../utils/estado-pedido');
const { enviarPedidoListo } = require('../services/email.service');
const { efectivos } = require('../services/permisos');
const { id, money, decimal, fecha, hoy, assert, trans } = require('../utils/ventas');

const router = Router();
const ver = requirePermission('confecciones:ver', 'confecciones:gestionar');
const gestionar = requirePermission('confecciones:gestionar');
const esGestor = req => req.usuario.nombre_rol === 'Superadministrador' || req.usuario.permisos.includes('confecciones:gestionar');
const enteroPositivo = x => Number.isSafeInteger(Number(x)) && Number(x) > 0 && Number(x) <= 10000;
const nota = x => x == null || x === '' ? null : (typeof x === 'string' && x.length <= 300 ? x.trim() : undefined);
const HOY_SQL = "DATE(CONVERT_TZ(UTC_TIMESTAMP(),'+00:00','-05:00'))";

router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// La confeccionista solo puede consultar lo suyo; la administradora elige a quién.
function persona(req) {
  if (!esGestor(req)) return String(req.usuario.sub);
  const p = req.query.confeccionista ?? req.body?.confeccionista;
  return id(String(p ?? '')) ? String(p) : null;
}
function rango(req) {
  const { desde, hasta } = req.query;
  if (desde !== undefined && !fecha(desde)) return null;
  if (hasta !== undefined && !fecha(hasta)) return null;
  return { desde: desde || '2000-01-01', hasta: hasta || hoy() };
}
async function tarifa(c, producto) {
  const [[t]] = await c.execute('SELECT CAST(precio AS CHAR) precio FROM tarifas_confeccion WHERE id_producto=?', [producto]);
  assert(t, 409, 'Ese producto todavía no tiene precio de confección. Pídele a la administradora que lo asigne.');
  return t.precio;
}

// ---------- Confeccionistas (usuarios cuyo rol tiene el permiso de ver confecciones) ----------
router.get('/confeccionistas', gestionar, async (req, res, next) => {
  try {
    const [rows] = await pool.execute(`SELECT u.id_usuario id, u.nombre_completo nombre, r.nombre_rol rol, rp.permisos
      FROM usuarios u JOIN roles r USING(id_rol) LEFT JOIN rol_permisos rp USING(id_rol)
      WHERE u.activo=1 ORDER BY u.nombre_completo`);
    res.json(rows.filter(u => {
      const p = efectivos(u.rol, u.permisos);
      return p.includes('confecciones:ver') && !p.includes('confecciones:gestionar');
    }).map(({ id: i, nombre }) => ({ id: i, nombre })));
  } catch (e) { next(e); }
});

// ---------- Tarifas ----------
router.get('/tarifas', ver, async (req, res, next) => {
  try {
    const [rows] = await pool.execute(`SELECT cp.id_producto id, cp.referencia, cp.nombre,
      CAST(t.precio AS CHAR) precio FROM catalogo_productos cp
      LEFT JOIN tarifas_confeccion t USING(id_producto) ORDER BY cp.nombre`);
    res.json(rows);
  } catch (e) { next(e); }
});
router.put('/tarifas/:producto', gestionar, (req, res, next) => {
  const precio = money(String(req.body?.precio ?? ''));
  if (!id(req.params.producto) || precio === null) return res.status(400).json({ error: 'Ingresa un precio válido, con hasta dos decimales.' });
  return trans(pool, res, next, async c => {
    const [[p]] = await c.execute('SELECT id_producto FROM catalogo_productos WHERE id_producto=?', [req.params.producto]);
    assert(p, 404, 'No se encontró el producto.');
    await c.execute(`INSERT INTO tarifas_confeccion(id_producto,precio,actualizado_por) VALUES(?,?,?)
      ON DUPLICATE KEY UPDATE precio=VALUES(precio), actualizado_por=VALUES(actualizado_por)`,
      [req.params.producto, decimal(precio), req.usuario.sub]);
    return [200, { id: req.params.producto, precio: decimal(precio) }];
  });
});

// ---------- Trabajo por hacer: pedidos pendientes o en confección ----------
router.get('/pendientes', ver, async (req, res, next) => {
  try {
    const [rows] = await pool.query(`SELECT * FROM (
      SELECT p.id_pedido id, CAST(COALESCE(p.numero_operativo,p.origen_id,p.id_pedido) AS CHAR) numero,
        p.id_producto, COALESCE(cp.nombre,p.producto_original) producto, p.talla, p.cantidad, p.modalidad,
        DATE_FORMAT(p.fecha_prevista,'%Y-%m-%d') fecha_prevista, p.observaciones,
        ${estadoPedidoSQL} estado, CAST(t.precio AS CHAR) precio
      FROM pedidos_producto p LEFT JOIN catalogo_productos cp ON cp.id_producto=p.id_producto
      LEFT JOIN tarifas_confeccion t ON t.id_producto=p.id_producto
      WHERE NOT EXISTS (SELECT 1 FROM confecciones_registro r WHERE r.id_pedido=p.id_pedido AND r.origen='confeccionista')
    ) x WHERE estado IN ('Pendiente','En confección') ORDER BY fecha_prevista IS NULL, fecha_prevista, id LIMIT 500`);
    res.json(rows);
  } catch (e) { next(e); }
});

// Marcar un pedido como terminado: queda registrado a nombre de quien lo hizo, con la fecha del día,
// y el pedido pasa automáticamente a Listo.
router.post('/pedidos/:pedido/terminar', ver, async (req, res, next) => {
  if (!id(req.params.pedido)) return res.status(400).json({ error: 'Pedido no válido.' });
  const quien = persona(req);
  if (!quien) return res.status(400).json({ error: 'Selecciona la confeccionista.' });
  let c, aviso = null;
  try {
    c = await pool.getConnection(); await c.beginTransaction();
    const [[p]] = await c.execute(`SELECT p.id_pedido, p.id_cliente, p.id_producto, p.cantidad, p.valor, p.descuento,
      p.producto_original producto, CAST(COALESCE(p.numero_operativo,p.origen_id,p.id_pedido) AS CHAR) numero,
      ${estadoPedidoSQL} estado FROM pedidos_producto p WHERE p.id_pedido=? FOR UPDATE`, [req.params.pedido]);
    assert(p, 404, 'No se encontró el pedido.');
    assert(['Pendiente', 'En confección'].includes(p.estado), 409, 'Este pedido ya no está pendiente.');
    assert(p.id_producto, 409, 'Este pedido no tiene un producto del catálogo. Regístralo a mano en "Registrar trabajo".');
    const cantidad = Number(p.cantidad) > 0 ? Number(p.cantidad) : 1;
    const precio = await tarifa(c, p.id_producto);
    await c.execute(`INSERT INTO confecciones_registro(id_confeccionista,id_producto,id_pedido,cantidad,precio_unitario,fecha,origen,registrado_por)
      VALUES(?,?,?,?,?,${HOY_SQL},'confeccionista',?)`, [quien, p.id_producto, p.id_pedido, cantidad, precio, req.usuario.sub]);
    await c.execute("UPDATE pedidos_producto SET estado_original='Listo' WHERE id_pedido=?", [p.id_pedido]);
    const [[cli]] = await c.execute('SELECT nombre_completo,correo FROM clientes WHERE id_cliente=?', [p.id_cliente]);
    aviso = { cliente: cli, pedido: { producto: p.producto, numero: p.numero }, saldoPendiente: null };
    await c.commit();
  } catch (e) {
    if (c) await c.rollback();
    if (e.status) return res.status(e.status).json({ error: e.message });
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Este pedido ya fue marcado como terminado.' });
    return next(e);
  } finally { c?.release(); }
  let notificacion = null;
  try { notificacion = await enviarPedidoListo(aviso); } catch { notificacion = { enviado: false }; }
  res.status(201).json({ estado: 'Listo', notificacion });
});

// ---------- Registro manual (sin pedido) ----------
router.post('/registros', ver, (req, res, next) => {
  const b = req.body || {};
  const gestor = esGestor(req);
  const quien = persona(req);
  const origen = gestor ? (b.origen === 'confeccionista' ? 'confeccionista' : 'administradora') : 'confeccionista';
  const obs = nota(b.observaciones);
  const dia = b.fecha === undefined || b.fecha === '' ? null : b.fecha;
  if (!quien || !id(String(b.producto ?? '')) || !enteroPositivo(b.cantidad) || obs === undefined || (dia !== null && !fecha(dia))) {
    return res.status(400).json({ error: 'Revisa la confeccionista, el producto y la cantidad.' });
  }
  // La confeccionista siempre registra con la fecha del día; la administradora puede corregir la fecha.
  if (!gestor && dia !== null) return res.status(400).json({ error: 'La fecha se pone automáticamente.' });
  return trans(pool, res, next, async c => {
    const precio = await tarifa(c, String(b.producto));
    await c.execute(`INSERT INTO confecciones_registro(id_confeccionista,id_producto,cantidad,precio_unitario,fecha,origen,observaciones,registrado_por)
      VALUES(?,?,?,?,${dia ? '?' : HOY_SQL},?,?,?)`,
      [quien, String(b.producto), Number(b.cantidad), precio, ...(dia ? [dia] : []), origen, obs, req.usuario.sub]);
    return [201, { ok: true }];
  });
});

router.get('/registros', ver, async (req, res, next) => {
  const quien = persona(req); const r = rango(req);
  if (!r) return res.status(400).json({ error: 'Fechas no válidas.' });
  try {
    const [rows] = await pool.execute(`SELECT r.id_registro id, r.id_confeccionista, u.nombre_completo confeccionista,
      DATE_FORMAT(r.fecha,'%Y-%m-%d') fecha, r.origen, r.id_producto, cp.nombre producto, r.cantidad,
      CAST(r.precio_unitario AS CHAR) precio, CAST(r.cantidad*r.precio_unitario AS CHAR) subtotal,
      CAST(COALESCE(p.numero_operativo,p.origen_id,p.id_pedido) AS CHAR) pedido, r.observaciones,
      IF(r.origen='administradora','Control',IF(r.id_pago IS NULL,'Pendiente','Pagado')) estado
      FROM confecciones_registro r JOIN usuarios u ON u.id_usuario=r.id_confeccionista
      JOIN catalogo_productos cp ON cp.id_producto=r.id_producto
      LEFT JOIN pedidos_producto p ON p.id_pedido=r.id_pedido
      WHERE r.fecha BETWEEN ? AND ? ${quien ? 'AND r.id_confeccionista=?' : ''}
      ORDER BY r.fecha DESC, r.id_registro DESC LIMIT 1000`, [r.desde, r.hasta, ...(quien ? [quien] : [])]);
    res.json(rows);
  } catch (e) { next(e); }
});

// Solo se borra lo que aún no se ha pagado. La confeccionista solo borra lo suyo.
router.delete('/registros/:registro', ver, (req, res, next) => {
  if (!id(req.params.registro)) return res.status(400).json({ error: 'Registro no válido.' });
  return trans(pool, res, next, async c => {
    const [[r]] = await c.execute('SELECT id_confeccionista, origen, id_pago, id_pedido FROM confecciones_registro WHERE id_registro=? FOR UPDATE', [req.params.registro]);
    assert(r, 404, 'No se encontró el registro.');
    assert(esGestor(req) || (String(r.id_confeccionista) === String(req.usuario.sub) && r.origen === 'confeccionista'), 403, 'Solo puedes borrar tus registros.');
    assert(!r.id_pago, 409, 'Ese trabajo ya fue pagado y no se puede borrar.');
    await c.execute('DELETE FROM confecciones_registro WHERE id_registro=?', [req.params.registro]);
    return [200, { ok: true }];
  });
});

// ---------- Cruce de cuentas ----------
// Compara, por día y producto, lo que anotó la confeccionista contra lo que anotó la administradora.
router.get('/cruce', ver, async (req, res, next) => {
  const quien = persona(req); const r = rango(req);
  if (!quien) return res.status(400).json({ error: 'Selecciona la confeccionista.' });
  if (!r) return res.status(400).json({ error: 'Fechas no válidas.' });
  try {
    const [rows] = await pool.execute(`SELECT DATE_FORMAT(r.fecha,'%Y-%m-%d') fecha, r.id_producto, cp.nombre producto,
      SUM(IF(r.origen='confeccionista',r.cantidad,0)) confeccionista,
      SUM(IF(r.origen='administradora',r.cantidad,0)) administradora,
      CAST(SUM(IF(r.origen='confeccionista' AND r.id_pago IS NULL,r.cantidad*r.precio_unitario,0)) AS CHAR) por_pagar
      FROM confecciones_registro r JOIN catalogo_productos cp ON cp.id_producto=r.id_producto
      WHERE r.id_confeccionista=? AND r.fecha BETWEEN ? AND ?
      GROUP BY r.fecha, r.id_producto, cp.nombre ORDER BY r.fecha, cp.nombre`, [quien, r.desde, r.hasta]);
    const filas = rows.map(x => ({ ...x, confeccionista: Number(x.confeccionista), administradora: Number(x.administradora),
      diferencia: Number(x.confeccionista) - Number(x.administradora) }));
    const totalPagar = filas.reduce((s, x) => s + (money(x.por_pagar) ?? 0n), 0n);
    res.json({ filas, diferencias: filas.filter(x => x.diferencia !== 0).length, total_por_pagar: decimal(totalPagar) });
  } catch (e) { next(e); }
});

// ---------- Pagos ----------
// Paga todo lo pendiente que registró la confeccionista en el rango, con la forma de pago elegida.
router.post('/pagos', gestionar, (req, res, next) => {
  const b = req.body || {}; const obs = nota(b.observaciones);
  if (!id(String(b.confeccionista ?? '')) || !fecha(b.desde) || !fecha(b.hasta) || b.desde > b.hasta || !id(String(b.metodo ?? '')) || obs === undefined) {
    return res.status(400).json({ error: 'Revisa la confeccionista, las fechas y la forma de pago.' });
  }
  return trans(pool, res, next, async c => {
    const [[t]] = await c.execute('SELECT id_tipo_pago FROM tipo_pago WHERE id_tipo_pago=?', [String(b.metodo)]);
    assert(t, 400, 'Selecciona una forma de pago válida.');
    const [regs] = await c.execute(`SELECT id_registro, cantidad, CAST(cantidad*precio_unitario AS CHAR) subtotal
      FROM confecciones_registro WHERE id_confeccionista=? AND origen='confeccionista' AND id_pago IS NULL
      AND fecha BETWEEN ? AND ? FOR UPDATE`, [String(b.confeccionista), b.desde, b.hasta]);
    assert(regs.length, 409, 'No hay trabajos pendientes por pagar en esas fechas.');
    const total = regs.reduce((s, x) => s + money(x.subtotal), 0n);
    const cantidad = regs.reduce((s, x) => s + Number(x.cantidad), 0);
    const [ins] = await c.execute(`INSERT INTO confecciones_pagos(id_confeccionista,desde,hasta,cantidad,total,id_tipo_pago,fecha_pago,observaciones,pagado_por)
      VALUES(?,?,?,?,?,?,${HOY_SQL},?,?)`, [String(b.confeccionista), b.desde, b.hasta, cantidad, decimal(total), String(b.metodo), obs, req.usuario.sub]);
    await c.query('UPDATE confecciones_registro SET id_pago=? WHERE id_registro IN (?)', [ins.insertId, regs.map(x => x.id_registro)]);
    return [201, { id: ins.insertId, cantidad, total: decimal(total) }];
  });
});

router.get('/pagos', ver, async (req, res, next) => {
  const quien = persona(req);
  try {
    const [rows] = await pool.execute(`SELECT cp.id_pago id, u.nombre_completo confeccionista,
      DATE_FORMAT(cp.desde,'%Y-%m-%d') desde, DATE_FORMAT(cp.hasta,'%Y-%m-%d') hasta, cp.cantidad,
      CAST(cp.total AS CHAR) total, tp.tipo_pago forma_pago, DATE_FORMAT(cp.fecha_pago,'%Y-%m-%d') fecha_pago, cp.observaciones
      FROM confecciones_pagos cp JOIN usuarios u ON u.id_usuario=cp.id_confeccionista
      JOIN tipo_pago tp ON tp.id_tipo_pago=cp.id_tipo_pago
      ${quien ? 'WHERE cp.id_confeccionista=?' : ''} ORDER BY cp.fecha_pago DESC, cp.id_pago DESC LIMIT 200`, quien ? [quien] : []);
    res.json(rows);
  } catch (e) { next(e); }
});

// ---------- Resumen para la pantalla de la confeccionista ----------
router.get('/resumen', ver, async (req, res, next) => {
  const quien = persona(req);
  if (!quien) return res.status(400).json({ error: 'Selecciona la confeccionista.' });
  try {
    const [[s]] = await pool.execute(`SELECT
      COALESCE(SUM(IF(fecha >= ${HOY_SQL} - INTERVAL WEEKDAY(${HOY_SQL}) DAY, cantidad, 0)),0) semana,
      COALESCE(SUM(IF(id_pago IS NULL, cantidad, 0)),0) pendientes,
      CAST(COALESCE(SUM(IF(id_pago IS NULL, cantidad*precio_unitario, 0)),0) AS CHAR) por_cobrar
      FROM confecciones_registro WHERE id_confeccionista=? AND origen='confeccionista'`, [quien]);
    res.json({ semana: Number(s.semana), pendientes: Number(s.pendientes), por_cobrar: s.por_cobrar });
  } catch (e) { next(e); }
});

module.exports = router;
