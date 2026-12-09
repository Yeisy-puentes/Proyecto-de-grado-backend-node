-- Módulo de confecciones: producción de las confeccionistas, tarifas por producto y pagos.
-- Aditiva y compatible con MariaDB y MySQL (solo CREATE TABLE IF NOT EXISTS).
-- Ejecutar después de migracion_estructura_operativa.sql.

-- Lo que se le paga a la confeccionista por cada producto del catálogo.
CREATE TABLE IF NOT EXISTS tarifas_confeccion (
 id_producto BIGINT UNSIGNED NOT NULL PRIMARY KEY,
 precio DECIMAL(14,2) NOT NULL CHECK (precio >= 0),
 actualizado_por INT NULL,
 actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 CONSTRAINT fk_tarifa_producto FOREIGN KEY (id_producto) REFERENCES catalogo_productos(id_producto) ON DELETE RESTRICT,
 CONSTRAINT fk_tarifa_usuario FOREIGN KEY (actualizado_por) REFERENCES usuarios(id_usuario) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Pagos hechos a cada confeccionista.
CREATE TABLE IF NOT EXISTS confecciones_pagos (
 id_pago BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 id_confeccionista INT NOT NULL,
 desde DATE NOT NULL,
 hasta DATE NOT NULL,
 cantidad INT NOT NULL,
 total DECIMAL(14,2) NOT NULL CHECK (total >= 0),
 id_tipo_pago INT NOT NULL,
 fecha_pago DATE NOT NULL,
 observaciones VARCHAR(300) NULL,
 pagado_por INT NOT NULL,
 creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY idx_conf_pago_persona (id_confeccionista, fecha_pago),
 CONSTRAINT fk_conf_pago_persona FOREIGN KEY (id_confeccionista) REFERENCES usuarios(id_usuario) ON DELETE RESTRICT,
 CONSTRAINT fk_conf_pago_tipo FOREIGN KEY (id_tipo_pago) REFERENCES tipo_pago(id_tipo_pago) ON DELETE RESTRICT,
 CONSTRAINT fk_conf_pago_actor FOREIGN KEY (pagado_por) REFERENCES usuarios(id_usuario) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Cada trabajo terminado. origen indica quién lo anotó:
--  'confeccionista' = lo que ella registra (es lo que se paga)
--  'administradora' = el control de la administradora, para el cruce de cuentas.
-- precio_unitario guarda la tarifa del día, para que un cambio de precio no altere lo ya hecho.
CREATE TABLE IF NOT EXISTS confecciones_registro (
 id_registro BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 id_confeccionista INT NOT NULL,
 id_producto BIGINT UNSIGNED NOT NULL,
 id_pedido BIGINT UNSIGNED NULL,
 cantidad INT NOT NULL CHECK (cantidad > 0),
 precio_unitario DECIMAL(14,2) NOT NULL,
 fecha DATE NOT NULL,
 origen ENUM('confeccionista','administradora') NOT NULL,
 observaciones VARCHAR(300) NULL,
 id_pago BIGINT UNSIGNED NULL,
 registrado_por INT NOT NULL,
 creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_conf_pedido_origen (id_pedido, origen),
 KEY idx_conf_persona_fecha (id_confeccionista, fecha),
 KEY idx_conf_pago (id_pago),
 CONSTRAINT fk_conf_reg_persona FOREIGN KEY (id_confeccionista) REFERENCES usuarios(id_usuario) ON DELETE RESTRICT,
 CONSTRAINT fk_conf_reg_producto FOREIGN KEY (id_producto) REFERENCES catalogo_productos(id_producto) ON DELETE RESTRICT,
 CONSTRAINT fk_conf_reg_pedido FOREIGN KEY (id_pedido) REFERENCES pedidos_producto(id_pedido) ON DELETE RESTRICT,
 CONSTRAINT fk_conf_reg_pago FOREIGN KEY (id_pago) REFERENCES confecciones_pagos(id_pago) ON DELETE RESTRICT,
 CONSTRAINT fk_conf_reg_actor FOREIGN KEY (registrado_por) REFERENCES usuarios(id_usuario) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
