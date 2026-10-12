const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/arreglo.service');

const getAll = asyncHandler(async (req, res) => {
  const { id_estado, id_cliente, fecha_entrega, q } = req.query;
  res.json(await service.getAll({ id_estado, id_cliente, fecha_entrega, q }));
});

const getById = asyncHandler(async (req, res) => {
  res.json(await service.getById(req.params.id));
});

const create = asyncHandler(async (req, res) => {
  // El usuario que registra el arreglo sale del token (req.usuario.sub), no del body.
  const item = await service.create({ ...req.body, id_usuario: req.usuario?.sub ?? null });
  res.status(201).json(item);
});

const update = asyncHandler(async (req, res) => {
  res.json(await service.update(req.params.id, req.body));
});

const remove = asyncHandler(async (req, res) => {
  await service.remove(req.params.id);
  res.status(204).send();
});

const notificar = asyncHandler(async (req, res) => {
  res.json(await service.notificarListo(req.params.id));
});

module.exports = { getAll, getById, create, update, remove, notificar };
