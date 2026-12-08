const pool = require('../config/db');
const { efectivos } = require('../services/permisos');
const { esSuper, ADMIN_OPERATIVO_DB, ADMIN_OPERATIVO, nombrePublico, nombreReservado } = require('../services/tipos-rol');
const bad = message => Object.assign(new Error(message), { status: 400 });
const SELECT = 'SELECT r.id_rol, r.nombre_rol, p.permisos FROM roles r LEFT JOIN rol_permisos p ON r.id_rol = p.id_rol';
const dto = r => r && ({ id_rol: r.id_rol, nombre_rol: nombrePublico(r.nombre_rol),
  permisos: efectivos(r.nombre_rol, r.permisos), protegido: esSuper(r.nombre_rol) });

async function findAll() {
  const [rows] = await pool.query(SELECT + ' ORDER BY r.id_rol');
  return rows.map(dto);
}
async function findById(id, db = pool) {
  const [rows] = await db.query(SELECT + ' WHERE r.id_rol = ?', [id]);
  return dto(rows[0]);
}
async function save({ id, nombre, permisos }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    if (id != null) {
      const [[row]] = await conn.query('SELECT nombre_rol FROM roles WHERE id_rol = ? FOR UPDATE', [id]);
      if (!row) throw Object.assign(new Error('Rol no encontrado.'), { status: 404 });
      if (esSuper(row.nombre_rol)) {
        throw Object.assign(new Error('El rol Superadministrador es del sistema y no se puede modificar.'), { status: 400 });
      }
      // Mantiene el perfil base para el valor sugerido de las nuevas cuentas.
      if (row.nombre_rol === 'Empleado' && nombre !== 'Empleado') {
        throw Object.assign(new Error('Puedes cambiar los permisos de Empleado, no su nombre.'), { status: 400 });
      }
      if (row.nombre_rol === ADMIN_OPERATIVO_DB) {
        if (nombre !== ADMIN_OPERATIVO) throw bad('Puedes modificar los permisos de Administrador, no su nombre.');
      } else {
        if (nombreReservado(nombre)) throw bad('Este nombre de rol está reservado.');
        await conn.query('UPDATE roles SET nombre_rol = ? WHERE id_rol = ?', [nombre, id]);
      }
    } else {
      if (nombreReservado(nombre)) throw bad('Este nombre de rol está reservado.');
      const [res] = await conn.query('INSERT INTO roles (nombre_rol) VALUES (?)', [nombre]);
      id = res.insertId;
    }
    await conn.query('INSERT INTO rol_permisos (id_rol, permisos) VALUES (?, ?) ON DUPLICATE KEY UPDATE permisos = VALUES(permisos)',
      [id, JSON.stringify(permisos)]);
    const role = await findById(id, conn);
    await conn.commit();
    return role;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally { conn.release(); }
}
module.exports = { findAll, findById, save };
