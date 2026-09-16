-- Migración para renombrar las entidades a los nombres actuales del proyecto
-- (dump entregado el 2026-09-15): persona -> clientes, arreglo -> arreglos,
-- estado -> estados, rol -> roles, usuario -> usuarios, id_persona -> id_cliente.
-- Ejecutar UNA SOLA VEZ sobre una base de datos que todavía tenga los nombres
-- antiguos. `pagos` y `tipo_pago` no cambian.

USE `taller_arreglos`;

RENAME TABLE `persona` TO `clientes`;
ALTER TABLE `clientes` CHANGE COLUMN `id_persona` `id_cliente` int NOT NULL AUTO_INCREMENT;

RENAME TABLE `estado` TO `estados`;
RENAME TABLE `rol` TO `roles`;
RENAME TABLE `usuario` TO `usuarios`;
RENAME TABLE `arreglo` TO `arreglos`;

ALTER TABLE `arreglos` CHANGE COLUMN `id_persona` `id_cliente` int NOT NULL;
