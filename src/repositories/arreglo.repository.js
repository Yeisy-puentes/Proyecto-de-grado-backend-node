const pool = require('../config/db');

const SELECT_BASE = `
  SELECT
    a.id_arreglo, a.descripcion, a.fecha_ingreso, a.hora_ingreso, a.fecha_entrega, a.hora_entrega, a.valor,
    a.id_cliente, a.id_estado, a.id_usuario,
    p.nombre_completo, p.cedula, p.correo, p.telefono,
    e.nombre_estado, e.orden AS estado_orden,
    u.nombre_completo AS usuario_nombre,
    COALESCE(pg.pagado, 0) AS pagado,
    (a.valor - COALESCE(pg.pagado, 0)) AS saldo_pendiente
  FROM arreglos a
  JOIN clientes p ON p.id_cliente = a.id_cliente
  JOIN estados e ON e.id_estado = a.id_estado
  LEFT JOIN usuarios u ON u.id_usuario = a.id_usuario
  LEFT JOIN (
    SELECT id_arreglo, SUM(monto) AS pagado FROM pagos GROUP BY id_arreglo
  ) pg ON pg.id_arreglo = a.id_arreglo
`;

function buildFiltros({ id_estado, id_cliente, fecha_entrega, q }) {
  const condiciones = [];
  const params = [];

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
    condiciones.push('(p.nombre_completo LIKE ? OR p.cedula LIKE ? OR a.descripcion LIKE ? OR a.id_arreglo LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }

  return {
    where: condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '',
    params,
  };
}

async function findAll(filtros = {}) {
  const { where, params } = buildFiltros(filtros);
  const [rows] = await pool.query(
    `${SELECT_BASE} ${where} ORDER BY a.id_arreglo DESC`,
    params
  );
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query(`${SELECT_BASE} WHERE a.id_arreglo = ?`, [id]);
  return rows[0];
}

/** Inserta y devuelve el id. `conn` permite usarlo dentro de una transacción. */
async function insert({ descripcion, fecha_ingreso, hora_ingreso, fecha_entrega, hora_entrega, valor, id_cliente, id_estado, id_usuario }, conn = pool) {
  const [result] = await conn.query(
    `INSERT INTO arreglos (descripcion, fecha_ingreso, hora_ingreso, fecha_entrega, hora_entrega, valor, id_cliente, id_estado, id_usuario)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [descripcion, fecha_ingreso, hora_ingreso, fecha_entrega, hora_entrega, valor, id_cliente, id_estado, id_usuario]
  );
  return result.insertId;
}

async function create(data) {
  return findById(await insert(data));
}

async function update(id, { descripcion, fecha_ingreso, hora_ingreso, fecha_entrega, hora_entrega, valor, id_cliente, id_estado, id_usuario }) {
  await pool.query(
    `UPDATE arreglos
     SET descripcion = ?, fecha_ingreso = ?, hora_ingreso = ?, fecha_entrega = ?, hora_entrega = ?, valor = ?,
         id_cliente = ?, id_estado = ?, id_usuario = ?
     WHERE id_arreglo = ?`,
    [descripcion, fecha_ingreso, hora_ingreso, fecha_entrega, hora_entrega, valor, id_cliente, id_estado, id_usuario, id]
  );
  return findById(id);
}

async function remove(id) {
  const [result] = await pool.query('DELETE FROM arreglos WHERE id_arreglo = ?', [id]);
  return result.affectedRows > 0;
}

module.exports = { insert, findAll, findById, create, update, remove };
