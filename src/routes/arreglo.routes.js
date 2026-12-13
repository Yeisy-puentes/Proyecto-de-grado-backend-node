const { Router } = require('express');
const controller = require('../controllers/arreglo.controller');

const { requirePermission } = require('../middlewares/auth.middleware');
const router = Router();

router.get('/', controller.getAll);
router.get('/:id', requirePermission('arreglos:ver', 'clientes:ver'), controller.getById);
router.post('/', controller.create);
router.put('/:id', controller.update);
router.delete('/:id', controller.remove);
router.post('/:id/estado', controller.avanzarEstado);
router.post('/:id/notificar', controller.notificar);

module.exports = router;
