-- Ejecutar solo en la base dedicada de Interfajas, después de migracion_roles_permisos.sql.
-- No cambia usuarios, contraseñas ni permisos de roles existentes.
-- Administrador es la clave histórica que se presenta como Superadministrador.
START TRANSACTION;
INSERT INTO roles (nombre_rol)
SELECT 'Administrador operativo'
WHERE NOT EXISTS (SELECT 1 FROM roles WHERE nombre_rol = 'Administrador operativo');
INSERT INTO rol_permisos (id_rol, permisos)
SELECT r.id_rol, JSON_ARRAY('series-documentos:ver', 'series-documentos:gestionar')
FROM roles r
WHERE r.nombre_rol = 'Administrador operativo'
  AND NOT EXISTS (SELECT 1 FROM rol_permisos p WHERE p.id_rol = r.id_rol);
COMMIT;
