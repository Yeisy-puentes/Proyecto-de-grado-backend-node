const pool = require('../config/db');

const SELECT_BASE = `
  SELECT u.id_usuario, u.nombre_completo, u.correo, u.id_rol, u.activo, r.nombre_rol
  FROM usuarios u
  JOIN roles r ON r.id_rol = u.id_rol
`;

async function findAll() {
  const [rows] = await pool.query(`${SELECT_BASE} ORDER BY u.id_usuario`);
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query(`${SELECT_BASE} WHERE u.id_usuario = ?`, [id]);
  return rows[0];
}

async function findByCorreoConPassword(correo) {
  const [rows] = await pool.query(
    `SELECT u.*, r.nombre_rol
     FROM usuarios u
     JOIN roles r ON r.id_rol = u.id_rol
     WHERE u.correo = ?`,
    [correo]
  );
  return rows[0];
}

async function create({ nombre_completo, correo, contrasena_hash, id_rol, activo = 1 }) {
  const [result] = await pool.query(
    `INSERT INTO usuarios (nombre_completo, correo, contrasena, id_rol, activo)
     VALUES (?, ?, ?, ?, ?)`,
    [nombre_completo, correo, contrasena_hash, id_rol, activo]
  );
  return findById(result.insertId);
}

async function update(id, { nombre_completo, correo, id_rol, activo }) {
  await pool.query(
    `UPDATE usuarios SET nombre_completo = ?, correo = ?, id_rol = ?, activo = ?
     WHERE id_usuario = ?`,
    [nombre_completo, correo, id_rol, activo, id]
  );
  return findById(id);
}

async function updatePassword(id, contrasena_hash) {
  await pool.query('UPDATE usuarios SET contrasena = ? WHERE id_usuario = ?', [contrasena_hash, id]);
  return findById(id);
}

async function remove(id) {
  const [result] = await pool.query('DELETE FROM usuarios WHERE id_usuario = ?', [id]);
  return result.affectedRows > 0;
}

async function countAdminsActivos(excludeId = null) {
  const params = ['Administrador'];
  let sql = `
    SELECT COUNT(*) AS total
    FROM usuarios u
    JOIN roles r ON r.id_rol = u.id_rol
    WHERE r.nombre_rol = ? AND u.activo = 1
  `;
  if (excludeId) {
    sql += ' AND u.id_usuario <> ?';
    params.push(excludeId);
  }
  const [rows] = await pool.query(sql, params);
  return rows[0].total;
}

module.exports = {
  findAll,
  findById,
  findByCorreoConPassword,
  create,
  update,
  updatePassword,
  remove,
  countAdminsActivos,
};
