const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/estado.service');

const getAll = asyncHandler(async (req, res) => {
  res.json(await service.getAll());
});

module.exports = { getAll };
