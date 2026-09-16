-- Migración incremental para aplicar sobre la base de datos `taller_arreglos`
-- QUE YA TIENE el esquema con `estados`, `usuarios` y `roles` (el .sql compartido el 2026-09-15).
-- Si tu base de datos aún tiene los nombres antiguos (`persona`, `arreglo`, `estado`,
-- `rol`, `usuario`), ejecuta primero sql/migracion_renombrar_entidades.sql.
-- No borra ninguna tabla ni dato existente. Ejecutar una sola vez.

USE `taller_arreglos`;

-- 1) Métodos de pago que usa el frontend (repairs.html) y que faltaban en tipo_pago.
INSERT INTO `tipo_pago` (`tipo_pago`)
SELECT * FROM (SELECT 'Nequi' AS tipo_pago) AS t
WHERE NOT EXISTS (SELECT 1 FROM `tipo_pago` WHERE `tipo_pago` = 'Nequi');

INSERT INTO `tipo_pago` (`tipo_pago`)
SELECT * FROM (SELECT 'Daviplata' AS tipo_pago) AS t
WHERE NOT EXISTS (SELECT 1 FROM `tipo_pago` WHERE `tipo_pago` = 'Daviplata');

INSERT INTO `tipo_pago` (`tipo_pago`)
SELECT * FROM (SELECT 'Otro' AS tipo_pago) AS t
WHERE NOT EXISTS (SELECT 1 FROM `tipo_pago` WHERE `tipo_pago` = 'Otro');

-- 2) Rol "Empleado" para poder crear cuentas de staff además del Administrador.
INSERT INTO `roles` (`nombre_rol`)
SELECT * FROM (SELECT 'Empleado' AS nombre_rol) AS t
WHERE NOT EXISTS (SELECT 1 FROM `roles` WHERE `nombre_rol` = 'Empleado');
