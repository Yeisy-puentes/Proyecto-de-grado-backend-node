-- Solo entorno habilitado para trabajo sin conexión. Nunca reciclar un número reservado.
CREATE TABLE IF NOT EXISTS reservas_numeros_trabajo (
 tipo ENUM('arreglo','pedido') NOT NULL,
 numero BIGINT UNSIGNED NOT NULL,
 usuario BIGINT NOT NULL,
 dispositivo CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 token CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 usado TINYINT(1) NOT NULL DEFAULT 0,
 PRIMARY KEY (tipo,numero),
 KEY reservas_por_dispositivo (usuario,dispositivo,tipo,usado)
) ENGINE=InnoDB;
