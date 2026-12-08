-- Ejecutar solo en la base de datos de Interfajas. No configura ni activa envíos.
CREATE TABLE IF NOT EXISTS configuracion_smtp (
 id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 activo TINYINT UNSIGNED NOT NULL DEFAULT 0,
 ajustes JSON NOT NULL,
 modificado_por INT NOT NULL,
 modificado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 CONSTRAINT chk_configuracion_smtp_unica CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
