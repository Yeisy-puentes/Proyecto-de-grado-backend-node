const pool = require('../config/db');

const ARREGLO_EN_RANGO = `
  SELECT
    a.id_arreglo, a.descripcion, a.fecha_ingreso, a.fecha_entrega, a.valor, a.id_cliente,
    p.nombre_completo, p.cedula, p.telefono, p.correo,
    e.nombre_estado,
    COALESCE(pg.pagado, 0) AS pagado,
    (a.valor - COALESCE(pg.pagado, 0)) AS pendiente
  FROM arreglos a
  JOIN clientes p ON p.id_cliente = a.id_cliente
  JOIN estados e ON e.id_estado = a.id_estado
  LEFT JOIN (
    SELECT id_arreglo, SUM(monto) AS pagado FROM pagos GROUP BY id_arreglo
  ) pg ON pg.id_arreglo = a.id_arreglo
  WHERE a.fecha_ingreso BETWEEN ? AND ?
`;

async function getResumenGeneral(desde, hasta) {
  const params = [desde, hasta];

  const [[totales]] = await pool.query(
    `SELECT
       COUNT(*) AS arreglos_periodo,
       COALESCE(SUM(valor), 0) AS valor_total,
       COALESCE(SUM(pagado), 0) AS cobrado,
       COALESCE(SUM(valor - pagado), 0) AS pendiente,
       COUNT(DISTINCT id_cliente) AS clientes_activos
     FROM (${ARREGLO_EN_RANGO}) t`,
    params
  );

  const [porEstado] = await pool.query(
    `SELECT nombre_estado, COUNT(*) AS total FROM (${ARREGLO_EN_RANGO}) t GROUP BY nombre_estado`,
    params
  );

  const [ingresosPorMes] = await pool.query(
    `SELECT DATE_FORMAT(fecha_ingreso, '%Y-%m') AS mes,
            COALESCE(SUM(pagado), 0) AS cobrado,
            COALESCE(SUM(valor), 0) AS facturado
     FROM (${ARREGLO_EN_RANGO}) t
     GROUP BY mes ORDER BY mes`,
    params
  );

  return { totales, porEstado, ingresosPorMes };
}

async function getIngresos(desde, hasta) {
  const params = [desde, hasta];

  const [detalle] = await pool.query(
    `SELECT * FROM (${ARREGLO_EN_RANGO}) t ORDER BY fecha_ingreso DESC`,
    params
  );

  const [porMes] = await pool.query(
    `SELECT DATE_FORMAT(fecha_ingreso, '%Y-%m') AS mes,
            COALESCE(SUM(pagado), 0) AS cobrado,
            COALESCE(SUM(pendiente), 0) AS pendiente
     FROM (${ARREGLO_EN_RANGO}) t
     GROUP BY mes ORDER BY mes`,
    params
  );

  const [[totales]] = await pool.query(
    `SELECT COALESCE(SUM(valor), 0) AS valor,
            COALESCE(SUM(pagado), 0) AS pagado,
            COALESCE(SUM(pendiente), 0) AS pendiente
     FROM (${ARREGLO_EN_RANGO}) t`,
    params
  );

  return { detalle, porMes, totales };
}

async function getArreglosReporte(desde, hasta) {
  const params = [desde, hasta];

  const [porEstado] = await pool.query(
    `SELECT nombre_estado, COUNT(*) AS total FROM (${ARREGLO_EN_RANGO}) t GROUP BY nombre_estado`,
    params
  );

  const [porMes] = await pool.query(
    `SELECT DATE_FORMAT(fecha_ingreso, '%Y-%m') AS mes, COUNT(*) AS total
     FROM (${ARREGLO_EN_RANGO}) t
     GROUP BY mes ORDER BY mes`,
    params
  );

  const [listado] = await pool.query(
    `SELECT id_arreglo, nombre_completo, descripcion, nombre_estado, fecha_ingreso, fecha_entrega
     FROM (${ARREGLO_EN_RANGO}) t
     ORDER BY fecha_ingreso DESC`,
    params
  );

  return { porEstado, porMes, listado };
}

async function getClientesReporte(desde, hasta) {
  const params = [desde, hasta];

  const [topClientes] = await pool.query(
    `SELECT id_cliente, nombre_completo, COUNT(*) AS total_arreglos
     FROM (${ARREGLO_EN_RANGO}) t
     GROUP BY id_cliente, nombre_completo
     ORDER BY total_arreglos DESC
     LIMIT 10`,
    params
  );

  const [resumenPorCliente] = await pool.query(
    `SELECT id_cliente, nombre_completo,
            COUNT(*) AS total_arreglos,
            COALESCE(SUM(valor), 0) AS total_facturado,
            COALESCE(SUM(pagado), 0) AS total_cobrado,
            COALESCE(SUM(pendiente), 0) AS saldo
     FROM (${ARREGLO_EN_RANGO}) t
     GROUP BY id_cliente, nombre_completo
     ORDER BY nombre_completo`,
    params
  );

  const [todosClientes] = await pool.query(
    'SELECT id_cliente, nombre_completo, cedula, telefono, correo FROM clientes ORDER BY nombre_completo'
  );

  return { topClientes, resumenPorCliente, todosClientes };
}

module.exports = { getResumenGeneral, getIngresos, getArreglosReporte, getClientesReporte };
