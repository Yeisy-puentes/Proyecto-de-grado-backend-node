const pool = require('../config/db');
const {desplazamiento,metadatos,comoLike} = require('../utils/paginacion');

const CAMPOS = 'id_cliente, nombre_completo, cedula, correo, telefono, direccion, ' +
  'CAST(UNIX_TIMESTAMP(modificado_en) * 1000000 AS UNSIGNED) AS modificacion_us';

async function findAll() {
  const [rows] = await pool.query(`SELECT ${CAMPOS} FROM clientes ORDER BY modificado_en DESC, id_cliente DESC`);
  return rows;
}

async function findById(id, db=pool) {
  const [rows] = await db.query(`SELECT ${CAMPOS} FROM clientes WHERE id_cliente = ?`, [id]);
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

async function insert({ nombre_completo, cedula, correo, telefono, direccion },db=pool) {
  const [result] = await db.query(
    `INSERT INTO clientes (nombre_completo, cedula, correo, telefono, direccion, modificado_en)
     VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP(6))`,
    [nombre_completo, cedula, correo, telefono, direccion]
  );
  return result.insertId;
}
async function create(data) {
  return findById(await insert(data));
}
async function crearUnaVez(data,{usuario,operacion,huella}){
  const conn=await pool.getConnection();
  try{
    await conn.beginTransaction();
    await conn.execute('INSERT INTO operaciones_creacion_cliente(usuario,operacion,huella) VALUES(?,?,?) ON DUPLICATE KEY UPDATE operacion=operacion',[usuario,operacion,huella]);
    const [[prev]]=await conn.execute('SELECT huella,cliente FROM operaciones_creacion_cliente WHERE usuario=? AND operacion=? FOR UPDATE',[usuario,operacion]);
    if(prev.huella!==huella)throw Object.assign(new Error('Esta operación ya se usó con datos diferentes.'),{status:409});
    const id=prev.cliente??await insert(data,conn);
    if(prev.cliente==null)await conn.execute('UPDATE operaciones_creacion_cliente SET cliente=? WHERE usuario=? AND operacion=?',[id,usuario,operacion]);
    const result=await findById(id,conn);
    if(!result)throw Object.assign(new Error('El cliente se registró y después fue eliminado. No se creará de nuevo.'),{status:409});
    await conn.commit();
    return result;
  }catch(e){await conn.rollback();throw e;}
  finally{conn.release();}
}

async function update(id, { nombre_completo, cedula, correo, telefono, direccion }, db=pool) {
  await db.query(
    `UPDATE clientes
     SET nombre_completo = ?, cedula = ?, correo = ?, telefono = ?, direccion = ?, modificado_en = CURRENT_TIMESTAMP(6)
     WHERE id_cliente = ?`,
    [nombre_completo, cedula, correo, telefono, direccion, id]
  );
  return findById(id,db);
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
module.exports = { consultarPagina, findAll, findById, findByCedulaOTelefono, create, crearUnaVez, update, remove };
