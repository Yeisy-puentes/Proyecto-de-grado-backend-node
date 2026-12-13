const pool = require('../config/db');
const {trans}=require('../utils/ventas');
const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/cliente.service');
const repo = require('../repositories/cliente.repository');
const {paginado,leerPagina,buscar} = require('../utils/paginacion');

const getAll = asyncHandler(async (req, res) => {
  if(paginado(req.query)){
    const completo=req.usuario.nombre_rol==='Superadministrador'||req.usuario.permisos.includes('clientes:ver');
    const r=await repo.consultarPagina(leerPagina(req.query),buscar(req.query.buscar),completo);
    if(!completo)r.items=r.items.map(({id_cliente,nombre_completo,cedula,telefono})=>({id_cliente,nombre_completo,cedula,telefono}));
    return res.set('Cache-Control','no-store').json(r);
  }
  const rows = req.query.buscar ? await service.search(req.query.buscar) : await service.getAll();
  if (req.usuario.nombre_rol === 'Superadministrador' || req.usuario.permisos.includes('clientes:ver')) return res.json(rows);
  return res.json(rows.map(c => ({
    id_cliente: c.id_cliente, nombre_completo: c.nombre_completo, cedula: c.cedula, telefono: c.telefono,
  })));
});

const getById = asyncHandler(async (req, res) => {
  res.json(await service.getById(req.params.id));
});

const create = asyncHandler(async (req, res) => {
  const item = await service.create(req.body, req.usuario.sub);
  res.status(201).json(item);
});

const update = asyncHandler(async (req, res, next) => {
  if(req.body?.operacion!=null)return trans(pool,res,next,async c=>[200,await service.editarUnaVez(c,req.usuario.sub,req.params.id,req.body)]);
  res.json(await service.update(req.params.id, req.body));
});

const remove = asyncHandler(async (req, res) => {
  await service.remove(req.params.id);
  res.status(204).send();
});

module.exports = { getAll, getById, create, update, remove };
