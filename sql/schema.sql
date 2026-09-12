-- Copia de referencia del esquema actual de `taller_arreglos`.
-- Generado a partir del dump entregado el 2026-09-12.
-- Para una base de datos NUEVA, ejecutar este archivo completo.
-- Para una base de datos EXISTENTE, usar en su lugar migracion_incremental.sql

CREATE DATABASE IF NOT EXISTS `taller_arreglos` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */;
USE `taller_arreglos`;

DROP TABLE IF EXISTS `arreglo`;
DROP TABLE IF EXISTS `pagos`;
DROP TABLE IF EXISTS `persona`;
DROP TABLE IF EXISTS `usuario`;
DROP TABLE IF EXISTS `estado`;
DROP TABLE IF EXISTS `rol`;
DROP TABLE IF EXISTS `tipo_pago`;

CREATE TABLE `estado` (
  `id_estado` int NOT NULL AUTO_INCREMENT,
  `nombre_estado` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `orden` tinyint NOT NULL,
  PRIMARY KEY (`id_estado`),
  UNIQUE KEY `uq_estado_nombre` (`nombre_estado`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `estado` (`nombre_estado`, `orden`) VALUES
  ('Pendiente', 1), ('En Proceso', 2), ('Listo', 3), ('Entregado', 4);

CREATE TABLE `rol` (
  `id_rol` int NOT NULL AUTO_INCREMENT,
  `nombre_rol` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id_rol`),
  UNIQUE KEY `uq_rol_nombre` (`nombre_rol`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `rol` (`nombre_rol`) VALUES ('Administrador'), ('Empleado');

CREATE TABLE `tipo_pago` (
  `id_tipo_pago` int NOT NULL AUTO_INCREMENT,
  `tipo_pago` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id_tipo_pago`),
  UNIQUE KEY `uq_tipo_pago` (`tipo_pago`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `tipo_pago` (`tipo_pago`) VALUES
  ('Efectivo'), ('Tarjeta'), ('Transferencia'), ('Nequi'), ('Daviplata'), ('Otro');

CREATE TABLE `persona` (
  `id_persona` int NOT NULL AUTO_INCREMENT,
  `nombre_completo` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `cedula` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `correo` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `telefono` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `direccion` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id_persona`),
  UNIQUE KEY `uq_persona_cedula` (`cedula`),
  UNIQUE KEY `uq_persona_correo` (`correo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `usuario` (
  `id_usuario` int NOT NULL AUTO_INCREMENT,
  `nombre_completo` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `correo` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `contrasena` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `id_rol` int NOT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id_usuario`),
  UNIQUE KEY `uq_usuario_correo` (`correo`),
  KEY `fk_usuario_rol` (`id_rol`),
  CONSTRAINT `fk_usuario_rol` FOREIGN KEY (`id_rol`) REFERENCES `rol` (`id_rol`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `arreglo` (
  `id_arreglo` int NOT NULL AUTO_INCREMENT,
  `descripcion` text COLLATE utf8mb4_unicode_ci,
  `fecha_ingreso` date NOT NULL,
  `fecha_entrega` date DEFAULT NULL,
  `valor` decimal(10,2) NOT NULL,
  `id_persona` int NOT NULL,
  `id_estado` int NOT NULL DEFAULT '1',
  `id_usuario` int DEFAULT NULL,
  PRIMARY KEY (`id_arreglo`),
  KEY `idx_arreglo_persona` (`id_persona`),
  KEY `idx_arreglo_estado` (`id_estado`),
  KEY `idx_arreglo_usuario` (`id_usuario`),
  CONSTRAINT `fk_arreglo_estado` FOREIGN KEY (`id_estado`) REFERENCES `estado` (`id_estado`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_arreglo_persona` FOREIGN KEY (`id_persona`) REFERENCES `persona` (`id_persona`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_arreglo_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `usuario` (`id_usuario`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `arreglo_chk_valor` CHECK ((`valor` >= 0)),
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
  KEY `idx_pagos_arreglo` (`id_arreglo`),
  CONSTRAINT `fk_pagos_arreglo` FOREIGN KEY (`id_arreglo`) REFERENCES `arreglo` (`id_arreglo`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_pagos_tipo_pago` FOREIGN KEY (`id_tipo_pago`) REFERENCES `tipo_pago` (`id_tipo_pago`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `pagos_chk_monto` CHECK ((`monto` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Usuario administrador de ejemplo (correo: admin@interfajas.com).
-- Genera tu propio hash con bcrypt/bcryptjs antes de usarlo en producción.
INSERT INTO `usuario` (`nombre_completo`, `correo`, `contrasena`, `id_rol`, `activo`) VALUES
  ('Administrador Principal', 'admin@interfajas.com', '$2b$10$6mjEiwMOispUjtG8Fv6SMO6uBF2uH0D07x1Gpk/XIOf.p.4VsWNNy', 1, 1);
