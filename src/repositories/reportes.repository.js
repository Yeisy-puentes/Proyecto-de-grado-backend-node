const pool = require('../config/db');
const { metadatos, desplazamiento, comoLike } = require('../utils/paginacion');

const ARREGLO_EN_RANGO = `
  SELECT
    a.id_arreglo, CAST(COALESCE(a.numero_operativo,a.referencia_anterior,a.id_arreglo) AS CHAR) AS numero_visible, a.descripcion, a.fecha_ingreso, a.fecha_entrega, a.valor, a.id_cliente,
    p.nombre_completo, p.cedula, p.telefono, p.correo,
    e.nombre_estado,
    COALESCE(pg.pagado, 0) AS pagado,
    IF(a.saldo_verificable AND a.valor>=COALESCE(pg.pagado,0),a.valor - COALESCE(pg.pagado,0),NULL) AS pendiente
  FROM arreglos a
  JOIN clientes p ON p.id_cliente = a.id_cliente
  JOIN estados e ON e.id_estado = a.id_estado
  LEFT JOIN (
    SELECT id_arreglo, SUM(monto) AS pagado FROM pagos GROUP BY id_arreglo
  ) pg ON pg.id_arreglo = a.id_arreglo
  WHERE a.fecha_ingreso BETWEEN ? AND ?
`;

// Los ingresos se cuentan por la fecha en que se recibió el dinero (fecha_pago),
// no por la fecha en que entró el arreglo.
const PAGO_EN_RANGO = `
  SELECT
    pg.id_pago, pg.monto, pg.fecha_pago, pg.id_arreglo, CAST(COALESCE(a.numero_operativo,a.referencia_anterior,a.id_arreglo) AS CHAR) AS numero_visible,
    COALESCE(tp.tipo_pago,'Sin método registrado') AS tipo_pago,
    a.descripcion, a.id_cliente,
    p.nombre_completo
  FROM pagos pg
  LEFT JOIN tipo_pago tp ON tp.id_tipo_pago = pg.id_tipo_pago
  JOIN arreglos a ON a.id_arreglo = pg.id_arreglo
  JOIN clientes p ON p.id_cliente = a.id_cliente
  WHERE pg.fecha_pago BETWEEN ? AND ?
`;

// Clave del período: 'YYYY-MM-DD' (día), lunes de la semana 'YYYY-MM-DD' (semana) o 'YYYY-MM' (mes).
// `agrupacion` ya viene validada por el service, por eso se puede interpolar.
function expresionPeriodo(columna, agrupacion) {
  if (agrupacion === 'dia') return `DATE_FORMAT(${columna}, '%Y-%m-%d')`;
  if (agrupacion === 'semana') return `DATE_FORMAT(DATE_SUB(${columna}, INTERVAL WEEKDAY(${columna}) DAY), '%Y-%m-%d')`;
  return `DATE_FORMAT(${columna}, '%Y-%m')`;
}

async function ingresosPorPeriodo(desde, hasta, agrupacion) {
  const [rows] = await pool.query(
    `SELECT ${expresionPeriodo('fecha_pago', agrupacion)} AS periodo,
            COALESCE(SUM(monto), 0) AS cobrado,
            COUNT(*) AS pagos
     FROM (${PAGO_EN_RANGO}) t
     GROUP BY periodo ORDER BY periodo`,
    [desde, hasta]
  );
  return rows;
}

async function totalesGenerales(desde, hasta) {
  const params = [desde, hasta];

  // arreglos_periodo, pendiente y clientes: arreglos recibidos en el período.
  // cobrado: dinero recibido en el período (pagos por fecha_pago).
  const [[totales]] = await pool.query(
    `SELECT
       COUNT(*) AS arreglos_periodo,
       COALESCE(SUM(valor), 0) AS valor_total,
       (SELECT COALESCE(SUM(monto), 0) FROM pagos WHERE fecha_pago BETWEEN ? AND ?) AS cobrado,
       COALESCE(SUM(pendiente), 0) AS pendiente,
       COUNT(DISTINCT id_cliente) AS clientes_activos
     FROM (${ARREGLO_EN_RANGO}) t`,
    [...params, ...params]
  );

  return totales;
}

async function getResumenGeneral(desde, hasta, agrupacion) {
  const params = [desde, hasta];
  const totales = await totalesGenerales(desde, hasta);
  const [porEstado] = await pool.query(
    `SELECT nombre_estado, COUNT(*) AS total FROM (${ARREGLO_EN_RANGO}) t GROUP BY nombre_estado`,
    params
  );

  const ingresos = await ingresosPorPeriodo(desde, hasta, agrupacion);

  return { totales, porEstado, ingresosPorPeriodo: ingresos };
}

const CODIGO_VISIBLE = "CONCAT('R', LPAD(numero_visible, GREATEST(CHAR_LENGTH(numero_visible), 3), '0'))";

