const errorHandler = (err, req, res, next) => {
  console.error(err);

  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'El registro ya existe (dato duplicado).' });
  }
  if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({ error: 'Referencia inválida a otro registro.' });
  }

  res.status(err.status || 500).json({ error: err.message || 'Error interno del servidor' });
};

module.exports = errorHandler;
