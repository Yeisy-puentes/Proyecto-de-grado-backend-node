const PDFDocument = require('pdfkit');
const formatMoney = require('../../utils/formatMoney');
const { nombreAgrupacion, etiquetaPeriodo } = require('../../utils/periodo');

const EMPRESA_NOMBRE = process.env.EMPRESA_NOMBRE || 'Interfajas';
const MARGEN = 40;
const ANCHO_UTIL = 595.28 - MARGEN * 2;

const TAMANO_FUENTE = 9;
const RELLENO_CELDA = 4;
const COLOR_PRIMARIO = '#1e3a8a';
const COLOR_FILA_ALTERNA = '#f1f5f9';
const COLOR_LINEA = '#e2e8f0';

const dos = (n) => String(n).padStart(2, '0');

// dd/mm/aaaa con los componentes locales (sin toISOString, para no correr el día por la zona horaria).
function formatearFecha(valor) {
  if (valor === null || valor === undefined || valor === '') return '—';
  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) return '—';
    return `${dos(valor.getDate())}/${dos(valor.getMonth() + 1)}/${valor.getFullYear()}`;
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(valor));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(valor);
}

function formatearCelda(columna, valor) {
  if (columna.money) return formatMoney(valor);
  if (columna.date) return formatearFecha(valor);
  if (columna.periodo) return etiquetaPeriodo(valor, columna.periodo);
  if (columna.ref) return valor === null || valor === undefined ? '' : `R${valor}`;
  return String(valor ?? '');
}

function limiteInferior(doc) {
  return doc.page.height - doc.page.margins.bottom;
}

function encabezado(doc, subtitulo) {
  doc.font('Helvetica-Bold').fontSize(18).fillColor(COLOR_PRIMARIO).text(EMPRESA_NOMBRE, MARGEN, MARGEN);
  doc.font('Helvetica').fontSize(11).fillColor('#334155').text(subtitulo, MARGEN, MARGEN + 24);
  doc.moveTo(MARGEN, MARGEN + 42).lineTo(MARGEN + ANCHO_UTIL, MARGEN + 42).lineWidth(1).strokeColor(COLOR_PRIMARIO).stroke();
  doc.y = MARGEN + 56;
  doc.fillColor('#000000');
}

function dibujarTabla(doc, { titulo, columnas, filas }) {
  // Los anchos siempre suman exactamente ANCHO_UTIL.
  const definidos = columnas.map((c) => c.width || ANCHO_UTIL / columnas.length);
  const sumaDefinidos = definidos.reduce((a, b) => a + b, 0);
  const anchos = definidos.map((w) => (w * ANCHO_UTIL) / sumaDefinidos);
  const startX = MARGEN;

  function alturaFila(textos, header) {
    doc.font(header ? 'Helvetica-Bold' : 'Helvetica').fontSize(TAMANO_FUENTE);
    const alturaLinea = doc.currentLineHeight(true);
    const maxTexto = textos.reduce(
      (max, texto, idx) => Math.max(max, texto ? doc.heightOfString(texto, { width: anchos[idx] - 6 }) : alturaLinea),
      alturaLinea
    );
    return maxTexto + RELLENO_CELDA * 2;
  }

  function pintarFila(textos, y, alto, { header = false, alterna = false } = {}) {
    if (header) {
      doc.rect(startX, y, ANCHO_UTIL, alto).fill(COLOR_PRIMARIO);
    } else if (alterna) {
      doc.rect(startX, y, ANCHO_UTIL, alto).fill(COLOR_FILA_ALTERNA);
    }
    if (!header) {
      doc.moveTo(startX, y + alto).lineTo(startX + ANCHO_UTIL, y + alto).lineWidth(0.5).strokeColor(COLOR_LINEA).stroke();
    }

    doc.font(header ? 'Helvetica-Bold' : 'Helvetica').fontSize(TAMANO_FUENTE).fillColor(header ? '#ffffff' : '#000000');
    let x = startX;
    textos.forEach((texto, idx) => {
      doc.text(texto, x + 3, y + RELLENO_CELDA, { width: anchos[idx] - 6, align: columnas[idx].align || 'left' });
      x += anchos[idx];
    });
    doc.fillColor('#000000');
  }

  const textosHeader = columnas.map((c) => c.header);
  const altoHeader = alturaFila(textosHeader, true);
  const filasTexto = filas.map((fila) => columnas.map((c) => formatearCelda(c, fila[c.key])));
  const altoPrimera = filasTexto.length ? alturaFila(filasTexto[0], false) : 0;

  // El título solo se queda en esta página si caben debajo el encabezado y al menos una fila.
  let altoTitulo = 0;
  if (titulo) {
    doc.font('Helvetica-Bold').fontSize(13);
    altoTitulo = doc.heightOfString(titulo, { width: ANCHO_UTIL }) + 6;
  }
  if (doc.y + altoTitulo + altoHeader + altoPrimera > limiteInferior(doc)) {
    doc.addPage();
    doc.y = doc.page.margins.top;
  }

  if (titulo) {
    doc.font('Helvetica-Bold').fontSize(13).fillColor(COLOR_PRIMARIO).text(titulo, MARGEN, doc.y, { width: ANCHO_UTIL });
    doc.y += 6;
    doc.fillColor('#000000');
  }

  let y = doc.y;
  pintarFila(textosHeader, y, altoHeader, { header: true });
  y += altoHeader;

  filasTexto.forEach((textos, i) => {
    const alto = alturaFila(textos, false);
    // Una fila nunca se parte: si no cabe, nueva página y se repite el encabezado de la tabla.
    if (y + alto > limiteInferior(doc)) {
      doc.addPage();
      y = doc.page.margins.top;
      pintarFila(textosHeader, y, altoHeader, { header: true });
      y += altoHeader;
    }
    pintarFila(textos, y, alto, { alterna: i % 2 === 1 });
    y += alto;
  });

  doc.x = MARGEN;
  doc.y = y + 18;
}

