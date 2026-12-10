CREATE TABLE IF NOT EXISTS operaciones_offline (
  usuario VARCHAR(64) NOT NULL,
  operacion CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  huella CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  resultado JSON NULL,
  PRIMARY KEY (usuario, operacion)
) ENGINE=InnoDB;
