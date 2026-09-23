const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/recordatorio.service');

const getAll = asyncHandler(async (req, res) => {
  const { desde, hasta } = req.query;
  res.json(await service.getAll({ desde, hasta }));
});

const getById = asyncHandler(async (req, res) => {
  res.json(await service.getById(req.params.id));
});

const create = asyncHandler(async (req, res) => {
  // El usuario que crea el recordatorio sale del token (req.usuario.sub).
  const item = await service.create(req.body, req.usuario?.sub);
  res.status(201).json(item);
});

const update = asyncHandler(async (req, res) => {
  res.json(await service.update(req.params.id, req.body));
});

const remove = asyncHandler(async (req, res) => {
  await service.remove(req.params.id);
  res.status(204).send();
});

module.exports = { getAll, getById, create, update, remove };
