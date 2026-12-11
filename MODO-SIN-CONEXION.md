# Sincronización desde Interfajas
Aplicar `sql/migracion_sin_conexion.sql` en la base objetivo de Interfajas antes de usar el modo sin conexión. No renumera ni copia información histórica.

La creación de arreglos reserva la clave por usuario autenticado y guarda la referencia, el arreglo y el abono inicial en la misma transacción. Un reintento idéntico no crea otra fila; una clave con otro contenido devuelve 409. Las ventas y los abonos usan las claves de operación de las rutas existentes; las verificaciones de saldo se realizan con el registro bloqueado. El modo sin conexión no llama rutas de correo ni cambia estados directamente.

Validar siempre en una base de pruebas antes de publicar. No borrar la tabla de operaciones cuando haya clientes sin conexión: podrían tener pendientes que reintentar después de una interrupción.

## Descarga de prueba
`GET /api/sin-conexion/copia` exige sesión y permisos vigentes. Solo está habilitado con `INTERFAJAS_OFFLINE_FIXTURE=1` y la configuración exacta de MariaDB sintética local. Devuelve una copia consistente de proyecciones permitidas, no el esquema ni las cuentas. El rol con Informes recibe las proyecciones financieras necesarias sin importar si tiene permiso de Clientes o Pedidos, pero no sus fichas privadas. No incluye tablas de usuarios, contraseñas, tokens, configuración SMTP ni claves. El formato v2 rechaza explícitamente más de 100.000 filas por proyección o 48 MiB en total; no trunca en silencio. No habilitar el endpoint para bases reales antes de resolver el cifrado, la recuperación y el refresco incremental.

Para altas de clientes offline, aplicar también `sql/migracion_sin_conexion_clientes.sql`. La creación y su comprobante se guardan en una misma transacción; se verifica la cédula/correo y un reintento con el mismo identificador no vuelve a crear la ficha. Esto no modifica el módulo de cuentas de acceso.

Aplicar `sql/migracion_revision_copia_operativa.sql` en la base sintética. Las revisiones se actualizan dentro de las transacciones de los datos y se comparan por proyección autorizada. Si se restaura la base o se hace una importación que salte los disparadores, rotar la época del registro para invalidar copias anteriores. Ensayar carga y contención antes de habilitar para datos reales.

## Diseño acordado para el cifrado

- **Desbloqueo local:** cada cuenta abre solo su copia en un equipo previamente habilitado en línea, con su contraseña de Interfajas. Usar una clave aleatoria por cuenta y equipo, protegida por una clave derivada de la contraseña. No persistir la contraseña ni la clave de datos abierta. Cifrar toda la copia operativa, las respuestas persistidas y la cola privada; no copiar credenciales de otras cuentas.
- **Sincronización propia:** al reconectar, el titular puede iniciar sesión y sincronizar sus cambios sin pasar por un superadministrador. El servidor verifica nuevamente la identidad y los permisos del autor.
- **Sincronización delegada:** solo el rol vigente `Superadministrador`, con autenticación en línea reciente y desde el equipo habilitado, puede remitir la cola cifrada de otra cuenta. El servidor comprueba el rol antes de aceptar o descifrar. El superadministrador no recibe la clave privada del servidor ni obtiene acceso a la copia local ajena. Usar una clave pública del servidor para sellar cada operación y una credencial de firma registrada por cuenta y equipo para verificar su autoría; cifrar no sustituye autenticar el origen.
- **Aplicación:** validar la firma, el equipo, la cuenta de origen y sus permisos vigentes por operación. Usar las mismas reglas de negocio que en línea, sin elevar permisos al rol de quien remite. Conservar dependencias, consecutivos y claves de idempotencia; auditar por separado el autor y el remitente. No descartar operaciones rechazadas, en conflicto o aún no confirmadas.
- **Recuperación y salida a producción:** no borrar una cola anterior al instalar la actualización, cerrar sesión o restablecer una contraseña. Migrar solo después de comprobar que la nueva copia y sus pendientes se pueden recuperar. No habilitar los endpoints de copia o delegación en producción hasta verificar reinicio sin red, aislamiento entre cuentas, rechazo de roles no autorizados, revocación, reintentos, cambio de contraseña y ausencia de datos operativos en claro en los almacenes del navegador.

### Componentes disponibles en la rama de desarrollo

La PWA sella ventas independientes y abonos de pedidos existentes en la misma transacción local que protege la cola. El panel de reenvío valida una sesión en línea de superadministración y publica únicamente sobres cifrados. El servidor de prueba verifica cuenta, equipo, firma e idempotencia. La activación en producción sigue pendiente.

El registro persistente de equipos y retos está en
`sql/migracion_registro_equipos_offline.sql`. La ruta de enrolamiento solo
existe en la base sintética; exige la contraseña actual del titular y una
firma de la instalación. Conocer el identificador del equipo no basta para
asociar otra cuenta. Las claves públicas de instalación y de cuenta por
equipo son inmutables; revocar no elimina las operaciones pendientes. La comprobación del reto debe compartir la misma
transacción con la comprobación de permisos del autor, la escritura de negocio
y el recibo idempotente. El enlace ya existe en el entorno sintético para las operaciones indicadas.
Las pruebas usan tablas temporales o un equipo ficticio que se elimina al terminar; nunca ejecutan la migración en otra base.

El reenvío cifrado de prueba acepta únicamente altas de ventas y abonos de
pedido. Reusa las reglas de las rutas ordinarias y valida permisos vigentes
del autor dentro de la transacción. El reto firmado, la escritura, el recibo
idempotente y la auditoría del autor/remitente se confirman juntos. El ensayo
requiere una llave RSA generada para el proceso de prueba y la base ficticia
dedicada. El panel de navegador no habilita otras operaciones ni conecta el reenvío a producción.

### Claves persistentes y preparación del despliegue

La configuración futura de producción reserva `INTERFAJAS_REENVIO_LLAVE_ACTIVA` y
`INTERFAJAS_REENVIO_LLAVES_JSON` (mapa de ID a llave RSA privada).
El listado de claves de configuración se valida íntegramente y se anuncia
solo la clave pública activa. Las llaves antiguas podrán abrir los sobres
pendientes durante una rotación. No usar la llave temporal de la base sintética,
no subir secretos al repositorio y no retirar una llave que aún proteja
movimientos pendientes. Esta configuración todavía no habilita rutas reales.

Antes de habilitar: respaldar exclusivamente la base de Interfajas, aplicar en
orden las migraciones de dependencias, consecutivos, revisiones y equipos,
comprobar que los roles y las cuentas vigentes limitan la copia a los datos
autorizados y verificar el tratamiento de operaciones imprescindibles que
aún no cubre el reenvío. En rollback, conservar revisiones, llaves y recibos
idempotentes; desactivar nuevas copias/envíos sin borrar operaciones locales.
