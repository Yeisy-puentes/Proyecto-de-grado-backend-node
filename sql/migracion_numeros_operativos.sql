-- MariaDB 10.6. Aplicar con las escrituras de Interfajas pausadas.
-- No modifica claves primarias, relaciones, pagos ni números de facturas.
ALTER TABLE arreglos ADD COLUMN IF NOT EXISTS numero_operativo BIGINT UNSIGNED NULL,
  ADD UNIQUE KEY IF NOT EXISTS uq_arreglos_numero_operativo (numero_operativo);
ALTER TABLE pedidos_producto ADD COLUMN IF NOT EXISTS numero_operativo BIGINT UNSIGNED NULL,
  ADD UNIQUE KEY IF NOT EXISTS uq_pedidos_numero_operativo (numero_operativo);
CREATE TABLE IF NOT EXISTS consecutivos_trabajo (
  tipo VARCHAR(16) PRIMARY KEY,
  ultimo BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB;

START TRANSACTION;
UPDATE arreglos SET numero_operativo = referencia_anterior
  WHERE numero_operativo IS NULL AND referencia_anterior IS NOT NULL;
UPDATE pedidos_producto SET numero_operativo = origen_id
  WHERE numero_operativo IS NULL AND origen_id IS NOT NULL;

SELECT GREATEST(COALESCE(MAX(numero_operativo), 0),
  COALESCE((SELECT ultimo FROM consecutivos_trabajo WHERE tipo='arreglo'), 0))
  INTO @base_arreglos FROM arreglos;
SELECT GREATEST(COALESCE(MAX(numero_operativo), 0),
  COALESCE((SELECT ultimo FROM consecutivos_trabajo WHERE tipo='pedido'), 0))
  INTO @base_pedidos FROM pedidos_producto;

UPDATE arreglos a JOIN (
  SELECT id_arreglo, @base_arreglos + ROW_NUMBER() OVER (ORDER BY id_arreglo) nuevo
  FROM arreglos WHERE numero_operativo IS NULL
) n ON n.id_arreglo=a.id_arreglo SET a.numero_operativo=n.nuevo;

UPDATE pedidos_producto p JOIN (
  SELECT id_pedido, @base_pedidos + ROW_NUMBER() OVER (ORDER BY id_pedido) nuevo
  FROM pedidos_producto WHERE numero_operativo IS NULL
) n ON n.id_pedido=p.id_pedido SET p.numero_operativo=n.nuevo;

INSERT INTO consecutivos_trabajo (tipo, ultimo)
SELECT 'arreglo', COALESCE(MAX(numero_operativo), 0) FROM arreglos
ON DUPLICATE KEY UPDATE ultimo=GREATEST(ultimo,VALUES(ultimo));
INSERT INTO consecutivos_trabajo (tipo, ultimo)
SELECT 'pedido', COALESCE(MAX(numero_operativo), 0) FROM pedidos_producto
ON DUPLICATE KEY UPDATE ultimo=GREATEST(ultimo,VALUES(ultimo));
COMMIT;
