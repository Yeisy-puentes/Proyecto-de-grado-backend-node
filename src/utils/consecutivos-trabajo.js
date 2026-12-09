// Llamar dentro de la misma transacción que guarda el arreglo o pedido.
async function siguienteNumeroTrabajo(conn, tipo) {
  const [r] = await conn.execute(
    'UPDATE consecutivos_trabajo SET ultimo=ultimo+1 WHERE tipo=?', [tipo]
  );
  if (r.affectedRows !== 1) throw new Error('Falta inicializar el consecutivo de ' + tipo);
  const [[fila]] = await conn.execute(
    'SELECT CAST(ultimo AS CHAR) numero FROM consecutivos_trabajo WHERE tipo=?', [tipo]
  );
  return fila.numero;
}

module.exports = { siguienteNumeroTrabajo };
