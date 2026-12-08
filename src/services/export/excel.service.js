const ExcelJS = require('exceljs');
const { nombreAgrupacion, etiquetaPeriodo } = require('../../utils/periodo');

const MONEY_FORMAT = '"$"#,##0';
const DATE_FORMAT = 'dd/mm/yyyy';

function conEtiqueta(filas, agrupacion) {
  return filas.map((f) => ({ ...f, periodo: etiquetaPeriodo(f.periodo, agrupacion) }));
}

// Excel guarda la fecha en UTC: se rearma a medianoche UTC con el día local para que no arrastre hora ni se corra de día.
function aFechaExcel(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) return null;
    return new Date(Date.UTC(valor.getFullYear(), valor.getMonth(), valor.getDate()));
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(valor));
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : valor;
}

function estilarEncabezado(row) {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  row.alignment = { vertical: 'middle' };
}

function agregarTabla(sheet, { titulo, columnas, filas }) {
  if (titulo) {
    const filaTitulo = sheet.addRow([titulo]);
    filaTitulo.font = { bold: true, size: 13 };
    sheet.addRow([]);
  }

  const headerRow = sheet.addRow(columnas.map((c) => c.header));
  estilarEncabezado(headerRow);

  filas.forEach((fila) => {
    const row = sheet.addRow(columnas.map((c) => {
      const valor = fila[c.key];
      if (c.date) return aFechaExcel(valor);
      // MySQL serializes DECIMAL as text. Keep known amounts numeric in Excel,
      // and leave an unknown amount blank rather than converting it to zero.
      if (c.money && valor != null && String(valor).trim() !== '') {
        const monto = Number(valor);
        if (Number.isFinite(monto)) return monto;
      }
      return valor;
    }));
    columnas.forEach((c, idx) => {
      if (c.money) row.getCell(idx + 1).numFmt = MONEY_FORMAT;
      if (c.date) row.getCell(idx + 1).numFmt = DATE_FORMAT;
    });
  });

  sheet.columns.forEach((col, idx) => {
    col.width = Math.max(columnas[idx]?.width || 14, 12);
  });

  sheet.addRow([]);
}

function sheetResumen(workbook, data) {
  const sheet = workbook.addWorksheet('Resumen General');
  agregarTabla(sheet, {
    titulo: `Resumen del período ${data.desde} a ${data.hasta}`,
    columnas: [
      { header: 'Indicador', key: 'indicador', width: 28 },
      { header: 'Valor', key: 'valor', width: 18, money: false },
    ],
    filas: [
      { indicador: 'Arreglos en período', valor: data.totales.arreglos_periodo },
      { indicador: 'Ingresos cobrados', valor: Number(data.totales.cobrado) },
      { indicador: 'Saldo pendiente', valor: Number(data.totales.pendiente) },
      { indicador: 'Clientes activos', valor: data.totales.clientes_activos },
    ],
  });

  agregarTabla(sheet, {
    titulo: 'Arreglos por estado',
    columnas: [
      { header: 'Estado', key: 'nombre_estado', width: 20 },
      { header: 'Total', key: 'total', width: 12 },
    ],
    filas: data.porEstado,
  });

  agregarTabla(sheet, {
    titulo: `Ingresos por ${nombreAgrupacion(data.agrupacion)}`,
    columnas: [
      { header: 'Período', key: 'periodo', width: 24 },
      { header: 'Pagos', key: 'pagos', width: 10 },
      { header: 'Cobrado', key: 'cobrado', width: 16, money: true },
    ],
    filas: conEtiqueta(data.ingresosPorPeriodo, data.agrupacion),
  });
}

function sheetIngresos(workbook, data) {
  const sheet = workbook.addWorksheet('Ingresos');
  agregarTabla(sheet, {
    titulo: `Pagos recibidos ${data.desde} a ${data.hasta}`,
    columnas: [
      { header: 'Fecha de pago', key: 'fecha_pago', width: 14, date: true },
      { header: 'Referencia', key: 'numero_visible', width: 12 },
      { header: 'Cliente', key: 'nombre_completo', width: 24 },
      { header: 'Método', key: 'tipo_pago', width: 16 },
      { header: 'Monto', key: 'monto', width: 14, money: true },
    ],
    filas: data.detalle,
  });

  agregarTabla(sheet, {
    titulo: 'Total del período',
    columnas: [
      { header: 'Pagos', key: 'pagos', width: 12 },
      { header: 'Total cobrado', key: 'cobrado', width: 16, money: true },
    ],
    filas: [data.totales],
  });

  agregarTabla(sheet, {
    titulo: `Ingresos por ${nombreAgrupacion(data.agrupacion)}`,
    columnas: [
      { header: 'Período', key: 'periodo', width: 24 },
      { header: 'Pagos', key: 'pagos', width: 10 },
      { header: 'Cobrado', key: 'cobrado', width: 16, money: true },
    ],
    filas: conEtiqueta(data.porPeriodo, data.agrupacion),
  });

  agregarTabla(sheet, {
    titulo: 'Ingresos por método de pago',
    columnas: [
      { header: 'Método', key: 'tipo_pago', width: 24 },
      { header: 'Pagos', key: 'pagos', width: 10 },
      { header: 'Cobrado', key: 'cobrado', width: 16, money: true },
    ],
    filas: data.porTipoPago,
  });
}

