-- Aditiva; ejecutar solo en Interfajas después de migracion_productos_nuevos.sql.
ALTER TABLE catalogo_productos ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;
CREATE TABLE IF NOT EXISTS inventario_productos (
 id_producto BIGINT UNSIGNED NOT NULL,
 talla VARCHAR(40) NOT NULL,
 cantidad INT UNSIGNED NOT NULL DEFAULT 0,
 PRIMARY KEY(id_producto,talla),
 FOREIGN KEY(id_producto) REFERENCES catalogo_productos(id_producto) ON DELETE RESTRICT
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS inventario_movimientos (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 id_producto BIGINT UNSIGNED NOT NULL,
 talla VARCHAR(40) NOT NULL,
 delta INT NOT NULL,
 motivo VARCHAR(180) NOT NULL,
 fecha TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(id_producto,talla) REFERENCES inventario_productos(id_producto,talla) ON DELETE RESTRICT
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS venta_documentos (
 id_documento BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 id_cliente INT NOT NULL,
 tipo ENUM('factura','remision') NOT NULL,
 numero VARCHAR(64) NOT NULL,
 fecha DATE NOT NULL,
 operacion CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL UNIQUE,
 origen ENUM('venta','referencia') NOT NULL,
 UNIQUE KEY uq_venta_numero(tipo,numero),
 UNIQUE KEY uq_venta_cliente(id_documento,id_cliente),
 KEY idx_venta_cliente(id_cliente,id_documento),
 FOREIGN KEY(id_cliente) REFERENCES clientes(id_cliente) ON DELETE RESTRICT
) ENGINE=InnoDB;
ALTER TABLE pedidos_producto
 ADD COLUMN IF NOT EXISTS id_documento BIGINT UNSIGNED NULL,
 ADD COLUMN IF NOT EXISTS precio_unitario DECIMAL(14,2) NULL,
 ADD INDEX IF NOT EXISTS idx_pedido_documento (id_documento,id_cliente),
 ADD CONSTRAINT fk_pedido_documento_cliente FOREIGN KEY IF NOT EXISTS (id_documento,id_cliente) REFERENCES venta_documentos(id_documento,id_cliente) ON DELETE RESTRICT;
