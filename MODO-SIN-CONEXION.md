# Sincronización desde Interfajas
Aplicar `sql/migracion_sin_conexion.sql` en la base objetivo de Interfajas antes de usar el modo sin conexión. No renumera ni copia información histórica.

La creación de arreglos reserva la clave por usuario autenticado y guarda la referencia, el arreglo y el abono inicial en la misma transacción. Un reintento idéntico no crea otra fila; una clave con otro contenido devuelve 409. Las ventas y los abonos usan las claves de operación de las rutas existentes; las verificaciones de saldo se realizan con el registro bloqueado. El modo sin conexión no llama rutas de correo ni cambia estados directamente.

Validar siempre en una base de pruebas antes de publicar. No borrar la tabla de operaciones cuando haya clientes sin conexión: podrían tener pendientes que reintentar después de una interrupción.

## Descarga de prueba
`GET /api/sin-conexion/copia` exige sesión y permisos vigentes. Solo está habilitado con `INTERFAJAS_OFFLINE_FIXTURE=1` y la configuración exacta de MariaDB sintética local. Devuelve una copia consistente de proyecciones permitidas, no el esquema ni las cuentas. El rol con Informes recibe las proyecciones financieras necesarias sin importar si tiene permiso de Clientes o Pedidos, pero no sus fichas privadas. No incluye tablas de usuarios, contraseñas, tokens, configuración SMTP ni claves. El formato v2 rechaza explícitamente más de 100.000 filas por proyección o 48 MiB en total; no trunca en silencio. No habilitar el endpoint para bases reales antes de resolver el cifrado, la recuperación y el refresco incremental.

Para altas de clientes offline, aplicar también `sql/migracion_sin_conexion_clientes.sql`. La creación y su comprobante se guardan en una misma transacción; se verifica la cédula/correo y un reintento con el mismo identificador no vuelve a crear la ficha. Esto no modifica el módulo de cuentas de acceso.

Aplicar `sql/migracion_revision_copia_operativa.sql` en la base sintética. Las revisiones se actualizan dentro de las transacciones de los datos y se comparan por proyección autorizada. Si se restaura la base o se hace una importación que salte los disparadores, rotar la época del registro para invalidar copias anteriores. Ensayar carga y contención antes de habilitar para datos reales.
