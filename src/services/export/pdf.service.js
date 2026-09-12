const PDFDocument = require('pdfkit');
const formatMoney = require('../../utils/formatMoney');

const EMPRESA_NOMBRE = process.env.EMPRESA_NOMBRE || 'Interfajas';
const MARGEN = 40;
const ANCHO_UTIL = 595.28 - MARGEN * 2;

function encabezado(doc, subtitulo) {
  doc.fontSize(18).fillColor('#1e3a8a').text(EMPRESA_NOMBRE, MARGEN, MARGEN);
  doc.fontSize(11).fillColor('#334155').text(subtitulo, MARGEN, MARGEN + 24);
  doc.moveDown(2);
  doc.fillColor('#000000');
}

function dibujarTabla(doc, { titulo, columnas, filas }) {
  if (doc.y > 700) doc.addPage();

  if (titulo) {
    doc.fontSize(13).fillColor('#1e3a8a').text(titulo, MARGEN, doc.y);
    doc.moveDown(0.5);
    doc.fillColor('#000000');
  }

  const anchos = columnas.map((c) => c.width || ANCHO_UTIL / columnas.length);
  const startX = MARGEN;
  let y = doc.y;

  function dibujarFila(valores, { header = false } = {}) {
    if (y > 760) {
      doc.addPage();
      y = MARGEN;
    }
    let x = startX;
    doc.fontSize(9).font(header ? 'Helvetica-Bold' : 'Helvetica');
    if (header) {
      doc.rect(startX, y - 2, anchos.reduce((a, b) => a + b, 0), 16).fill('#1e3a8a');
      doc.fillColor('#ffffff');
    } else {
      doc.fillColor('#000000');
    }
    valores.forEach((valor, idx) => {
      doc.text(String(valor ?? ''), x + 3, y, { width: anchos[idx] - 6, align: columnas[idx].align || 'left' });
      x += anchos[idx];
    });
    doc.fillColor('#000000');
    y += 18;
  }

  dibujarFila(columnas.map((c) => c.header), { header: true });
  filas.forEach((fila) => dibujarFila(columnas.map((c) => (c.money ? formatMoney(fila[c.key]) : fila[c.key]))));

  doc.y = y + 12;
}

function generarResumen(doc, data) {
  encabezado(doc, `Resumen General — ${data.desde} a ${data.hasta}`);

  dibujarTabla(doc, {
    columnas: [
      { header: 'Indicador', key: 'indicador', width: 260 },
      { header: 'Valor', key: 'valor', width: ANCHO_UTIL - 260, align: 'right' },
    ],
    filas: [
      { indicador: 'Arreglos en período', valor: data.totales.arreglos_periodo },
      { indicador: 'Ingresos cobrados', valor: formatMoney(data.totales.cobrado) },
      { indicador: 'Saldo pendiente', valor: formatMoney(data.totales.pendiente) },
      { indicador: 'Clientes activos', valor: data.totales.clientes_activos },
    ],
  });

  dibujarTabla(doc, {
    titulo: 'Arreglos por estado',
    columnas: [{ header: 'Estado', key: 'nombre_estado', width: ANCHO_UTIL / 2 }, { header: 'Total', key: 'total', width: ANCHO_UTIL / 2, align: 'right' }],
    filas: data.porEstado,
  });

  dibujarTabla(doc, {
    titulo: 'Ingresos por mes',
    columnas: [
      { header: 'Mes', key: 'mes', width: ANCHO_UTIL / 3 },
      { header: 'Facturado', key: 'facturado', width: ANCHO_UTIL / 3, align: 'right', money: true },
      { header: 'Cobrado', key: 'cobrado', width: ANCHO_UTIL / 3, align: 'right', money: true },
    ],
    filas: data.ingresosPorMes,
  });
}

