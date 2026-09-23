-- Migración: horas de ingreso/entrega en arreglos + tabla de recordatorios de la agenda.
-- Aplicar sobre la base de datos `taller_arreglos` existente (después de migracion_incremental.sql).
-- No borra ninguna tabla ni dato existente. Ejecutar una sola vez.

USE `taller_arreglos`;

-- 1) Horas de ingreso y de entrega del arreglo.
--    Son columnas TIME separadas (y opcionales) para no afectar los reportes ni los
--    filtros que ya trabajan sobre fecha_ingreso / fecha_entrega (tipo DATE).
--    Los arreglos que ya existen quedan con la hora en NULL.
ALTER TABLE `arreglos`
  ADD COLUMN `hora_ingreso` time DEFAULT NULL AFTER `fecha_ingreso`,
  ADD COLUMN `hora_entrega` time DEFAULT NULL AFTER `fecha_entrega`;

-- 2) Recordatorios de la agenda (antes se guardaban solo en el navegador).
CREATE TABLE IF NOT EXISTS `recordatorios` (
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
