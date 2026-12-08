-- Ejecutar antes del ensayo de consolidación. Amplía la estructura de arreglos, pagos y pedidos.
ALTER TABLE arreglos
 MODIFY fecha_ingreso DATE NULL,
 MODIFY valor DECIMAL(14,2) NULL,
 ADD COLUMN IF NOT EXISTS referencia_anterior BIGINT UNSIGNED NULL,
 ADD COLUMN IF NOT EXISTS estado_anterior VARCHAR(64) NULL,
 ADD COLUMN IF NOT EXISTS referido_por TEXT NULL,
 ADD COLUMN IF NOT EXISTS fecha_real_entrega DATE NULL,
 ADD COLUMN IF NOT EXISTS hora_real_entrega TIME NULL,
 ADD COLUMN IF NOT EXISTS saldo_verificable BOOLEAN NOT NULL DEFAULT TRUE,
 ADD UNIQUE KEY IF NOT EXISTS uq_arreglo_ref_anterior(referencia_anterior);
ALTER TABLE pagos
 MODIFY fecha_pago DATE NULL,
 MODIFY id_tipo_pago INT NULL,
 MODIFY monto DECIMAL(14,2) NOT NULL,
 ADD COLUMN IF NOT EXISTS clase_anterior ENUM('abono','entrega') NULL,
 ADD COLUMN IF NOT EXISTS operacion CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
 ADD COLUMN IF NOT EXISTS registrado_local DATETIME NULL,
 ADD COLUMN IF NOT EXISTS actor INT NULL,
 ADD UNIQUE KEY IF NOT EXISTS uq_pago_arreglo_anterior(id_arreglo,clase_anterior),
 ADD UNIQUE KEY IF NOT EXISTS uq_pago_arreglo_operacion(id_arreglo,operacion);
ALTER TABLE pedidos_producto ADD COLUMN IF NOT EXISTS saldo_verificable BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE pagos_pedido_producto
 MODIFY fecha_pago DATE NULL,
 MODIFY id_tipo_pago INT NULL,
 ADD COLUMN IF NOT EXISTS clase_anterior ENUM('abono','entrega') NULL,
 ADD UNIQUE KEY IF NOT EXISTS uq_pago_pedido_anterior(id_pedido,clase_anterior);
CREATE TABLE IF NOT EXISTS cambios_datos (
 nombre VARCHAR(64) PRIMARY KEY,
 fecha TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 resumen JSON NOT NULL
) ENGINE=InnoDB;
