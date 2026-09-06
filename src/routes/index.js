const { Router } = require('express');

const personaRoutes = require('./persona.routes');
const arregloRoutes = require('./arreglo.routes');
const pagosRoutes = require('./pagos.routes');
const tipoPagoRoutes = require('./tipoPago.routes');
const tipoUsuarioRoutes = require('./tipoUsuario.routes');

const router = Router();

router.use('/personas', personaRoutes);
router.use('/arreglos', arregloRoutes);
router.use('/pagos', pagosRoutes);
router.use('/tipos-pago', tipoPagoRoutes);
router.use('/tipos-usuario', tipoUsuarioRoutes);

module.exports = router;
