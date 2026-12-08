const { Router } = require('express');
const { requireRole } = require('../middlewares/auth.middleware');
const { SUPERADMIN } = require('../services/tipos-rol');
const smtp = require('../services/configuracion-smtp');

const router = Router();
router.use(requireRole(SUPERADMIN));
router.use((req,res,next)=>{res.set('Cache-Control','no-store');next();});
function respond(handler) {
  return async (req,res) => {
    try { res.json(await handler(req)); }
    catch(e) {
      const status = e.status || (e.code==='ER_NO_SUCH_TABLE'?503:500);
      res.status(status).json({error:e.status ? e.message : status===503 ? 'Falta preparar la tabla de configuración de correo.' : 'No se pudo procesar la configuración de correo.'});
    }
  };
}
router.get('/',respond(async()=>smtp.view(await smtp.current())));
router.put('/',respond(req=>smtp.save(req.body,req.usuario.sub)));
for (const name of ['probar','activar','desactivar'])
  router.post('/'+name,respond(req=>smtp.action(name,req.body?.revision,req.usuario.sub)));
module.exports=router;
