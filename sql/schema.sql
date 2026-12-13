-- Copia de referencia del esquema actual de `taller_arreglos`.
-- Actualizado a partir del dump entregado el 2026-09-15 (renombre de entidades:
-- persona -> clientes, arreglo -> arreglos, estado -> estados, rol -> roles,
-- usuario -> usuarios; y la columna id_persona -> id_cliente).
-- Para una base de datos NUEVA, ejecutar este archivo completo.
-- Para una base de datos EXISTENTE, usar en su lugar migracion_incremental.sql

CREATE DATABASE IF NOT EXISTS `taller_arreglos` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */;
USE `taller_arreglos`;

DROP TABLE IF EXISTS `recordatorios`;
DROP TABLE IF EXISTS `arreglos`;
DROP TABLE IF EXISTS `pagos`;
DROP TABLE IF EXISTS `clientes`;
DROP TABLE IF EXISTS `usuarios`;
DROP TABLE IF EXISTS `estados`;
DROP TABLE IF EXISTS `roles`;
DROP TABLE IF EXISTS `tipo_pago`;

CREATE TABLE `estados` (
  `id_estado` int NOT NULL AUTO_INCREMENT,
  `nombre_estado` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `orden` tinyint NOT NULL,
  PRIMARY KEY (`id_estado`),
  UNIQUE KEY `uq_estados_nombre` (`nombre_estado`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `estados` (`nombre_estado`, `orden`) VALUES
  ('Pendiente', 1), ('En Proceso', 2), ('Listo', 3), ('Entregado', 4);

CREATE TABLE `roles` (
  `id_rol` int NOT NULL AUTO_INCREMENT,
  `nombre_rol` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id_rol`),
  UNIQUE KEY `uq_roles_nombre` (`nombre_rol`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `roles` (`nombre_rol`) VALUES ('Administrador'), ('Empleado');

CREATE TABLE `tipo_pago` (
  `id_tipo_pago` int NOT NULL AUTO_INCREMENT,
  `tipo_pago` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id_tipo_pago`),
  UNIQUE KEY `uq_tipo_pago` (`tipo_pago`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `tipo_pago` (`tipo_pago`) VALUES
  ('Efectivo'), ('Tarjeta'), ('Transferencia'), ('Nequi'), ('Daviplata'), ('Otro');

CREATE TABLE `clientes` (
  `id_cliente` int NOT NULL AUTO_INCREMENT,
  `nombre_completo` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `cedula` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `correo` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `telefono` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `direccion` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id_cliente`),
  UNIQUE KEY `uq_clientes_cedula` (`cedula`),
  UNIQUE KEY `uq_clientes_correo` (`correo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `usuarios` (
  `id_usuario` int NOT NULL AUTO_INCREMENT,
  `nombre_completo` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `correo` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `contrasena` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `id_rol` int NOT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id_usuario`),
  UNIQUE KEY `uq_usuarios_correo` (`correo`),
  KEY `fk_usuario_rol` (`id_rol`),
  CONSTRAINT `fk_usuarios_roles` FOREIGN KEY (`id_rol`) REFERENCES `roles` (`id_rol`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `arreglos` (
  `id_arreglo` int NOT NULL AUTO_INCREMENT,
  `descripcion` text COLLATE utf8mb4_unicode_ci,
  `fecha_ingreso` date NOT NULL,
  `hora_ingreso` time DEFAULT NULL,
  `fecha_entrega` date DEFAULT NULL,
  `hora_entrega` time DEFAULT NULL,
  `valor` decimal(10,2) NOT NULL,
  `id_cliente` int NOT NULL,
  `id_estado` int NOT NULL DEFAULT '1',
  `id_usuario` int DEFAULT NULL,
  PRIMARY KEY (`id_arreglo`),
  KEY `idx_arreglos_cliente` (`id_cliente`),
  KEY `idx_arreglos_estado` (`id_estado`),
  KEY `idx_arreglos_usuario` (`id_usuario`),
  CONSTRAINT `fk_arreglos_clientes` FOREIGN KEY (`id_cliente`) REFERENCES `clientes` (`id_cliente`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_arreglos_estados` FOREIGN KEY (`id_estado`) REFERENCES `estados` (`id_estado`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_arreglos_usuarios` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `arreglos_chk_valor` CHECK ((`valor` >= 0)),
  CONSTRAINT `chk_fechas` CHECK (((`fecha_entrega` is null) or (`fecha_entrega` >= `fecha_ingreso`)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `pagos` (
  `id_pago` int NOT NULL AUTO_INCREMENT,
  `monto` decimal(10,2) NOT NULL,
  `fecha_pago` date NOT NULL,
  `id_tipo_pago` int NOT NULL,
  `id_arreglo` int NOT NULL,
  PRIMARY KEY (`id_pago`),
  KEY `fk_pagos_tipo_pago` (`id_tipo_pago`),
  KEY `idx_pagos_arreglos` (`id_arreglo`),
  CONSTRAINT `fk_pagos_arreglos` FOREIGN KEY (`id_arreglo`) REFERENCES `arreglos` (`id_arreglo`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_pagos_tipo_pago` FOREIGN KEY (`id_tipo_pago`) REFERENCES `tipo_pago` (`id_tipo_pago`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `pagos_chk_monto` CHECK ((`monto` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `recordatorios` (
  `id_recordatorio` int NOT NULL AUTO_INCREMENT,
  `titulo` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `descripcion` text COLLATE utf8mb4_unicode_ci,
  `fecha` date NOT NULL,
  `hora` time NOT NULL,
  `color` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'blue',
  `id_usuario` int DEFAULT NULL,
  `creado_en` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_recordatorio`),
  KEY `idx_recordatorios_fecha` (`fecha`),
  KEY `idx_recordatorios_usuario` (`id_usuario`),
  CONSTRAINT `fk_recordatorios_usuarios` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `chk_recordatorios_color` CHECK (`color` IN ('blue', 'green', 'yellow', 'red', 'purple'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `recuperaciones_contrasena` (
  `id_recuperacion` int NOT NULL AUTO_INCREMENT,
  `id_usuario` int NOT NULL,
  `token_hash` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `expira_en` datetime NOT NULL,
  `usado_en` datetime DEFAULT NULL,
  `creado_en` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_recuperacion`),
  UNIQUE KEY `uq_recuperaciones_token` (`token_hash`),
  KEY `idx_recuperaciones_usuario` (`id_usuario`),
  CONSTRAINT `fk_recuperaciones_usuarios` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Usuario administrador de DEMOSTRACIÓN.
-- Correo: admin@ejemplo.com · Contraseña: Admin12345*
-- Cámbialos (y genera tu propio hash con bcryptjs) antes de usar en producción.
INSERT INTO `usuarios` (`nombre_completo`, `correo`, `contrasena`, `id_rol`, `activo`) VALUES
  ('Administrador Principal', 'admin@ejemplo.com', '$2a$10$sm5/Gt/ZkdCGbjyTBJdgR.zn8IW2P4oIfvutYKQw.QYq0FqsHZie.', 1, 1);
