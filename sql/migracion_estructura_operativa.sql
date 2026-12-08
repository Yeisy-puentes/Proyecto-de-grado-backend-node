-- Modelo aditivo inicial. Estructura normal del catálogo, medidas y pedidos.
CREATE TABLE IF NOT EXISTS medidas_cliente (
 id_medida BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 id_cliente INT NOT NULL,
 fecha DATE NULL,
 dimensiones JSON NOT NULL,
 observaciones TEXT NULL,
 origen_id BIGINT UNSIGNED UNIQUE,
 FOREIGN KEY(id_cliente) REFERENCES clientes(id_cliente) ON DELETE RESTRICT
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS catalogo_productos (
 id_producto BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 referencia VARCHAR(128) NOT NULL,
 nombre VARCHAR(255) NOT NULL,
 descripcion TEXT NULL,
 imagen TEXT NULL,
 precio DECIMAL(14,2) NULL,
 precio_2 DECIMAL(14,2) NULL,
 precio_3 DECIMAL(14,2) NULL,
 origen_id BIGINT UNSIGNED UNIQUE,
 KEY idx_catalogo_referencia(referencia)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS pedidos_producto (
 id_pedido BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 id_cliente INT NOT NULL,
 id_producto BIGINT UNSIGNED NULL,
 referencia_original TEXT NULL,
 producto_original TEXT NULL,
 cantidad INT NULL,
 talla TEXT NULL,
 valor DECIMAL(14,2) NULL,
 descuento DECIMAL(14,2) NULL,
 fecha_ingreso DATE NULL,
 fecha_prevista DATE NULL,
 fecha_entrega DATE NULL,
 estado_original VARCHAR(64) NULL,
 origen_id BIGINT UNSIGNED UNIQUE,
 FOREIGN KEY(id_cliente) REFERENCES clientes(id_cliente) ON DELETE RESTRICT,
 FOREIGN KEY(id_producto) REFERENCES catalogo_productos(id_producto) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- Abonos de pedidos ya confirmados; no se escriben desde el respaldo histórico.
CREATE TABLE IF NOT EXISTS pagos_pedido_producto (
 id_pago BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 id_pedido BIGINT UNSIGNED NOT NULL,
 fecha_pago DATE NOT NULL,
 monto DECIMAL(14,2) NOT NULL CHECK(monto > 0),
 id_tipo_pago INT NOT NULL,
 FOREIGN KEY(id_pedido) REFERENCES pedidos_producto(id_pedido) ON DELETE RESTRICT,
 FOREIGN KEY(id_tipo_pago) REFERENCES tipo_pago(id_tipo_pago) ON DELETE RESTRICT
) ENGINE=InnoDB;
