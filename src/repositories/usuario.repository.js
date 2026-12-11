const pool = require('../config/db');

const { SUPERADMIN_DB } = require('../services/tipos-rol');
const SELECT_BASE = `
  SELECT u.id_usuario, u.nombre_completo, u.correo, u.id_rol, u.activo, r.nombre_rol
  FROM usuarios u
  JOIN roles r ON r.id_rol = u.id_rol
`;

async function findAll() {
  const [rows] = await pool.query(`${SELECT_BASE} ORDER BY u.id_usuario`);
  return rows;
}

async function findById(id, db = pool) {
  const [rows] = await db.query(`${SELECT_BASE} WHERE u.id_usuario = ?`, [id]);
  return rows[0];
}

async function findByCorreoConPassword(correo) {
  const [rows] = await pool.query(
    `SELECT u.*, r.nombre_rol, p.permisos
     FROM usuarios u
     JOIN roles r ON r.id_rol = u.id_rol
     LEFT JOIN rol_permisos p ON p.id_rol = r.id_rol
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

async function update(id, { nombre_completo, correo, id_rol, activo }, db = pool) {
  await db.query(
    `UPDATE usuarios SET nombre_completo = ?, correo = ?, id_rol = ?, activo = ?
     WHERE id_usuario = ?`,
    [nombre_completo, correo, id_rol, activo, id]
  );
  return findById(id, db);
}

async function updatePassword(id, contrasena_hash) {
  await pool.query('UPDATE usuarios SET contrasena = ? WHERE id_usuario = ?', [contrasena_hash, id]);
  return findById(id);
}

async function remove(id, db = pool) {
  const [result] = await db.query('DELETE FROM usuarios WHERE id_usuario = ?', [id]);
  return result.affectedRows > 0;
}

async function countAdminsActivos(excludeId = null, db = pool) {
  const params = [SUPERADMIN_DB];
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
  const [rows] = await db.query(sql, params);
  return rows[0].total;
}

async function findSessionById(id, db = pool, lock = false) {
  const [rows] = await db.query(`
    SELECT u.id_usuario, u.nombre_completo, u.correo, u.id_rol, u.activo, r.nombre_rol, p.permisos
    FROM usuarios u JOIN roles r ON r.id_rol = u.id_rol
    LEFT JOIN rol_permisos p ON p.id_rol = r.id_rol
    WHERE u.id_usuario = ?${lock ? " FOR UPDATE" : ""}`, [id]);
  return rows[0];
}

async function serializeAdminChange(action) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('SELECT id_rol FROM roles WHERE nombre_rol = ? FOR UPDATE', [SUPERADMIN_DB]);
    const result = await action(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally { conn.release(); }
}

module.exports = {
  findSessionById, serializeAdminChange,
  findAll,
  findById,
  findByCorreoConPassword,
  create,
  update,
  updatePassword,
  remove,
  countAdminsActivos,
};
