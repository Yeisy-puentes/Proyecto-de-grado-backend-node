-- Ejecutar después de migracion_catalogo_ventas.sql. Los documentos existentes no se renumeran.
ALTER TABLE venta_documentos
 ADD COLUMN IF NOT EXISTS observaciones TEXT NULL,
 ADD COLUMN IF NOT EXISTS huella_operacion CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL;

CREATE TABLE IF NOT EXISTS consecutivos_venta (
 tipo ENUM('factura','remision') NOT NULL PRIMARY KEY,
 ultimo BIGINT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB;
INSERT INTO consecutivos_venta (tipo,ultimo)
SELECT t.tipo, COALESCE(MAX(CAST(SUBSTRING(d.numero,5) AS UNSIGNED)),0)
FROM (SELECT 'factura' tipo, 'FAC-' prefijo UNION ALL SELECT 'remision','REM-') t
LEFT JOIN venta_documentos d ON d.tipo=t.tipo AND d.numero REGEXP CONCAT('^',t.prefijo,'[0-9]{1,15}$')
GROUP BY t.tipo
ON DUPLICATE KEY UPDATE ultimo=GREATEST(consecutivos_venta.ultimo,VALUES(ultimo));
