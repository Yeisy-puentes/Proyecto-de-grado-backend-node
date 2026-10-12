const { Router } = require('express');
const controller = require('../controllers/auth.controller');
const { authMiddleware } = require('../middlewares/auth.middleware');

const router = Router();

router.post('/login', controller.login);
router.post('/olvide-contrasena', controller.olvideContrasena);
router.post('/restablecer-contrasena', controller.restablecerContrasena);
router.get('/me', authMiddleware, controller.me);

module.exports = router;