function rango(data) {
  return `${formatearFecha(data.desde)} a ${formatearFecha(data.hasta)}`;
}

function generarResumen(doc, data) {
  encabezado(doc, `Resumen General — ${rango(data)}`);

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
    titulo: `Ingresos por ${nombreAgrupacion(data.agrupacion)}`,
    columnas: [
      { header: 'Período', key: 'periodo', width: ANCHO_UTIL / 3, periodo: data.agrupacion },
      { header: 'Pagos', key: 'pagos', width: ANCHO_UTIL / 3, align: 'right' },
      { header: 'Cobrado', key: 'cobrado', width: ANCHO_UTIL / 3, align: 'right', money: true },
    ],
    filas: data.ingresosPorPeriodo,
  });
}

function generarIngresos(doc, data) {
  encabezado(doc, `Ingresos — ${rango(data)}`);

  dibujarTabla(doc, {
    titulo: 'Pagos recibidos',
    columnas: [
      { header: 'Fecha', key: 'fecha_pago', width: 70, date: true },
      { header: 'Ref.', key: 'numero_visible', width: 50, ref: true },
      { header: 'Cliente', key: 'nombre_completo', width: 180 },
      { header: 'Método', key: 'tipo_pago', width: 100 },
      { header: 'Monto', key: 'monto', width: 115.28, align: 'right', money: true },
    ],
    filas: data.detalle,
  });

  dibujarTabla(doc, {
    titulo: 'Totales del período',
    columnas: [
      { header: 'Pagos', key: 'pagos', width: ANCHO_UTIL / 2, align: 'right' },
      { header: 'Total cobrado', key: 'cobrado', width: ANCHO_UTIL / 2, align: 'right', money: true },
    ],
    filas: [data.totales],
  });

  dibujarTabla(doc, {
    titulo: `Ingresos por ${nombreAgrupacion(data.agrupacion)}`,
    columnas: [
      { header: 'Período', key: 'periodo', width: ANCHO_UTIL / 3, periodo: data.agrupacion },
      { header: 'Pagos', key: 'pagos', width: ANCHO_UTIL / 3, align: 'right' },
      { header: 'Cobrado', key: 'cobrado', width: ANCHO_UTIL / 3, align: 'right', money: true },
    ],
    filas: data.porPeriodo,
  });

  dibujarTabla(doc, {
    titulo: 'Por método de pago',
    columnas: [
      { header: 'Método', key: 'tipo_pago', width: ANCHO_UTIL / 3 },
      { header: 'Pagos', key: 'pagos', width: ANCHO_UTIL / 3, align: 'right' },
      { header: 'Cobrado', key: 'cobrado', width: ANCHO_UTIL / 3, align: 'right', money: true },
    ],
    filas: data.porTipoPago,
  });
}

