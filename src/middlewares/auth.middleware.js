const { verificarToken } = require('../utils/jwt');
const { nombrePublico, SUPERADMIN } = require('../services/tipos-rol');
const { efectivos } = require('../services/permisos');
const usuarioRepo = require('../repositories/usuario.repository');

async function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Token de autenticación requerido' });
  }

  let payload;
  try {
    payload = verificarToken(token);
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }

  // El token sigue siendo válido aunque desactiven al usuario: se confirma en la BD en cada petición.
  try {
    const usuario = await usuarioRepo.findSessionById(payload.sub);
    if (!usuario || !usuario.activo) {
      return res.status(401).json({ error: 'Tu usuario fue desactivado. Inicia sesión con otra cuenta.' });
    }
    req.usuario = { sub: usuario.id_usuario, nombre_completo: usuario.nombre_completo, correo: usuario.correo,
      id_rol: usuario.id_rol, nombre_rol: nombrePublico(usuario.nombre_rol), permisos: efectivos(usuario.nombre_rol, usuario.permisos) };
    req.authenticatedAt = payload.iat;
    next();
  } catch (err) {
    next(err);
  }
}

function requireRole(...rolesPermitidos) {
  return (req, res, next) => {
    if (!req.usuario || !rolesPermitidos.includes(req.usuario.nombre_rol)) {
      return res.status(403).json({ error: 'No tienes permisos para esta acción' });
    }
    next();
  };
}

function requirePermission(...permisos) {
  return (req, res, next) => {
    if (req.usuario && (req.usuario.nombre_rol === SUPERADMIN ||
        permisos.some(p => req.usuario.permisos.includes(p)))) return next();
    return res.status(403).json({ error: 'Tu rol no tiene acceso a esta acción.' });
  };
}

function moduleAccess(read, write) {
  return (req, res, next) => requirePermission(...(
    req.method === 'GET' || req.method === 'HEAD' ? read : write
  ))(req, res, next);
}

module.exports = { authMiddleware, requireRole, requirePermission, moduleAccess };
