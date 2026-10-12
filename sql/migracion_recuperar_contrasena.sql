-- Migración: recuperación de contraseña por correo + correo real del administrador.
-- Aplicar sobre la base de datos `taller_arreglos` existente. No borra datos. Ejecutar una sola vez.

USE `taller_arreglos`;

-- 1) Enlaces de recuperación de contraseña.
--    Solo se guarda el hash SHA-256 del token (el token real viaja únicamente en el correo).
--    Cada enlace sirve una sola vez (usado_en) y vence a los 30 minutos (expira_en).
CREATE TABLE IF NOT EXISTS `recuperaciones_contrasena` (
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

-- 2) El administrador inicia sesión con el correo real del negocio
--    (allí llegan los enlaces de recuperación).
UPDATE `usuarios` SET `correo` = 'interfajas@hotmail.com' WHERE `correo` = 'admin@interfajas.com';
