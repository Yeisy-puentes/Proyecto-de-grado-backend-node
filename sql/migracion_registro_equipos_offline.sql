CREATE TABLE IF NOT EXISTS equipos_cifrados_offline (
  equipo CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  usuario VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  clave_publica VARBINARY(256) NOT NULL,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (equipo, usuario)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS desafios_equipos_offline (
  nonce CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  equipo CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  remitente VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  autor VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  operacion CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  emitido BIGINT UNSIGNED NOT NULL,
  usado BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (nonce),
  UNIQUE KEY uq_desafio_operacion (equipo, remitente, autor, operacion),
  KEY idx_desafio_emitido (emitido)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS instalaciones_cifradas_offline (
  equipo CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  clave_publica VARBINARY(256) NOT NULL,
  PRIMARY KEY (equipo)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reenvios_cifrados_offline (
  autor VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  operacion CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  remitente VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  equipo CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  accion VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  registrado TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (autor, operacion)
) ENGINE=InnoDB;
