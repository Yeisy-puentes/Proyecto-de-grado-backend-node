const errorHandler = (err, req, res, next) => {
  console.error(err);

  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'El registro ya existe (dato duplicado).' });
  }
  if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({ error: 'Referencia inválida a otro registro.' });
  }

  const status = err.status || 500;
  const mensaje = err.status ? err.message : 'Error interno del servidor';
  res.status(status).json({ error: mensaje });
};

module.exports = errorHandler;
