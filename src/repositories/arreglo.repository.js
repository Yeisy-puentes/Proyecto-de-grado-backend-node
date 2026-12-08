const pool = require('../config/db');
const { siguienteNumeroTrabajo } = require('../utils/consecutivos-trabajo');

const SELECT_BASE = `
  SELECT
    a.id_arreglo, a.descripcion, a.fecha_ingreso, a.hora_ingreso, a.fecha_entrega, a.hora_entrega, a.valor,
    a.id_cliente, a.id_estado, a.id_usuario, CAST(COALESCE(a.numero_operativo, a.referencia_anterior, a.id_arreglo) AS CHAR) AS numero_visible, a.fecha_real_entrega,
    IF(LOWER(a.estado_anterior)='archivado' AND e.nombre_estado='Entregado', 'Archivado', NULL) estado_visible,
    p.nombre_completo, p.cedula, p.correo, p.telefono,
    e.nombre_estado, e.orden AS estado_orden,
    u.nombre_completo AS usuario_nombre,
    COALESCE(pg.pagado, 0) AS pagado,
    IF(a.saldo_verificable AND a.valor>=COALESCE(pg.pagado,0), a.valor - COALESCE(pg.pagado,0), NULL) AS saldo_pendiente
  FROM arreglos a
  JOIN clientes p ON p.id_cliente = a.id_cliente
  JOIN estados e ON e.id_estado = a.id_estado
  LEFT JOIN usuarios u ON u.id_usuario = a.id_usuario
  LEFT JOIN (
    SELECT id_arreglo, SUM(monto) AS pagado FROM pagos GROUP BY id_arreglo
  ) pg ON pg.id_arreglo = a.id_arreglo
`;

function buildFiltros({ id_estado, id_cliente, fecha_entrega, q, activos=false }) {
  const condiciones = [];
  const params = [];
  if(activos)condiciones.push("e.nombre_estado IN ('Pendiente','En Proceso','Listo')");

  if (id_estado) {
    condiciones.push('a.id_estado = ?');
    params.push(id_estado);
  }
  if (id_cliente) {
    condiciones.push('a.id_cliente = ?');
    params.push(id_cliente);
  }
  if (fecha_entrega) {
    condiciones.push('a.fecha_entrega = ?');
    params.push(fecha_entrega);
  }
  if (q) {
    condiciones.push('(p.nombre_completo LIKE ? OR p.cedula LIKE ? OR a.descripcion LIKE ? OR a.id_arreglo LIKE ? OR COALESCE(a.numero_operativo, a.referencia_anterior, a.id_arreglo) LIKE ?)');
    params.push(...Array(5).fill('%'+q+'%'));
  }

  return {
    where: condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '',
    params,
  };
}

async function findAll(filtros = {}) {
  const { where, params } = buildFiltros(filtros);
  const [rows] = await pool.query(
    `${SELECT_BASE} ${where} ORDER BY a.fecha_ingreso DESC, COALESCE(a.numero_operativo, a.referencia_anterior, a.id_arreglo) DESC, a.id_arreglo DESC`,
    params
  );
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query(`${SELECT_BASE} WHERE a.id_arreglo = ?`, [id]);
  return rows[0];
}

/** Inserta y devuelve el id. `conn` permite usarlo dentro de una transacción. */
async function insert({ descripcion, fecha_ingreso, hora_ingreso, fecha_entrega, hora_entrega, valor, id_cliente, id_estado, id_usuario }, conn) {
  const numero = await siguienteNumeroTrabajo(conn, 'arreglo');
  const [result] = await conn.query(
    `INSERT INTO arreglos (descripcion, fecha_ingreso, hora_ingreso, fecha_entrega, hora_entrega, valor, id_cliente, id_estado, id_usuario, numero_operativo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [descripcion, fecha_ingreso, hora_ingreso, fecha_entrega, hora_entrega, valor, id_cliente, id_estado, id_usuario, numero]
  );
  return result.insertId;
}

async function create(data) {
  const conn = await pool.getConnection();
  let id;
  try {
    await conn.beginTransaction();
    id = await insert(data, conn);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
  return findById(id);
}

async function update(id, { descripcion, fecha_ingreso, hora_ingreso, fecha_entrega, hora_entrega, valor, id_cliente, id_estado, id_usuario, nombre_estado }) {
  await pool.query(
    `UPDATE arreglos
     SET fecha_real_entrega = IF(id_estado<>? AND ?='Entregado',DATE(CONVERT_TZ(UTC_TIMESTAMP(),'+00:00','-05:00')),fecha_real_entrega),
         hora_real_entrega = IF(id_estado<>? AND ?='Entregado',TIME(CONVERT_TZ(UTC_TIMESTAMP(),'+00:00','-05:00')),hora_real_entrega),
         descripcion = ?, fecha_ingreso = ?, hora_ingreso = ?, fecha_entrega = ?, hora_entrega = ?, valor = ?,
         id_cliente = ?, id_estado = ?, id_usuario = ?
     WHERE id_arreglo = ? AND id_estado NOT IN (SELECT id_estado FROM estados WHERE nombre_estado='Dado de baja')`,
    [id_estado, nombre_estado, id_estado, nombre_estado, descripcion, fecha_ingreso, hora_ingreso, fecha_entrega, hora_entrega, valor, id_cliente, id_estado, id_usuario, id]
  );
  return findById(id);
}

async function remove(id) {
  const [result] = await pool.query("DELETE FROM arreglos WHERE id_arreglo = ? AND id_estado NOT IN (SELECT id_estado FROM estados WHERE nombre_estado='Dado de baja')", [id]);
  return result.affectedRows > 0;
}

module.exports = { insert, findAll, findById, create, update, remove };
