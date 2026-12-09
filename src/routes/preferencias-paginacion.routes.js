const {Router}=require('express');
const asyncHandler=require('../utils/asyncHandler');
const repo=require('../repositories/preferencias-paginacion.repository');
const router=Router();

router.put('/:vista',asyncHandler(async(req,res)=>{
  const vista=req.params.vista;
  const body=req.body;
  if(!repo.VISTAS.has(vista)||!body||Object.keys(body).length!==1||!repo.TAMANOS.has(body.porPagina)){
    return res.status(400).json({error:'La vista o el tamaño de página no es válido.'});
  }
  // La cuenta se toma de la sesión validada; no se acepta identidad en el cuerpo.
  await repo.guardar(req.usuario.sub,vista,body.porPagina);
  return res.set('Cache-Control','no-store').json({vista,porPagina:body.porPagina});
}));
module.exports=router;
