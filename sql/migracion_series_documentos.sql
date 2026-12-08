-- Ejecutar después de migracion_consecutivos_ventas.sql.
ALTER TABLE consecutivos_venta ADD COLUMN IF NOT EXISTS prefijo_predeterminado VARCHAR(20) NULL;
UPDATE consecutivos_venta SET prefijo_predeterminado=CASE tipo WHEN 'factura' THEN 'FAC-' ELSE 'REM-' END WHERE prefijo_predeterminado IS NULL;

CREATE TABLE IF NOT EXISTS series_documento (
 id_serie INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 tipo ENUM('factura','remision') NOT NULL,
 prefijo VARCHAR(20) NOT NULL,
 resolucion VARCHAR(100) NULL,
 desde DATE NOT NULL,
 hasta DATE NOT NULL,
 inicial BIGINT UNSIGNED NOT NULL,
 final BIGINT UNSIGNED NOT NULL,
 digitos TINYINT UNSIGNED NOT NULL DEFAULT 6,
 siguiente BIGINT UNSIGNED NOT NULL,
 creado_por INT NOT NULL,
 creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK (desde<=hasta AND inicial>=1 AND inicial<=final AND siguiente>=inicial AND siguiente<=final+1),
 KEY ix_series_vigencia (tipo,desde,hasta)
) ENGINE=InnoDB;
ALTER TABLE venta_documentos
 ADD COLUMN IF NOT EXISTS id_serie INT UNSIGNED NULL,
 ADD COLUMN IF NOT EXISTS resolucion VARCHAR(100) NULL,
 ADD CONSTRAINT fk_venta_serie FOREIGN KEY IF NOT EXISTS (id_serie) REFERENCES series_documento(id_serie) ON DELETE RESTRICT;
