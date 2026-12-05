const handle = require('../utils/asyncHandler');
const service = require('../services/rol.service');
exports.getAll = handle(async (_req, res) => res.json(await service.getAll()));
exports.getCatalogo = (_req, res) => res.json(service.pantallas);
exports.create = handle(async (req, res) => res.status(201).json(await service.save(null, req.body)));
exports.update = handle(async (req, res) => res.json(await service.save(req.params.id, req.body)));
