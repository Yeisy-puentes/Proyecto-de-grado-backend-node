const pool = require('../config/db');

async function findAll() {
  const [rows] = await pool.query(
    `SELECT p.*, t.tipo_usuario
     FROM persona p
     JOIN tipo_usuario t ON t.id_tipo_usuario = p.id_tipo_usuario
     ORDER BY p.id_persona`
  );
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query(
    `SELECT p.*, t.tipo_usuario
     FROM persona p
     JOIN tipo_usuario t ON t.id_tipo_usuario = p.id_tipo_usuario
     WHERE p.id_persona = ?`,
    [id]
  );
  return rows[0];
}

async function create({ nombre_completo, cedula, correo, telefono, direccion, id_tipo_usuario }) {
  const [result] = await pool.query(
    `INSERT INTO persona (nombre_completo, cedula, correo, telefono, direccion, id_tipo_usuario)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [nombre_completo, cedula, correo, telefono, direccion, id_tipo_usuario]
  );
  return findById(result.insertId);
}

async function update(id, { nombre_completo, cedula, correo, telefono, direccion, id_tipo_usuario }) {
  await pool.query(
    `UPDATE persona
     SET nombre_completo = ?, cedula = ?, correo = ?, telefono = ?, direccion = ?, id_tipo_usuario = ?
     WHERE id_persona = ?`,
    [nombre_completo, cedula, correo, telefono, direccion, id_tipo_usuario, id]
  );
  return findById(id);
}

async function remove(id) {
  const [result] = await pool.query('DELETE FROM persona WHERE id_persona = ?', [id]);
  return result.affectedRows > 0;
}

module.exports = { findAll, findById, create, update, remove };
