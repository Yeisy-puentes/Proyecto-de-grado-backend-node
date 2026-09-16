const pool = require('../config/db');

async function findAll() {
  const [rows] = await pool.query('SELECT * FROM roles ORDER BY id_rol');
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query('SELECT * FROM roles WHERE id_rol = ?', [id]);
  return rows[0];
}

module.exports = { findAll, findById };
