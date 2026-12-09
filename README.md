# Backend Node.js — Gestión de Arreglos Textiles

Backend en JavaScript puro (Node.js + Express) sobre la base de datos MySQL `taller_arreglos`.

## Estructura

```
src/
├── config/        # conexión a MySQL y transporte de correo (SMTP)
├── routes/        # definición de endpoints
├── controllers/    # manejo de req/res
├── services/       # lógica de negocio, validaciones, correo, exportación
│   └── export/      # generación de Excel (exceljs) y PDF (pdfkit)
├── repositories/   # queries SQL
├── middlewares/     # auth (JWT), manejo de errores y 404
├── utils/
├── app.js
└── server.js
sql/
├── schema.sql                        # esquema completo (para una base de datos nueva)
├── migracion_renombrar_entidades.sql # renombra persona/arreglo/estado/rol/usuario a los nombres actuales
├── migracion_incremental.sql         # cambios a aplicar sobre una BD ya existente (con los nombres actuales)
└── migracion_unificar_tipos_pago.sql # une "Tarjeta débito/crédito" -> Tarjeta y "Transferencia bancaria" -> Transferencia
```

## Requisitos

- Node.js 18+
- MySQL con la base de datos `taller_arreglos` (ver `sql/schema.sql` o `sql/migracion_incremental.sql`)
- Una cuenta de Gmail con "contraseña de aplicación" para el envío de correos

## Instalación

```bash
npm install
cp .env.example .env   # y ajustar credenciales de BD, JWT y SMTP
npm run dev             # o: npm start
```

Si tu base de datos ya tiene las tablas `estados`, `usuarios` y `roles` (esquema actual del proyecto), solo hace falta ejecutar `sql/migracion_incremental.sql` para agregar los métodos de pago Nequi/Daviplata/Otro y el rol Empleado.

## Autenticación

Todas las rutas bajo `/api` requieren un token, excepto `POST /api/auth/login`. Solo hay cuentas de `usuarios` (Administrador/Empleado) — los clientes no inician sesión.

```
POST /api/auth/login    { "correo": "...", "contrasena": "..." }  -> { token, usuario }
GET  /api/auth/me                                                  (requiere Authorization: Bearer <token>)
```

Enviar el token en cada request: `Authorization: Bearer <token>`.

## Endpoints principales

| Recurso        | Base URL             | Notas |
|----------------|-----------------------|-------|
| Auth           | `/api/auth`           | `login` público, resto protegido |
| Usuarios       | `/api/usuarios`       | Solo rol Administrador |
| Roles          | `/api/roles`          | Solo lectura |
| Clientes       | `/api/clientes`       | `GET /?buscar=` para autocompletar por cédula/teléfono/nombre |
| Arreglos       | `/api/arreglos`       | Filtros: `?id_estado=&id_cliente=&fecha_entrega=&q=`. `POST /:id/notificar` reenvía el correo de "listo". `POST` acepta `abono_inicial: { monto, id_tipo_pago, fecha_pago? }` (se guarda junto con el arreglo en una transacción) |
| Estados        | `/api/estados`        | Pendiente, En Proceso, Listo, Entregado |
| Pagos          | `/api/pagos` (filtro `?id_arreglo=`) | Valida que no se pague más del saldo pendiente |
| Tipos de pago  | `/api/tipos-pago`     | Efectivo, Tarjeta, Transferencia, Nequi, Daviplata, Otro |
| Reportes       | `/api/reportes`       | Ver abajo |

Cada recurso CRUD soporta `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id`.

## Notificación de arreglo listo

Cuando un arreglo cambia su `id_estado` al estado **Listo**, el backend envía automáticamente un correo al cliente (campo `correo` de `clientes`) indicando que puede recoger su arreglo. Si tiene saldo pendiente (`valor - suma de pagos`), el correo lo informa explícitamente; si no, confirma que está pagado en su totalidad.

También se puede reenviar manualmente: `POST /api/arreglos/:id/notificar`.

## Reportes y exportación

```
GET /api/reportes/resumen?desde=YYYY-MM-DD&hasta=YYYY-MM-DD&agrupar=dia|semana|mes
GET /api/reportes/ingresos?desde=&hasta=&agrupar=
GET /api/reportes/arreglos?desde=&hasta=&agrupar=
GET /api/reportes/clientes?desde=&hasta=

GET /api/reportes/excel?tipo=resumen|ingresos|arreglos|clientes&desde=&hasta=&agrupar=
GET /api/reportes/pdf?tipo=resumen|ingresos|arreglos|clientes&desde=&hasta=&agrupar=
```

`desde`/`hasta` son opcionales (por defecto, todo el histórico hasta hoy). `agrupar` define cómo se agrupan las series por período: `dia`, `semana` (desde el lunes) o `mes` (por defecto).

