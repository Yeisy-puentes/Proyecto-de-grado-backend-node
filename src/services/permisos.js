const { esSuper } = require('./tipos-rol');
const pantallasBase = [
  { clave: 'dashboard', nombre: 'Dashboard', editable: false },
  { clave: 'arreglos', nombre: 'Arreglos', editable: true },
  { clave: 'agenda', nombre: 'Agenda', editable: true },
  { clave: 'clientes', nombre: 'Clientes', editable: true },
  { clave: 'informes', nombre: 'Informes', editable: false },
];
const pantallas = [
  ...pantallasBase,
  { clave: 'pedidos', nombre: 'Pedidos', editable: true },
  { clave: 'productos', nombre: 'Productos', editable: true },
  { clave: 'series-documentos', nombre: 'Facturas y remisiones', editable: true },
  { clave: 'confecciones', nombre: 'Confecciones', editable: true },
];
const legacy = pantallasBase.flatMap(p => [p.clave + ':ver', ...(p.editable ? [p.clave + ':gestionar'] : [])]);
const permitidos = pantallas.flatMap(p => [p.clave + ':ver', ...(p.editable ? [p.clave + ':gestionar'] : [])]);
const allowed = new Set(permitidos);
function normalizar(permisos) {
  if (!Array.isArray(permisos) || permisos.length > allowed.size || permisos.some(p => !allowed.has(p))) {
    throw Object.assign(new Error('Selecciona permisos válidos de las pantallas disponibles.'), { status: 400 });
  }
  const set = new Set(permisos);
  for (const permiso of set) if (permiso.endsWith(':gestionar')) set.add(permiso.split(':')[0] + ':ver');
  return permitidos.filter(p => set.has(p));
}
function efectivos(rol, raw) {
  if (esSuper(rol)) return [...permitidos];
  // Conserva el comportamiento anterior hasta que el admin edite el perfil Empleado.
  if (raw == null) return rol === 'Empleado' ? [...legacy] : [];
  try { return normalizar(typeof raw === 'string' ? JSON.parse(raw) : raw); }
  catch { return []; } // Nunca otorgar acceso ante datos corruptos.
}
module.exports = { pantallas, normalizar, efectivos };
