const { Router } = require('express');
const controller = require('../controllers/reportes.controller');

const router = Router();

router.get('/resumen', controller.getResumen);
router.get('/ingresos', controller.getIngresos);
router.get('/arreglos', controller.getArreglos);
router.get('/clientes', controller.getClientes);
router.get('/productos', controller.getProductos);
router.get('/excel', controller.exportarExcel);
router.get('/pdf', controller.exportarPdf);

module.exports = router;