- **Ingresos** (dinero cobrado): se calculan con `pagos.fecha_pago`, es decir, cuentan en el día en que se recibió el dinero.
- **Arreglos, saldo pendiente y clientes**: se calculan sobre `arreglos.fecha_ingreso` en el rango; el saldo de cada arreglo es `valor - SUM(pagos.monto)`.

## Variables de entorno

Ver `.env.example`. Resumen:

- `DB_*`: conexión MySQL.
- `JWT_SECRET`, `JWT_EXPIRES_IN`: firma y expiración de los tokens de sesión.
- `SMTP_*`, `MAIL_FROM`, `EMPRESA_NOMBRE`: envío de correos (por defecto configurado para Gmail con contraseña de aplicación).

## Actualización operativa (8 de diciembre de 2026)

- Los arreglos, pedidos, ventas, pagos y medidas operan sobre un esquema único de Interfajas. Los scripts incluidos migran estructura; no incluyen datos de clientes.
- Para una base MariaDB de Interfajas ya inicializada, con las migraciones previas del repositorio y un respaldo verificado, aplicar en este orden las migraciones aditivas de `sql/`: estructura operativa → pagos e historial → pedidos flujo → productos nuevos → catálogo ventas → consecutivos ventas → series documentos → series vigencia abierta → última edición clientes → bajas trabajo → administrador operativo. Revisar en una copia antes de aplicar a otro ambiente; no ejecutar `schema.sql` sobre producción.
- Administrador histórico conserva su clave y se muestra como **Superadministrador**. Solo ese rol puede acceder a Usuarios y Roles. El nuevo Administrador operativo se muestra como **Administrador** y recibe permisos explícitos por módulo. Asignar cuentas desde Usuarios después de verificar los permisos en Roles.
- Pedidos, Productos y Facturas y remisiones tienen permisos separados para ver y gestionar. El correo usa la configuración del entorno; las copias de desarrollo con envío bloqueado no deben sustituir el transporte del servidor.
- Pruebas de permisos: `node --test test/tipos-rol.test.cjs`.

### Configuración centralizada de SMTP
1. Aplica `sql/migracion_configuracion_smtp.sql` **solo** a la base de datos de Interfajas.
2. Configura `INTERFAJAS_SMTP_KEY` (32 bytes en hexadecimal, por ejemplo generados por `openssl rand -hex 32`) y `INTERFAJAS_SMTP_HOSTS` (lista de servidores SMTP exactos y de confianza) en el entorno privado del servicio. Respalda la clave separada de la base y no la subas a Git. Si no se configura la lista, se admite el SMTP_HOST del entorno existente.
3. Entra como superadministrador a **Configuración → Correo**. Guarda un borrador y prueba la conexión. Guardar no enciende el transporte administrado y probar no envía un correo. Activar vuelve a verificar la conexión antes de habilitar únicamente los envíos que se disparen en adelante.
4. Usa TLS directo (465) o STARTTLS obligatorio (587) según el proveedor. Una prueba positiva verifica conexión y autenticación, no aceptación del remitente ni entrega a la bandeja. Para cambiar el servidor, el modo, el puerto o el usuario hay que volver a ingresar la contraseña. Nunca se devuelve por el API.
5. Antes de la primera configuración se mantienen los ajustes SMTP existentes del entorno (si estaban completos); si se guarda un borrador pasa a regir el panel y exige activación explícita. Desactivar desde el panel no vuelve a esos ajustes. No se encolan notificaciones históricas con esta migración.

### Numeración de arreglos y pedidos

Con un respaldo verificado y las escrituras pausadas, ejecuta `sql/migracion_numeros_operativos.sql`
en la base de Interfajas antes de desplegar este backend. El script conserva los números históricos,
numera los registros nuevos ya existentes por orden de creación e inicializa dos contadores
independientes desde el mayor número disponible en cada serie. Se puede volver a ejecutar sin
renumerar registros ni disminuir contadores. La numeración de facturas y remisiones no cambia.
Mantén las escrituras pausadas hasta que el nuevo backend esté activo.

### Módulo de confecciones

Ejecuta `sql/migracion_confecciones.sql` (compatible con MariaDB y MySQL) antes de desplegar.
Crea `tarifas_confeccion`, `confecciones_registro` y `confecciones_pagos`, y agrega la pantalla
**Confecciones** a los permisos:

- `confecciones:ver`: la confeccionista ve los pedidos pendientes o en confección, los marca como
  terminados (el pedido pasa a **Listo** y queda a su nombre con la fecha del día), registra trabajos
  sin pedido y consulta sus registros, el cruce de cuentas y sus pagos.
- `confecciones:gestionar`: la administradora asigna la tarifa de cada producto, registra su propio
  control, revisa el cruce de cuentas y registra los pagos con su forma de pago.

Rutas en `/api/confecciones`: `confeccionistas`, `tarifas`, `pendientes`, `pedidos/:id/terminar`,
`registros`, `cruce`, `pagos` y `resumen`.
