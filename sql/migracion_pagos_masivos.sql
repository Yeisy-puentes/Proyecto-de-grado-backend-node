-- Interfajas: auditoría e idempotencia del registro masivo. No reescribe pagos existentes.
CREATE TABLE IF NOT EXISTS pagos_masivos_lotes (
 operacion CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 huella CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 id_usuario BIGINT UNSIGNED NOT NULL,
 id_cliente BIGINT UNSIGNED NOT NULL,
 tipo ENUM('arreglos','pedidos') NOT NULL,
 fecha_pago DATE NOT NULL,
 id_tipo_pago BIGINT UNSIGNED NOT NULL,
 resultado JSON NULL,
 registrado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