function generarIngresos(doc, data) {
  encabezado(doc, `Ingresos — ${data.desde} a ${data.hasta}`);

  dibujarTabla(doc, {
    titulo: 'Detalle de arreglos',
    columnas: [
      { header: 'Ref.', key: 'id_arreglo', width: 40 },
      { header: 'Cliente', key: 'nombre_completo', width: 150 },
      { header: 'Fecha', key: 'fecha_ingreso', width: 80 },
      { header: 'Costo', key: 'valor', width: 90, align: 'right', money: true },
      { header: 'Cobrado', key: 'pagado', width: 90, align: 'right', money: true },
      { header: 'Pendiente', key: 'pendiente', width: 65.28, align: 'right', money: true },
    ],
    filas: data.detalle,
  });

  dibujarTabla(doc, {
    titulo: 'Totales del período',
    columnas: [
      { header: 'Costo total', key: 'valor', width: ANCHO_UTIL / 3, align: 'right', money: true },
      { header: 'Cobrado total', key: 'pagado', width: ANCHO_UTIL / 3, align: 'right', money: true },
      { header: 'Pendiente total', key: 'pendiente', width: ANCHO_UTIL / 3, align: 'right', money: true },
    ],
    filas: [data.totales],
  });

  dibujarTabla(doc, {
    titulo: 'Ingresos vs pendiente por mes',
    columnas: [
      { header: 'Mes', key: 'mes', width: ANCHO_UTIL / 3 },
      { header: 'Cobrado', key: 'cobrado', width: ANCHO_UTIL / 3, align: 'right', money: true },
      { header: 'Pendiente', key: 'pendiente', width: ANCHO_UTIL / 3, align: 'right', money: true },
    ],
    filas: data.porMes,
  });
}

function generarArreglos(doc, data) {
  encabezado(doc, `Arreglos — ${data.desde} a ${data.hasta}`);

  dibujarTabla(doc, {
    titulo: 'Por estado',
    columnas: [{ header: 'Estado', key: 'nombre_estado', width: ANCHO_UTIL / 2 }, { header: 'Total', key: 'total', width: ANCHO_UTIL / 2, align: 'right' }],
    filas: data.porEstado,
  });

  dibujarTabla(doc, {
    titulo: 'Por mes',
    columnas: [{ header: 'Mes', key: 'mes', width: ANCHO_UTIL / 2 }, { header: 'Total', key: 'total', width: ANCHO_UTIL / 2, align: 'right' }],
    filas: data.porMes,
  });

  dibujarTabla(doc, {
    titulo: 'Listado del período',
    columnas: [
      { header: 'Ref.', key: 'id_arreglo', width: 35 },
      { header: 'Cliente', key: 'nombre_completo', width: 120 },
      { header: 'Descripción', key: 'descripcion', width: 160 },
      { header: 'Estado', key: 'nombre_estado', width: 70 },
      { header: 'Recibido', key: 'fecha_ingreso', width: 65 },
      { header: 'Entrega', key: 'fecha_entrega', width: 65.28 },
    ],
    filas: data.listado,
  });
}

function generarClientes(doc, data) {
  encabezado(doc, `Clientes — ${data.desde} a ${data.hasta}`);

  dibujarTabla(doc, {
    titulo: 'Resumen por cliente',
    columnas: [
      { header: 'Cliente', key: 'nombre_completo', width: 160 },
      { header: 'Arreglos', key: 'total_arreglos', width: 60, align: 'right' },
      { header: 'Facturado', key: 'total_facturado', width: 110, align: 'right', money: true },
      { header: 'Cobrado', key: 'total_cobrado', width: 110, align: 'right', money: true },
      { header: 'Saldo', key: 'saldo', width: 75.28, align: 'right', money: true },
    ],
    filas: data.resumenPorCliente,
  });

  dibujarTabla(doc, {
    titulo: 'Todos los clientes registrados',
    columnas: [
      { header: 'Nombre', key: 'nombre_completo', width: 160 },
      { header: 'Cédula', key: 'cedula', width: 100 },
      { header: 'Teléfono', key: 'telefono', width: 100 },
      { header: 'Correo', key: 'correo', width: 155.28 },
    ],
    filas: data.todosClientes,
  });
}

const CONSTRUCTORES = { resumen: generarResumen, ingresos: generarIngresos, arreglos: generarArreglos, clientes: generarClientes };

function streamPdf(tipo, data, res) {
  const doc = new PDFDocument({ margin: MARGEN, size: 'A4' });
  doc.pipe(res);
  CONSTRUCTORES[tipo](doc, data);
  doc.end();
}

module.exports = { streamPdf };
