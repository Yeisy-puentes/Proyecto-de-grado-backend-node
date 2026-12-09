-- Aplicar después de migracion_series_documentos.sql. Se conservan las fechas ya registradas.
ALTER TABLE series_documento MODIFY COLUMN hasta DATE NULL;
