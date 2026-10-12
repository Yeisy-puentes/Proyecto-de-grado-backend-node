const pool = require('../config/db');

/** Guarda un enlace nuevo (solo el hash del token) que vence en `minutos`. */
async function create(idUsuario, tokenHash, minutos) {
  await pool.query(
    `INSERT INTO recuperaciones_contrasena (id_usuario, token_hash, expira_en)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))`,
    [idUsuario, tokenHash, minutos]
  );
}

/** ¿Se pidió un enlace para este usuario hace menos de `segundos`? (evita enviar correos en ráfaga) */
async function existeReciente(idUsuario, segundos) {
  const [rows] = await pool.query(
    `SELECT 1 FROM recuperaciones_contrasena
     WHERE id_usuario = ? AND creado_en > DATE_SUB(NOW(), INTERVAL ? SECOND)
     LIMIT 1`,
    [idUsuario, segundos]
  );
  return rows.length > 0;
}

/** Enlace válido: no usado y sin vencer. Devuelve también el usuario dueño. */
async function findVigente(tokenHash) {
  const [rows] = await pool.query(
    `SELECT r.id_recuperacion, r.id_usuario, u.activo
     FROM recuperaciones_contrasena r
     JOIN usuarios u ON u.id_usuario = r.id_usuario
     WHERE r.token_hash = ? AND r.usado_en IS NULL AND r.expira_en > NOW()`,
    [tokenHash]
  );
  return rows[0];
}

/** Marca como usados todos los enlaces pendientes del usuario. */
async function invalidarPendientes(idUsuario, conn = pool) {
  await conn.query(
    'UPDATE recuperaciones_contrasena SET usado_en = NOW() WHERE id_usuario = ? AND usado_en IS NULL',
    [idUsuario]
  );
}

module.exports = { create, existeReciente, findVigente, invalidarPendientes };
