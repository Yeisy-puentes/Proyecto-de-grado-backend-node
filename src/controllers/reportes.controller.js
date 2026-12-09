const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/reportes.service');
const excelService = require('../services/export/excel.service');
const { leerPagina, paginado, buscar } = require('../utils/paginacion');
const pdfService = require('../services/export/pdf.service');

function rangoDesdeQuery(req) {
  return { desde: req.query.desde, hasta: req.query.hasta, agrupar: req.query.agrupar };
}

function detalleDesdeQuery(req) {
  if (!paginado(req.query) && req.query.buscar === undefined) return undefined;
  return { ...leerPagina(req.query), buscar: buscar(req.query.buscar) };
}

const getResumen = asyncHandler(async (req, res) => {
  res.json(await service.getResumen(rangoDesdeQuery(req)));
});

const getIngresos = asyncHandler(async (req, res) => {
  res.json(await service.getIngresos(rangoDesdeQuery(req), detalleDesdeQuery(req)));
});

const getArreglos = asyncHandler(async (req, res) => {
  res.json(await service.getArreglos(rangoDesdeQuery(req), detalleDesdeQuery(req)));
});

const getClientes = asyncHandler(async (req, res) => {
  res.json(await service.getClientes(rangoDesdeQuery(req), detalleDesdeQuery(req)));
});

const getProductos = asyncHandler(async (req, res) => {
  res.json(await service.getProductos(rangoDesdeQuery(req)));
});

const exportarExcel = asyncHandler(async (req, res) => {
  const tipo = req.query.tipo || 'resumen';
  const data = await service.getDatosPorTipo(tipo, rangoDesdeQuery(req));
  const buffer = await excelService.generarBuffer(tipo, data);

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="reporte-${tipo}-${data.desde}_a_${data.hasta}.xlsx"`);
  res.send(buffer);
});

const exportarPdf = asyncHandler(async (req, res) => {
  const tipo = req.query.tipo || 'resumen';
  const data = await service.getDatosPorTipo(tipo, rangoDesdeQuery(req));

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="reporte-${tipo}-${data.desde}_a_${data.hasta}.pdf"`);
  pdfService.streamPdf(tipo, data, res);
});

module.exports = { getResumen, getIngresos, getArreglos, getClientes, getProductos, exportarExcel, exportarPdf };
