-- No modifica la tabla de clientes ni sus identificadores.
CREATE TABLE IF NOT EXISTS operaciones_creacion_cliente (
  usuario BIGINT NOT NULL,
  operacion CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  huella CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  cliente INT NULL,
  PRIMARY KEY (usuario, operacion)
) ENGINE=InnoDB;
