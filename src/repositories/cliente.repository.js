const pool = require('../config/db');
const {desplazamiento,metadatos,comoLike} = require('../utils/paginacion');

const CAMPOS = 'id_cliente, nombre_completo, cedula, correo, telefono, direccion, ' +
  'CAST(UNIX_TIMESTAMP(modificado_en) * 1000000 AS UNSIGNED) AS modificacion_us';

async function findAll() {
  const [rows] = await pool.query(`SELECT ${CAMPOS} FROM clientes ORDER BY modificado_en DESC, id_cliente DESC`);
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query(`SELECT ${CAMPOS} FROM clientes WHERE id_cliente = ?`, [id]);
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
    `INSERT INTO clientes (nombre_completo, cedula, correo, telefono, direccion, modificado_en)
     VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP(6))`,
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

async function consultarPagina(solicitud, q, accesoCompleto) {
  const campos = accesoCompleto ? ['nombre_completo','cedula','telefono','correo'] : ['nombre_completo','cedula','telefono'];
  const where=q?'WHERE '+campos.map(x=>"CONVERT("+x+" USING utf8mb4) COLLATE utf8mb4_unicode_ci LIKE ? ESCAPE '='").join(' OR '):'';
  const args=q?campos.map(()=>comoLike(q)):[];
  const [[r]]=await pool.query('SELECT COUNT(*) total FROM clientes '+where,args);
  const total=Number(r.total);
  const [items]=await pool.query(`SELECT ${CAMPOS} FROM clientes ${where} ORDER BY modificado_en DESC,id_cliente DESC LIMIT ? OFFSET ?`,
    [...args,solicitud.porPagina,desplazamiento(total,solicitud)]);
  return {items,paginacion:metadatos(total,solicitud,items.length)};
}
module.exports = { consultarPagina, findAll, findById, findByCedulaOTelefono, create, update, remove };