function filtroDetalle(solicitud, columnas) {
  if (!solicitud?.buscar) return { sql: '', valores: [] };
  return {
    sql: 'WHERE (' + columnas.map(columna =>
      `CONVERT(${columna} USING utf8mb4) COLLATE utf8mb4_unicode_ci LIKE ? ESCAPE '='`
    ).join(' OR ') + ')',
    valores: columnas.map(() => comoLike(solicitud.buscar)),
  };
}

async function consultarDetalle({ origen, parametros, columnas, orden, filtro, solicitud, agregados = 'COUNT(*) AS total' }) {
  const valores = [...parametros, ...filtro.valores];
  const desde = `FROM (${origen}) t ${filtro.sql}`;
  const [[totales]] = await pool.execute(`SELECT ${agregados} ${desde}`, valores);
  const total = Number(totales.total);
  const [filas] = total === 0 ? [[]] : await pool.execute(
    `SELECT ${columnas} ${desde} ORDER BY ${orden} LIMIT ? OFFSET ?`,
    [...valores, solicitud.porPagina, desplazamiento(total, solicitud)]
  );
  return { filas, totales, paginacion: metadatos(total, solicitud, filas.length) };
}

async function getIngresos(desde, hasta, agrupacion, solicitud) {
  const params = [desde, hasta];
  const porPeriodo = await ingresosPorPeriodo(desde, hasta, agrupacion);

  const [porTipoPago] = await pool.query(
    `SELECT tipo_pago, COALESCE(SUM(monto), 0) AS cobrado, COUNT(*) AS pagos
     FROM (${PAGO_EN_RANGO}) t
     GROUP BY tipo_pago ORDER BY cobrado DESC`,
    params
  );

  const [[totales]] = await pool.query(
    `SELECT COALESCE(SUM(monto), 0) AS cobrado, COUNT(*) AS pagos
     FROM (${PAGO_EN_RANGO}) t`,
    params
  );

  if (solicitud) {
    const filtro = filtroDetalle(solicitud, [CODIGO_VISIBLE, 'nombre_completo', 'tipo_pago',
      "DATE_FORMAT(fecha_pago,'%d/%m/%y')", "DATE_FORMAT(fecha_pago,'%d/%m/%Y')", "DATE_FORMAT(fecha_pago,'%Y-%m-%d')"]);
    const detalle = await consultarDetalle({
      origen: PAGO_EN_RANGO, parametros: params, columnas: '*', orden: 'fecha_pago DESC, id_pago DESC',
      filtro, solicitud, agregados: 'COUNT(*) AS total, COALESCE(SUM(monto),0) AS cobrado',
    });
    return {
      detalle: detalle.filas, porPeriodo, porTipoPago, totales,
      paginacion: detalle.paginacion,
      totalesFiltrados: { cobrado: detalle.totales.cobrado, pagos: detalle.totales.total },
      totalesPeriodo: await totalesGenerales(desde, hasta),
    };
  }

  const [detalle] = await pool.query(
    `SELECT * FROM (${PAGO_EN_RANGO}) t ORDER BY fecha_pago DESC, id_pago DESC`,
    params
  );
  return { detalle, porPeriodo, porTipoPago, totales };
}

async function getArreglosReporte(desde, hasta, agrupacion, solicitud) {
  const params = [desde, hasta];

  const [porEstado] = await pool.query(
    `SELECT nombre_estado, COUNT(*) AS total FROM (${ARREGLO_EN_RANGO}) t GROUP BY nombre_estado`,
    params
  );

  const [porPeriodo] = await pool.query(
    `SELECT ${expresionPeriodo('fecha_ingreso', agrupacion)} AS periodo, COUNT(*) AS total
     FROM (${ARREGLO_EN_RANGO}) t
     GROUP BY periodo ORDER BY periodo`,
    params
  );

  const columnas = 'id_arreglo, numero_visible, nombre_completo, descripcion, nombre_estado, fecha_ingreso, fecha_entrega';
  const orden = 'fecha_ingreso DESC, id_arreglo DESC';
  if (solicitud) {
    const filtro = filtroDetalle(solicitud, [CODIGO_VISIBLE, 'nombre_completo', 'descripcion', 'nombre_estado',
      "CASE WHEN TRIM(LOWER(nombre_estado)) = 'en proceso' THEN 'En Taller' END"]);
    const detalle = await consultarDetalle({ origen: ARREGLO_EN_RANGO, parametros: params, columnas, orden, filtro, solicitud });
    return { porEstado, porPeriodo, listado: detalle.filas, paginacion: detalle.paginacion, totalesPeriodo: await totalesGenerales(desde, hasta) };
  }

  const [listado] = await pool.query(
    `SELECT ${columnas} FROM (${ARREGLO_EN_RANGO}) t ORDER BY ${orden}`,
    params
  );
  return { porEstado, porPeriodo, listado };
}

