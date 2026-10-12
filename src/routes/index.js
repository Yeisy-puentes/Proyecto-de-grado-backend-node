const { Router } = require('express');
const { authMiddleware } = require('../middlewares/auth.middleware');

const authRoutes = require('./auth.routes');
const clienteRoutes = require('./cliente.routes');
const arregloRoutes = require('./arreglo.routes');
const pagosRoutes = require('./pagos.routes');
const tipoPagoRoutes = require('./tipoPago.routes');
const estadoRoutes = require('./estado.routes');
const rolRoutes = require('./rol.routes');
const usuarioRoutes = require('./usuario.routes');
const reportesRoutes = require('./reportes.routes');
const recordatorioRoutes = require('./recordatorio.routes');

const router = Router();

// Público: login y recuperación de contraseña. Todo lo demás requiere sesión (Bearer token).
router.use('/auth', authRoutes);

router.use(authMiddleware);

router.use('/clientes', clienteRoutes);
router.use('/arreglos', arregloRoutes);
router.use('/pagos', pagosRoutes);
router.use('/tipos-pago', tipoPagoRoutes);
router.use('/estados', estadoRoutes);
router.use('/roles', rolRoutes);
router.use('/usuarios', usuarioRoutes);
router.use('/reportes', reportesRoutes);
router.use('/recordatorios', recordatorioRoutes);

module.exports = router;
