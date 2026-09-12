const pool = require('../config/db');

async function findAll() {
  const [rows] = await pool.query(
    `SELECT pg.*, tp.tipo_pago
     FROM pagos pg
     JOIN tipo_pago tp ON tp.id_tipo_pago = pg.id_tipo_pago
     ORDER BY pg.id_pago`
  );
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query(
    `SELECT pg.*, tp.tipo_pago
     FROM pagos pg
     JOIN tipo_pago tp ON tp.id_tipo_pago = pg.id_tipo_pago
     WHERE pg.id_pago = ?`,
    [id]
  );
  return rows[0];
}

async function findByArreglo(idArreglo) {
  const [rows] = await pool.query(
    `SELECT pg.*, tp.tipo_pago
     FROM pagos pg
     JOIN tipo_pago tp ON tp.id_tipo_pago = pg.id_tipo_pago
     WHERE pg.id_arreglo = ?
     ORDER BY pg.fecha_pago`,
    [idArreglo]
  );
  return rows;
}

async function create({ monto, fecha_pago, id_tipo_pago, id_arreglo }) {
  const [result] = await pool.query(
    `INSERT INTO pagos (monto, fecha_pago, id_tipo_pago, id_arreglo)
     VALUES (?, ?, ?, ?)`,
    [monto, fecha_pago, id_tipo_pago, id_arreglo]
  );
  return findById(result.insertId);
}

async function update(id, { monto, fecha_pago, id_tipo_pago, id_arreglo }) {
  await pool.query(
    `UPDATE pagos
     SET monto = ?, fecha_pago = ?, id_tipo_pago = ?, id_arreglo = ?
     WHERE id_pago = ?`,
    [monto, fecha_pago, id_tipo_pago, id_arreglo, id]
  );
  return findById(id);
}

async function remove(id) {
  const [result] = await pool.query('DELETE FROM pagos WHERE id_pago = ?', [id]);
  return result.affectedRows > 0;
}

async function sumPagosByArreglo(idArreglo) {
  const [rows] = await pool.query(
    'SELECT COALESCE(SUM(monto), 0) AS total FROM pagos WHERE id_arreglo = ?',
    [idArreglo]
  );
  return Number(rows[0].total);
}

module.exports = { findAll, findById, findByArreglo, create, update, remove, sumPagosByArreglo };
