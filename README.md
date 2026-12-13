# Interfajas — Backend de gestión de arreglos

API REST para **Interfajas**, empresa de Neiva (Huila, Colombia) que fabrica y arregla fajas posoperatorias y moldeadoras. Antes los arreglos se llevaban a mano; esta aplicación digitaliza todo el proceso:

- Registro de **clientes** y de cada **arreglo** (valor, fecha de entrega, estado).
- Seguimiento por estados: *Pendiente → En proceso → Listo → Entregado*.
- **Pagos y abonos** con varios medios (efectivo, Nequi, Daviplata, transferencia...), validando que no se cobre más del saldo.
- **Correo automático** al cliente cuando su arreglo está listo para recoger.
- **Recordatorios**, recuperación de contraseña por correo y **reportes** exportables a Excel y PDF.
- Acceso con **inicio de sesión (JWT)** y permisos por rol (Administrador / Empleado).

> Este repositorio es el backend. El frontend está en un repositorio aparte (Angular).

## Tecnologías

| Área | Herramientas |
|---|---|
| Lenguaje y framework | JavaScript, Node.js, Express |
| Base de datos | MySQL (`mysql2`, consultas con transacciones) |
| Seguridad | JWT (`jsonwebtoken`), contraseñas cifradas con `bcryptjs`, CORS |
| Correo | Nodemailer (SMTP) |
| Reportes | ExcelJS, PDFKit |
| Despliegue | Servidor web propio · versión en línea: [interfajas.sofuva.com](https://interfajas.sofuva.com) |
| Pruebas de la API | Postman |

## Arquitectura por capas

Cada petición pasa por capas con una sola responsabilidad, así la lógica de negocio no depende de Express ni de la base de datos:

```mermaid
flowchart LR
    C[Cliente / Frontend] -->|HTTP + JWT| R[routes]
    R --> M[middlewares<br/>auth, roles, errores]
    M --> CT[controllers<br/>req / res]
    CT --> S[services<br/>reglas de negocio]
    S --> RP[repositories<br/>consultas SQL]
    RP --> DB[(MySQL)]
    S --> E[correo y exportación<br/>Nodemailer · Excel · PDF]
```

- **routes**: definen los endpoints.
- **controllers**: reciben la petición y devuelven la respuesta, sin lógica de negocio.
- **services**: validaciones y reglas (saldos, cambios de estado, envío de correos).
- **repositories**: únicamente acceso a datos con SQL.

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

Si creas la base de datos con `sql/schema.sql`, queda un usuario de demostración: `admin@ejemplo.com` / `Admin12345*`. Cámbialo antes de usarlo en producción.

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

## Autora

**Yeisy Dayana Puentes Guzman**, estudiante de Ingeniería de Software en la Fundación Escuela Tecnológica de Neiva (FET).
