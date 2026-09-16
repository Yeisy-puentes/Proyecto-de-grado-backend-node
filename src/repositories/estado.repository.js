const pool = require('../config/db');

async function findAll() {
  const [rows] = await pool.query('SELECT * FROM estados ORDER BY orden');
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query('SELECT * FROM estados WHERE id_estado = ?', [id]);
  return rows[0];
}

async function findByNombre(nombre) {
  const [rows] = await pool.query('SELECT * FROM estados WHERE nombre_estado = ?', [nombre]);
  return rows[0];
}

module.exports = { findAll, findById, findByNombre };