const RESUMEN_POR_CLIENTE = `
  SELECT id_cliente, nombre_completo,
         COUNT(*) AS total_arreglos,
         COALESCE(SUM(valor), 0) AS total_facturado,
         COALESCE(SUM(pagado), 0) AS total_cobrado,
         COALESCE(SUM(pendiente), 0) AS saldo
  FROM (${ARREGLO_EN_RANGO}) a
  GROUP BY id_cliente, nombre_completo
`;

async function getClientesReporte(desde, hasta, solicitud, incluirDirectorio = false) {
  const params = [desde, hasta];

  const [topClientes] = await pool.query(
    `SELECT id_cliente, nombre_completo, COUNT(*) AS total_arreglos
     FROM (${ARREGLO_EN_RANGO}) t
     GROUP BY id_cliente, nombre_completo
     ORDER BY total_arreglos DESC, id_cliente
     LIMIT 10`,
    params
  );

  const orden = 'nombre_completo, id_cliente';
  if (solicitud) {
    const filtro = filtroDetalle(solicitud, ['nombre_completo']);
    const detalle = await consultarDetalle({
      origen: RESUMEN_POR_CLIENTE, parametros: params, columnas: '*', orden, filtro, solicitud,
      agregados: `COUNT(*) AS total, COALESCE(SUM(total_arreglos),0) AS total_arreglos,
        COALESCE(SUM(total_facturado),0) AS total_facturado, COALESCE(SUM(total_cobrado),0) AS total_cobrado,
        COALESCE(SUM(saldo),0) AS saldo`,
    });
    const { total, ...totalesFiltrados } = detalle.totales;
    return {
      topClientes, resumenPorCliente: detalle.filas, paginacion: detalle.paginacion, totalesFiltrados,
      totalesPeriodo: await totalesGenerales(desde, hasta),
    };
  }

  const [resumenPorCliente] = await pool.query(`${RESUMEN_POR_CLIENTE} ORDER BY ${orden}`, params);
  if (!incluirDirectorio) return { topClientes, resumenPorCliente };
  const [todosClientes] = await pool.query(
    'SELECT id_cliente, nombre_completo, cedula, telefono, correo FROM clientes ORDER BY nombre_completo, id_cliente'
  );
  return { topClientes, resumenPorCliente, todosClientes };
}

// Ventas según la fecha de registro del pedido. Caja según la fecha de cada pago.
async function getProductosReporte(desde, hasta, agrupacion) {
  const neto = 'CASE WHEN valor >= descuento AND descuento >= 0 THEN valor - descuento END';
  const importes = `COUNT(*) AS partidas, COALESCE(SUM(cantidad), 0) AS unidades,
    COALESCE(SUM(${neto}), 0) AS vendido, COUNT(*) - COUNT(${neto}) AS sin_importe`;
  const filtro = 'fecha_ingreso BETWEEN ? AND ?';
  const params = [desde, hasta];
  const ventasPeriodo = expresionPeriodo('fecha_ingreso', agrupacion);
  const pagosPeriodo = expresionPeriodo('fecha_pago', agrupacion);
  const [totales, periodos, productos] = await Promise.all([
    pool.execute(`SELECT ${importes},
      (SELECT COALESCE(SUM(monto),0) FROM pagos_pedido_producto WHERE fecha_pago BETWEEN ? AND ?) AS cobrado
      FROM pedidos_producto WHERE ${filtro}`, [...params, ...params]),
    pool.execute(`SELECT periodo, SUM(partidas) partidas, SUM(unidades) unidades,
      SUM(vendido) vendido, SUM(cobrado) cobrado, SUM(sin_importe) sin_importe FROM (
        SELECT ${ventasPeriodo} periodo, ${importes}, 0 cobrado FROM pedidos_producto WHERE ${filtro} GROUP BY periodo
        UNION ALL
        SELECT ${pagosPeriodo} periodo, 0 partidas, 0 unidades, 0 vendido, 0 sin_importe, SUM(monto) cobrado
        FROM pagos_pedido_producto WHERE fecha_pago BETWEEN ? AND ? GROUP BY periodo
      ) movimientos GROUP BY periodo ORDER BY periodo DESC`, [...params, ...params]),
    pool.execute(`SELECT COALESCE(NULLIF(TRIM(producto_original), ''), 'Producto sin nombre') producto,
      ${importes} FROM pedidos_producto WHERE ${filtro}
      GROUP BY producto ORDER BY unidades DESC, producto`, params),
  ]);
  return { totales: totales[0][0], periodos: periodos[0], productos: productos[0] };
}

module.exports = { getResumenGeneral, getIngresos, getArreglosReporte, getClientesReporte, getProductosReporte };
