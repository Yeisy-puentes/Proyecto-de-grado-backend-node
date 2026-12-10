-- Apply only to the target Interfajas database before enabling offline repair creation.
CREATE TABLE IF NOT EXISTS operaciones_creacion_arreglo (
  usuario BIGINT NOT NULL,
  operacion CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  huella CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  arreglo BIGINT NULL,
  PRIMARY KEY (usuario, operacion)
) ENGINE=InnoDB;
