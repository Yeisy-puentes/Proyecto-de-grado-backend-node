-- Ejecutar únicamente en la base de Interfajas, antes de actualizar el backend.
-- No modifica los usuarios ni los roles existentes. Compatible con MariaDB 10.6.
CREATE TABLE IF NOT EXISTS rol_permisos (
  id_rol INT NOT NULL,
  permisos JSON NOT NULL,
  PRIMARY KEY (id_rol),
  CONSTRAINT fk_rol_permisos_role FOREIGN KEY (id_rol) REFERENCES roles (id_rol) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
