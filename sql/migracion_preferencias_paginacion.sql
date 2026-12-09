-- Cada cuenta conserva su selección por vista. No se copian preferencias del navegador.
CREATE TABLE IF NOT EXISTS preferencias_paginacion (
  id_usuario INT NOT NULL,
  vista VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  por_pagina TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY(id_usuario,vista),
  CONSTRAINT fk_preferencias_paginacion_usuario FOREIGN KEY(id_usuario) REFERENCES usuarios(id_usuario) ON DELETE CASCADE,
  CONSTRAINT chk_preferencias_paginacion_tamano CHECK(por_pagina IN (5,10,20,50))
) ENGINE=InnoDB;
