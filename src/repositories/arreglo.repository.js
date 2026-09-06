const pool = require('../config/db');

async function findAll() {
  const [rows] = await pool.query(
    `SELECT a.*, p.nombre_completo, p.cedula
     FROM arreglo a
     JOIN persona p ON p.id_persona = a.id_persona
     ORDER BY a.id_arreglo`
  );
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query(
    `SELECT a.*, p.nombre_completo, p.cedula
     FROM arreglo a
     JOIN persona p ON p.id_persona = a.id_persona
     WHERE a.id_arreglo = ?`,
    [id]
  );
  return rows[0];
}

async function create({ tipo_arreglo, descripcion, fecha_ingreso, fecha_entrega, estado, valor, id_persona }) {
  const [result] = await pool.query(
    `INSERT INTO arreglo (tipo_arreglo, descripcion, fecha_ingreso, fecha_entrega, estado, valor, id_persona)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [tipo_arreglo, descripcion, fecha_ingreso, fecha_entrega, estado, valor, id_persona]
  );
  return findById(result.insertId);
}

async function update(id, { tipo_arreglo, descripcion, fecha_ingreso, fecha_entrega, estado, valor, id_persona }) {
  await pool.query(
    `UPDATE arreglo
     SET tipo_arreglo = ?, descripcion = ?, fecha_ingreso = ?, fecha_entrega = ?, estado = ?, valor = ?, id_persona = ?
     WHERE id_arreglo = ?`,
    [tipo_arreglo, descripcion, fecha_ingreso, fecha_entrega, estado, valor, id_persona, id]
  );
  return findById(id);
}

async function remove(id) {
  const [result] = await pool.query('DELETE FROM arreglo WHERE id_arreglo = ?', [id]);
  return result.affectedRows > 0;
}

module.exports = { findAll, findById, create, update, remove };
