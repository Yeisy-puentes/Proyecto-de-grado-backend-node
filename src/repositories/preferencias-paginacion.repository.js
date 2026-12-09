const pool = require('../config/db');
const VISTAS = new Set(['arreglos','clientes','productos','pedidos','por-cobrar','pedidos-activos','historial-ventas','historial-arreglos','informes-ajustes','dashboard-entregas']);
const TAMANOS = new Set([5,10,20,50]);

async function porUsuario(idUsuario) {
  const [rows] = await pool.execute('SELECT vista,por_pagina FROM preferencias_paginacion WHERE id_usuario=?',[idUsuario]);
  return Object.fromEntries(rows.filter(r=>VISTAS.has(r.vista)&&TAMANOS.has(r.por_pagina)).map(r=>[r.vista,r.por_pagina]));
}

async function guardar(idUsuario,vista,tamano) {
  await pool.execute(`INSERT INTO preferencias_paginacion(id_usuario,vista,por_pagina) VALUES(?,?,?)
    ON DUPLICATE KEY UPDATE por_pagina=VALUES(por_pagina)`,[idUsuario,vista,tamano]);
}
module.exports={porUsuario,guardar,VISTAS,TAMANOS};
