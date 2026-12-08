-- Las fichas anteriores quedan sin fecha de edición conocida.
ALTER TABLE clientes
  ADD COLUMN IF NOT EXISTS modificado_en TIMESTAMP(6) NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP(6),
  ADD INDEX IF NOT EXISTS idx_clientes_modificado (modificado_en, id_cliente);
