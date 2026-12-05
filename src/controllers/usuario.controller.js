const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/usuario.service');

const getAll = asyncHandler(async (req, res) => {
  res.json(await service.getAll());
});

const getById = asyncHandler(async (req, res) => {
  res.json(await service.getById(req.params.id));
});

const create = asyncHandler(async (req, res) => {
  const item = await service.create(req.body);
  res.status(201).json(item);
});

const update = asyncHandler(async (req, res) => {
  res.json(await service.update(req.params.id, req.body, req.usuario.sub));
});

const cambiarPassword = asyncHandler(async (req, res) => {
  res.json(await service.cambiarPassword(req.params.id, req.body.contrasena));
});

const remove = asyncHandler(async (req, res) => {
  await service.remove(req.params.id, req.usuario.sub);
  res.status(204).send();
});

module.exports = { getAll, getById, create, update, cambiarPassword, remove };
