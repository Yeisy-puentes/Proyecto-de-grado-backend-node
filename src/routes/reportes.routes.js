const { Router } = require('express');
const controller = require('../controllers/reportes.controller');

const router = Router();
const { consultar } = require('../repositories/por-cobrar.repository');
const asyncHandler = require('../utils/asyncHandler');

router.get('/por-cobrar', asyncHandler(async (req,res)=>{
  const { tipo='todos',vista='todos',q='',pagina='1' }=req.query;
  if(!['todos','arreglo','pedido'].includes(tipo)
      ||!['todos','saldo','revisar'].includes(vista)
      ||typeof q!=='string'||q.length>100
      ||typeof pagina!=='string'||!(/^[1-9]\d{0,5}$/).test(pagina)){
    return res.status(400).json({error:'Filtros inválidos para el informe por cobrar.'});
  }
  res.set('Cache-Control','no-store');
  res.json(await consultar({tipo,vista,q:q.trim(),pagina:Number(pagina)}));
}));

router.get('/resumen', controller.getResumen);
router.get('/ingresos', controller.getIngresos);
router.get('/arreglos', controller.getArreglos);
router.get('/clientes', controller.getClientes);
router.get('/productos', controller.getProductos);
router.get('/excel', controller.exportarExcel);
router.get('/pdf', controller.exportarPdf);

module.exports = router;
