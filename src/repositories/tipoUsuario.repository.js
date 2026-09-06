const pool = require('../config/db');

async function findAll() {
  const [rows] = await pool.query('SELECT * FROM tipo_usuario ORDER BY id_tipo_usuario');
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query('SELECT * FROM tipo_usuario WHERE id_tipo_usuario = ?', [id]);
  return rows[0];
}

async function create({ tipo_usuario }) {
  const [result] = await pool.query('INSERT INTO tipo_usuario (tipo_usuario) VALUES (?)', [tipo_usuario]);
  return findById(result.insertId);
}

async function update(id, { tipo_usuario }) {
  await pool.query('UPDATE tipo_usuario SET tipo_usuario = ? WHERE id_tipo_usuario = ?', [tipo_usuario, id]);
  return findById(id);
}

async function remove(id) {
  const [result] = await pool.query('DELETE FROM tipo_usuario WHERE id_tipo_usuario = ?', [id]);
  return result.affectedRows > 0;
}

module.exports = { findAll, findById, create, update, remove };
