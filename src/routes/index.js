const { Router } = require('express');
const { authMiddleware, moduleAccess } = require('../middlewares/auth.middleware');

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
router.use('/preferencias/paginacion', require('./preferencias-paginacion.routes'));
router.use('/precios-trabajos', require('./precios-trabajos.routes'));
router.use('/configuracion/correo', require('./configuracion-correo.routes'));
router.use('/configuracion/pagos-masivos', require('./pagos-masivos.routes'));
router.use('/series-documentos', require('./series-documentos.routes'));
router.use('/catalogo-productos', require('./catalogo-productos.routes'));
router.use('/ventas-productos', moduleAccess(['pedidos:ver'], ['pedidos:gestionar']), require('./ventas-productos.routes'));
router.use('/pedidos-productos', moduleAccess(['pedidos:ver'], ['pedidos:gestionar']), require('./pedidos-productos.routes'));
router.use('/confecciones', require('./confecciones.routes'));
router.use('/bajas-trabajo', require('./bajas-trabajo.routes'));
router.use('/dashboard-entregas', moduleAccess(['dashboard:ver'], []), require('./dashboard-entregas.routes'));
router.use('/agenda-entregas', moduleAccess(['agenda:ver'], []), require('./agenda-entregas.routes'));
router.use('/medidas-clientes', moduleAccess(['clientes:ver'], ['clientes:gestionar']), require('./medidas.routes'));

router.use('/clientes', moduleAccess(['clientes:ver', 'arreglos:ver'], ['clientes:gestionar']), clienteRoutes);
router.use('/arreglos', moduleAccess(['arreglos:ver', 'dashboard:ver', 'agenda:ver', 'clientes:ver'], ['arreglos:gestionar']), arregloRoutes);
router.use('/pagos', moduleAccess(['arreglos:ver', 'clientes:ver'], ['arreglos:gestionar']), pagosRoutes);
router.use('/tipos-pago', moduleAccess(['arreglos:ver', 'clientes:ver', 'agenda:ver', 'confecciones:gestionar'], []), tipoPagoRoutes);
router.use('/estados', moduleAccess(['arreglos:ver', 'clientes:ver', 'agenda:ver'], []), estadoRoutes);
router.use('/roles', rolRoutes);
router.use('/usuarios', usuarioRoutes);
router.use('/reportes', moduleAccess(['informes:ver'], []), reportesRoutes);
router.use('/recordatorios', moduleAccess(['agenda:ver'], ['agenda:gestionar']), recordatorioRoutes);

module.exports = router;
