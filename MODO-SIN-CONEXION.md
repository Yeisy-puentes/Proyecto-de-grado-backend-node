# Sincronización desde Interfajas
Aplicar `sql/migracion_sin_conexion.sql` en la base objetivo de Interfajas antes de usar el modo sin conexión. No renumera ni copia información histórica.

La creación de arreglos reserva la clave por usuario autenticado y guarda la referencia, el arreglo y el abono inicial en la misma transacción. Un reintento idéntico no crea otra fila; una clave con otro contenido devuelve 409. Las ventas y los abonos usan las claves de operación de las rutas existentes; las verificaciones de saldo se realizan con el registro bloqueado. El modo sin conexión no llama rutas de correo ni cambia estados directamente.

Validar siempre en una base de pruebas antes de publicar. No borrar la tabla de operaciones cuando haya clientes sin conexión: podrían tener pendientes que reintentar después de una interrupción.
