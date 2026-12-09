-- Ejecutar solo en la base de Interfajas, después de migracion_pedidos_flujo.sql.
ALTER TABLE pedidos_producto
 ADD COLUMN IF NOT EXISTS modalidad ENUM('talla','a_medida') NULL,
 ADD COLUMN IF NOT EXISTS id_medida BIGINT UNSIGNED NULL,
 ADD INDEX IF NOT EXISTS idx_pedido_medida (id_medida),
 ADD FOREIGN KEY IF NOT EXISTS fk_pedido_medida (id_medida) REFERENCES medidas_cliente(id_medida) ON DELETE RESTRICT;
