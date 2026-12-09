INSERT INTO estados(nombre_estado,orden)
 SELECT 'Dado de baja', COALESCE(MAX(e.orden),0)+1 FROM estados e
 HAVING NOT EXISTS(SELECT 1 FROM estados WHERE nombre_estado='Dado de baja');

CREATE TABLE IF NOT EXISTS bajas_trabajo (
 tipo ENUM('arreglo','pedido') NOT NULL,
 referencia BIGINT NOT NULL,
 id_cliente INT NOT NULL,
 estado_anterior VARCHAR(64) NOT NULL,
 motivo VARCHAR(300) NOT NULL,
 actor INT NOT NULL,
 creado TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(tipo,referencia),
 KEY idx_bajas_cliente(id_cliente),
 FOREIGN KEY(id_cliente) REFERENCES clientes(id_cliente) ON DELETE RESTRICT
) ENGINE=InnoDB;
