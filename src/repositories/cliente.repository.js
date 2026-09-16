const pool = require('../config/db');

async function findAll() {
  const [rows] = await pool.query('SELECT * FROM clientes ORDER BY id_cliente');
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query('SELECT * FROM clientes WHERE id_cliente = ?', [id]);
  return rows[0];
}

async function findByCedulaOTelefono(texto) {
  const [rows] = await pool.query(
    `SELECT * FROM clientes
     WHERE cedula LIKE ? OR telefono LIKE ? OR nombre_completo LIKE ?
     ORDER BY nombre_completo
     LIMIT 10`,
    [`%${texto}%`, `%${texto}%`, `%${texto}%`]
  );
  return rows;
}

async function create({ nombre_completo, cedula, correo, telefono, direccion }) {
  const [result] = await pool.query(
    `INSERT INTO clientes (nombre_completo, cedula, correo, telefono, direccion)
     VALUES (?, ?, ?, ?, ?)`,
    [nombre_completo, cedula, correo, telefono, direccion]
  );
  return findById(result.insertId);
}

async function update(id, { nombre_completo, cedula, correo, telefono, direccion }) {
  await pool.query(
    `UPDATE clientes
     SET nombre_completo = ?, cedula = ?, correo = ?, telefono = ?, direccion = ?
     WHERE id_cliente = ?`,
    [nombre_completo, cedula, correo, telefono, direccion, id]
  );
  return findById(id);
}

async function remove(id) {
  const [result] = await pool.query('DELETE FROM clientes WHERE id_cliente = ?', [id]);
  return result.affectedRows > 0;
}

module.exports = { findAll, findById, findByCedulaOTelefono, create, update, remove };
