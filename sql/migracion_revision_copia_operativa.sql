-- Runtime sintético. Los contadores se confirman con la misma transacción que su dato.
-- Rotar la época después de cualquier restauración/importación que no pase por los disparadores.
CREATE TABLE IF NOT EXISTS copia_operativa_revision (
 fuente VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 revision BIGINT UNSIGNED NOT NULL DEFAULT 0,
 epoca CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL
) ENGINE=InnoDB;
INSERT IGNORE INTO copia_operativa_revision(fuente,epoca) VALUES ('epoch',UUID());
INSERT IGNORE INTO copia_operativa_revision(fuente) VALUES ('clientes'),('arreglos'),('estados'),('pagos'),('pedidos_producto'),('venta_documentos'),('medidas_cliente'),('pagos_pedido_producto'),('tipo_pago'),('catalogo_productos'),('inventario_productos'),('inventario_movimientos'),('recordatorios');
CREATE TRIGGER IF NOT EXISTS offline_rev_clientes_i AFTER INSERT ON clientes
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='clientes';
CREATE TRIGGER IF NOT EXISTS offline_rev_clientes_u AFTER UPDATE ON clientes
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='clientes';
CREATE TRIGGER IF NOT EXISTS offline_rev_clientes_d AFTER DELETE ON clientes
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='clientes';
CREATE TRIGGER IF NOT EXISTS offline_rev_arreglos_i AFTER INSERT ON arreglos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='arreglos';
CREATE TRIGGER IF NOT EXISTS offline_rev_arreglos_u AFTER UPDATE ON arreglos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='arreglos';
CREATE TRIGGER IF NOT EXISTS offline_rev_arreglos_d AFTER DELETE ON arreglos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='arreglos';
CREATE TRIGGER IF NOT EXISTS offline_rev_estados_i AFTER INSERT ON estados
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='estados';
CREATE TRIGGER IF NOT EXISTS offline_rev_estados_u AFTER UPDATE ON estados
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='estados';
CREATE TRIGGER IF NOT EXISTS offline_rev_estados_d AFTER DELETE ON estados
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='estados';
CREATE TRIGGER IF NOT EXISTS offline_rev_pagos_i AFTER INSERT ON pagos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='pagos';
CREATE TRIGGER IF NOT EXISTS offline_rev_pagos_u AFTER UPDATE ON pagos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='pagos';
CREATE TRIGGER IF NOT EXISTS offline_rev_pagos_d AFTER DELETE ON pagos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='pagos';
CREATE TRIGGER IF NOT EXISTS offline_rev_pedidos_producto_i AFTER INSERT ON pedidos_producto
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='pedidos_producto';
CREATE TRIGGER IF NOT EXISTS offline_rev_pedidos_producto_u AFTER UPDATE ON pedidos_producto
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='pedidos_producto';
CREATE TRIGGER IF NOT EXISTS offline_rev_pedidos_producto_d AFTER DELETE ON pedidos_producto
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='pedidos_producto';
CREATE TRIGGER IF NOT EXISTS offline_rev_venta_documentos_i AFTER INSERT ON venta_documentos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='venta_documentos';
CREATE TRIGGER IF NOT EXISTS offline_rev_venta_documentos_u AFTER UPDATE ON venta_documentos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='venta_documentos';
CREATE TRIGGER IF NOT EXISTS offline_rev_venta_documentos_d AFTER DELETE ON venta_documentos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='venta_documentos';
CREATE TRIGGER IF NOT EXISTS offline_rev_medidas_cliente_i AFTER INSERT ON medidas_cliente
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='medidas_cliente';
CREATE TRIGGER IF NOT EXISTS offline_rev_medidas_cliente_u AFTER UPDATE ON medidas_cliente
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='medidas_cliente';
CREATE TRIGGER IF NOT EXISTS offline_rev_medidas_cliente_d AFTER DELETE ON medidas_cliente
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='medidas_cliente';
CREATE TRIGGER IF NOT EXISTS offline_rev_pagos_pedido_producto_i AFTER INSERT ON pagos_pedido_producto
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='pagos_pedido_producto';
CREATE TRIGGER IF NOT EXISTS offline_rev_pagos_pedido_producto_u AFTER UPDATE ON pagos_pedido_producto
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='pagos_pedido_producto';
CREATE TRIGGER IF NOT EXISTS offline_rev_pagos_pedido_producto_d AFTER DELETE ON pagos_pedido_producto
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='pagos_pedido_producto';
CREATE TRIGGER IF NOT EXISTS offline_rev_tipo_pago_i AFTER INSERT ON tipo_pago
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='tipo_pago';
CREATE TRIGGER IF NOT EXISTS offline_rev_tipo_pago_u AFTER UPDATE ON tipo_pago
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='tipo_pago';
CREATE TRIGGER IF NOT EXISTS offline_rev_tipo_pago_d AFTER DELETE ON tipo_pago
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='tipo_pago';
CREATE TRIGGER IF NOT EXISTS offline_rev_catalogo_productos_i AFTER INSERT ON catalogo_productos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='catalogo_productos';
CREATE TRIGGER IF NOT EXISTS offline_rev_catalogo_productos_u AFTER UPDATE ON catalogo_productos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='catalogo_productos';
CREATE TRIGGER IF NOT EXISTS offline_rev_catalogo_productos_d AFTER DELETE ON catalogo_productos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='catalogo_productos';
CREATE TRIGGER IF NOT EXISTS offline_rev_inventario_productos_i AFTER INSERT ON inventario_productos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='inventario_productos';
CREATE TRIGGER IF NOT EXISTS offline_rev_inventario_productos_u AFTER UPDATE ON inventario_productos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='inventario_productos';
CREATE TRIGGER IF NOT EXISTS offline_rev_inventario_productos_d AFTER DELETE ON inventario_productos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='inventario_productos';
CREATE TRIGGER IF NOT EXISTS offline_rev_inventario_movimientos_i AFTER INSERT ON inventario_movimientos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='inventario_movimientos';
CREATE TRIGGER IF NOT EXISTS offline_rev_inventario_movimientos_u AFTER UPDATE ON inventario_movimientos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='inventario_movimientos';
CREATE TRIGGER IF NOT EXISTS offline_rev_inventario_movimientos_d AFTER DELETE ON inventario_movimientos
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='inventario_movimientos';
CREATE TRIGGER IF NOT EXISTS offline_rev_recordatorios_i AFTER INSERT ON recordatorios
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='recordatorios';
CREATE TRIGGER IF NOT EXISTS offline_rev_recordatorios_u AFTER UPDATE ON recordatorios
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='recordatorios';
CREATE TRIGGER IF NOT EXISTS offline_rev_recordatorios_d AFTER DELETE ON recordatorios
 FOR EACH ROW UPDATE copia_operativa_revision SET revision=revision+1 WHERE fuente='recordatorios';