function sheetArreglos(workbook, data) {
  const sheet = workbook.addWorksheet('Arreglos');
  agregarTabla(sheet, {
    titulo: `Arreglos por estado ${data.desde} a ${data.hasta}`,
    columnas: [
      { header: 'Estado', key: 'nombre_estado', width: 20 },
      { header: 'Total', key: 'total', width: 12 },
    ],
    filas: data.porEstado,
  });

  agregarTabla(sheet, {
    titulo: `Arreglos por ${nombreAgrupacion(data.agrupacion)}`,
    columnas: [
      { header: 'Período', key: 'periodo', width: 24 },
      { header: 'Total', key: 'total', width: 12 },
    ],
    filas: conEtiqueta(data.porPeriodo, data.agrupacion),
  });

  agregarTabla(sheet, {
    titulo: 'Listado del período',
    columnas: [
      { header: 'Referencia', key: 'numero_visible', width: 12 },
      { header: 'Cliente', key: 'nombre_completo', width: 24 },
      { header: 'Descripción', key: 'descripcion', width: 30 },
      { header: 'Estado', key: 'nombre_estado', width: 16 },
      { header: 'Recibido', key: 'fecha_ingreso', width: 14, date: true },
      { header: 'Entrega', key: 'fecha_entrega', width: 14, date: true },
    ],
    filas: data.listado,
  });
}

function sheetClientes(workbook, data) {
  const sheet = workbook.addWorksheet('Clientes');
  agregarTabla(sheet, {
    titulo: `Resumen por cliente ${data.desde} a ${data.hasta}`,
    columnas: [
      { header: 'Cliente', key: 'nombre_completo', width: 24 },
      { header: 'Arreglos', key: 'total_arreglos', width: 12 },
      { header: 'Total facturado', key: 'total_facturado', width: 16, money: true },
      { header: 'Total cobrado', key: 'total_cobrado', width: 16, money: true },
      { header: 'Saldo', key: 'saldo', width: 16, money: true },
    ],
    filas: data.resumenPorCliente,
  });

  agregarTabla(sheet, {
    titulo: 'Todos los clientes registrados',
    columnas: [
      { header: 'Nombre', key: 'nombre_completo', width: 24 },
      { header: 'Cédula', key: 'cedula', width: 16 },
      { header: 'Teléfono', key: 'telefono', width: 16 },
      { header: 'Correo', key: 'correo', width: 26 },
    ],
    filas: data.todosClientes,
  });
}

function sheetProductos(workbook, data) {
  const sheet = workbook.addWorksheet('Ventas de productos');
  const metricas = [
    { header: 'Partidas', key: 'partidas' },
    { header: 'Unidades registradas', key: 'unidades', width: 22 },
    { header: 'Venta neta registrada', key: 'vendido', money: true, width: 23 },
    { header: 'Partidas por conciliar', key: 'sin_importe', width: 23 },
  ];
  const cobrado = { header: 'Cobrado', key: 'cobrado', money: true, width: 18 };
  const normalizar = filas => filas.map(f => ({...f, partidas: Number(f.partidas), unidades: Number(f.unidades), sin_importe: Number(f.sin_importe)}));
  agregarTabla(sheet, { titulo: `Totales del ${data.desde} al ${data.hasta}`, columnas: [...metricas,cobrado], filas: normalizar([data.totales]) });
  agregarTabla(sheet, { titulo: 'Ventas por fecha de registro y cobros por fecha de pago',
    columnas: [{ header: 'Período', key: 'periodo', width: 25 }, ...metricas, cobrado],
    filas: normalizar(conEtiqueta(data.periodos, data.agrupacion)) });
  agregarTabla(sheet, { titulo: 'Detalle por producto',
    columnas: [{ header: 'Producto', key: 'producto', width: 45 }, ...metricas], filas: normalizar(data.productos) });
}

const CONSTRUCTORES = { resumen: sheetResumen, ingresos: sheetIngresos, arreglos: sheetArreglos, clientes: sheetClientes, productos: sheetProductos };

async function generarBuffer(tipo, data) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = process.env.EMPRESA_NOMBRE || 'Interfajas';
  workbook.created = new Date();

  CONSTRUCTORES[tipo](workbook, data);

  return workbook.xlsx.writeBuffer();
}

module.exports = { generarBuffer };
