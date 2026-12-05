const { Router } = require('express');
const controller = require('../controllers/cliente.controller');

const { requirePermission } = require('../middlewares/auth.middleware');
const router = Router();

router.get('/', controller.getAll);
router.get('/:id', requirePermission('clientes:ver'), controller.getById);
router.post('/', controller.create);
router.put('/:id', controller.update);
router.delete('/:id', controller.remove);

module.exports = router;
