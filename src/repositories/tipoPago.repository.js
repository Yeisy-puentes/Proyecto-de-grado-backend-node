const pool = require('../config/db');

async function findAll() {
  const [rows] = await pool.query('SELECT * FROM tipo_pago ORDER BY id_tipo_pago');
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query('SELECT * FROM tipo_pago WHERE id_tipo_pago = ?', [id]);
  return rows[0];
}

async function create({ tipo_pago }) {
  const [result] = await pool.query('INSERT INTO tipo_pago (tipo_pago) VALUES (?)', [tipo_pago]);
  return findById(result.insertId);
}

async function update(id, { tipo_pago }) {
  await pool.query('UPDATE tipo_pago SET tipo_pago = ? WHERE id_tipo_pago = ?', [tipo_pago, id]);
  return findById(id);
}

async function remove(id) {
  const [result] = await pool.query('DELETE FROM tipo_pago WHERE id_tipo_pago = ?', [id]);
  return result.affectedRows > 0;
}

module.exports = { findAll, findById, create, update, remove };
