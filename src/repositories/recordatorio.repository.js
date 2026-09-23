const pool = require('../config/db');

const SELECT_BASE = `
  SELECT r.id_recordatorio, r.titulo, r.descripcion, r.fecha, r.hora, r.color,
         r.id_usuario, u.nombre_completo AS usuario_nombre, r.creado_en
  FROM recordatorios r
  LEFT JOIN usuarios u ON u.id_usuario = r.id_usuario
`;

async function findAll({ desde, hasta } = {}) {
  const condiciones = [];
  const params = [];
  if (desde) {
    condiciones.push('r.fecha >= ?');
    params.push(desde);
  }
  if (hasta) {
    condiciones.push('r.fecha <= ?');
    params.push(hasta);
  }
  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const [rows] = await pool.query(`${SELECT_BASE} ${where} ORDER BY r.fecha, r.hora`, params);
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query(`${SELECT_BASE} WHERE r.id_recordatorio = ?`, [id]);
  return rows[0];
}

async function create({ titulo, descripcion, fecha, hora, color, id_usuario }) {
  const [result] = await pool.query(
    `INSERT INTO recordatorios (titulo, descripcion, fecha, hora, color, id_usuario)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [titulo, descripcion, fecha, hora, color, id_usuario]
  );
  return findById(result.insertId);
}

async function update(id, { titulo, descripcion, fecha, hora, color }) {
  await pool.query(
    `UPDATE recordatorios
     SET titulo = ?, descripcion = ?, fecha = ?, hora = ?, color = ?
     WHERE id_recordatorio = ?`,
    [titulo, descripcion, fecha, hora, color, id]
  );
  return findById(id);
}

async function remove(id) {
  const [result] = await pool.query('DELETE FROM recordatorios WHERE id_recordatorio = ?', [id]);
  return result.affectedRows > 0;
}

module.exports = { findAll, findById, create, update, remove };
