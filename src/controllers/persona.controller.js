const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/persona.service');

const getAll = asyncHandler(async (req, res) => {
  if (req.query.buscar) {
    return res.json(await service.search(req.query.buscar));
  }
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
  res.json(await service.update(req.params.id, req.body));
});

const remove = asyncHandler(async (req, res) => {
  await service.remove(req.params.id);
  res.status(204).send();
});

module.exports = { getAll, getById, create, update, remove };
