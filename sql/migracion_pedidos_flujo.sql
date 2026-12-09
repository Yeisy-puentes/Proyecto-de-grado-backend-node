-- Esquema operativo posterior al modelo inicial. Ejecutar en la base dedicada.
ALTER TABLE pedidos_producto
 ADD COLUMN IF NOT EXISTS bono VARCHAR(128) NULL,
 ADD COLUMN IF NOT EXISTS hora_prevista TIME NULL,
 ADD COLUMN IF NOT EXISTS hora_entrega TIME NULL,
 ADD COLUMN IF NOT EXISTS observaciones TEXT NULL,
 ADD COLUMN IF NOT EXISTS referido_por TEXT NULL,
 ADD COLUMN IF NOT EXISTS operacion CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
 ADD UNIQUE KEY IF NOT EXISTS uq_pedido_idempotente (id_cliente,operacion);
ALTER TABLE pagos_pedido_producto ADD COLUMN IF NOT EXISTS clase ENUM('abono','entrega') NOT NULL DEFAULT 'abono';
CREATE TABLE IF NOT EXISTS pedidos_producto_movimientos (
 id_pedido BIGINT UNSIGNED NOT NULL,
 operacion CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 PRIMARY KEY(id_pedido,operacion),
 FOREIGN KEY(id_pedido) REFERENCES pedidos_producto(id_pedido) ON DELETE RESTRICT
) ENGINE=InnoDB;