function generarArreglos(doc, data) {
  encabezado(doc, `Arreglos — ${rango(data)}`);

  dibujarTabla(doc, {
    titulo: 'Por estado',
    columnas: [{ header: 'Estado', key: 'nombre_estado', width: ANCHO_UTIL / 2 }, { header: 'Total', key: 'total', width: ANCHO_UTIL / 2, align: 'right' }],
    filas: data.porEstado,
  });

  dibujarTabla(doc, {
    titulo: `Por ${nombreAgrupacion(data.agrupacion)}`,
    columnas: [{ header: 'Período', key: 'periodo', width: ANCHO_UTIL / 2, periodo: data.agrupacion }, { header: 'Total', key: 'total', width: ANCHO_UTIL / 2, align: 'right' }],
    filas: data.porPeriodo,
  });

  dibujarTabla(doc, {
    titulo: 'Listado del período',
    columnas: [
      { header: 'Ref.', key: 'numero_visible', width: 42, ref: true },
      { header: 'Cliente', key: 'nombre_completo', width: 115 },
      { header: 'Descripción', key: 'descripcion', width: 170 },
      { header: 'Estado', key: 'nombre_estado', width: 64 },
      { header: 'Recibido', key: 'fecha_ingreso', width: 62, date: true },
      { header: 'Entrega', key: 'fecha_entrega', width: 62.28, date: true },
    ],
    filas: data.listado,
  });
}

function generarClientes(doc, data) {
  encabezado(doc, `Clientes — ${rango(data)}`);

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

function piesDePagina(doc) {
  const ahora = new Date();
  const generado = `Generado el ${formatearFecha(ahora)} ${dos(ahora.getHours())}:${dos(ahora.getMinutes())}`;
  const { start, count } = doc.bufferedPageRange();

  for (let i = start; i < start + count; i += 1) {
    doc.switchToPage(i);
    // El pie va dentro del margen inferior: se anula temporalmente para que pdfkit no cree otra página.
    const margenInferior = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - margenInferior + 14;
    doc.font('Helvetica').fontSize(8).fillColor('#64748b');
    doc.text(generado, MARGEN, y, { width: ANCHO_UTIL / 2, align: 'left', lineBreak: false });
    doc.text(`Página ${i - start + 1} de ${count}`, MARGEN + ANCHO_UTIL / 2, y, { width: ANCHO_UTIL / 2, align: 'right', lineBreak: false });
    doc.page.margins.bottom = margenInferior;
  }
  doc.fillColor('#000000');
}

function generarProductos(doc, data) {
  encabezado(doc, `Ventas de productos — ${rango(data)}`);
  const metricas = [
    { header: 'Unidades', key: 'unidades', width: 64, align: 'right' },
    { header: 'Venta neta', key: 'vendido', width: 100, align: 'right', money: true },
    { header: 'Por conciliar', key: 'sin_importe', width: 74, align: 'right' },
  ];
  const cobrado = { header: 'Cobrado', key: 'cobrado', width: 100, align: 'right', money: true };
  const w = ANCHO_UTIL - 338;
  dibujarTabla(doc, { titulo: 'Totales', columnas: [{ header: 'Partidas', key: 'partidas', width: w }, ...metricas, cobrado], filas: [data.totales] });
  dibujarTabla(doc, { titulo: 'Ventas por fecha de registro y cobros por fecha de pago',
    columnas: [{ header: 'Período', key: 'periodo', width: w, periodo: data.agrupacion }, ...metricas, cobrado], filas: data.periodos });
  dibujarTabla(doc, { titulo: 'Detalle por producto',
    columnas: [{ header: 'Producto', key: 'producto', width: ANCHO_UTIL - 238 }, ...metricas], filas: data.productos });
}

const CONSTRUCTORES = { resumen: generarResumen, ingresos: generarIngresos, arreglos: generarArreglos, clientes: generarClientes, productos: generarProductos };

function streamPdf(tipo, data, res) {
  const doc = new PDFDocument({ margin: MARGEN, size: 'A4', bufferPages: true });
  doc.pipe(res);
  CONSTRUCTORES[tipo](doc, data);
  piesDePagina(doc);
  doc.end();
}

module.exports = { streamPdf };
