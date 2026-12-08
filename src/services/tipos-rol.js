// Se conserva la clave histórica para que un rollback no eleve al administrador operativo.
const SUPERADMIN_DB = 'Administrador';
const ADMIN_OPERATIVO_DB = 'Administrador operativo';
const SUPERADMIN = 'Superadministrador';
const ADMIN_OPERATIVO = 'Administrador';
const esSuper = nombre => nombre === SUPERADMIN_DB;
const nombrePublico = nombre => esSuper(nombre) ? SUPERADMIN
  : nombre === ADMIN_OPERATIVO_DB ? ADMIN_OPERATIVO
  : nombre === SUPERADMIN ? 'Rol reservado' : nombre;
const clave = nombre => nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[\s_-]+/g, '');
const reservados = new Set([SUPERADMIN, ADMIN_OPERATIVO, ADMIN_OPERATIVO_DB].map(clave));
const nombreReservado = nombre => reservados.has(clave(nombre));
module.exports = { SUPERADMIN_DB, ADMIN_OPERATIVO_DB, SUPERADMIN, ADMIN_OPERATIVO, esSuper, nombrePublico, nombreReservado };
