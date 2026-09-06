# Backend Node.js — Gestión de Arreglos Textiles

Backend en JavaScript puro (Node.js + Express) sobre la base de datos MySQL `taller_arreglos`.

## Estructura

```
src/
├── config/        # conexión a MySQL
├── routes/        # definición de endpoints
├── controllers/    # manejo de req/res
├── services/       # lógica de negocio y validaciones
├── repositories/   # queries SQL
├── middlewares/     # manejo de errores y 404
├── utils/
├── app.js
└── server.js
```

## Requisitos

- Node.js 18+
- MySQL con la base de datos `taller_arreglos` creada

## Instalación

```bash
npm install
cp .env.example .env   # y ajustar credenciales de la base de datos
npm run dev             # o: npm start
```

## Endpoints principales

| Recurso        | Base URL             |
|----------------|-----------------------|
| Personas       | `/api/personas`       |
| Arreglos       | `/api/arreglos`       |
| Pagos          | `/api/pagos` (filtro `?id_arreglo=`) |
| Tipos de pago  | `/api/tipos-pago`     |
| Tipos de usuario | `/api/tipos-usuario` |

Cada recurso soporta `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id`.
