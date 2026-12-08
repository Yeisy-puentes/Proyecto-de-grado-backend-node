const { Router } = require('express');
const controller = require('../controllers/usuario.controller');
const { requireRole } = require('../middlewares/auth.middleware');

const router = Router();

router.use(requireRole('Superadministrador'));

router.get('/', controller.getAll);
router.get('/:id', controller.getById);
router.post('/', controller.create);
router.put('/:id', controller.update);
router.put('/:id/password', controller.cambiarPassword);
router.delete('/:id', controller.remove);

module.exports = router;
