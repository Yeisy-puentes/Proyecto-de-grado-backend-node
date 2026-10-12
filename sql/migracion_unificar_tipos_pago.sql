-- Migración: unifica métodos de pago repetidos.
-- "Tarjeta débito/crédito" pasa a "Tarjeta" y "Transferencia bancaria" pasa a "Transferencia",
-- que son los nombres que usa la aplicación. Solo cambia el método de esos pagos
-- (montos, fechas y arreglos quedan igual) y luego borra los dos nombres antiguos.
-- Se puede ejecutar más de una vez: si ya no existen los nombres antiguos, no hace nada.

USE `taller_arreglos`;

START TRANSACTION;

-- Asegura que existan los nombres que usa la aplicación.
INSERT IGNORE INTO `tipo_pago` (`tipo_pago`) VALUES ('Tarjeta'), ('Transferencia');

UPDATE `pagos` p
JOIN `tipo_pago` viejo ON viejo.id_tipo_pago = p.id_tipo_pago AND viejo.tipo_pago = 'Tarjeta débito/crédito'
JOIN `tipo_pago` nuevo ON nuevo.tipo_pago = 'Tarjeta'
SET p.id_tipo_pago = nuevo.id_tipo_pago;

UPDATE `pagos` p
JOIN `tipo_pago` viejo ON viejo.id_tipo_pago = p.id_tipo_pago AND viejo.tipo_pago = 'Transferencia bancaria'
JOIN `tipo_pago` nuevo ON nuevo.tipo_pago = 'Transferencia'
SET p.id_tipo_pago = nuevo.id_tipo_pago;

DELETE FROM `tipo_pago` WHERE `tipo_pago` IN ('Tarjeta débito/crédito', 'Transferencia bancaria');

COMMIT;
