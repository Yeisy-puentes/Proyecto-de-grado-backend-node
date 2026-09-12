const repo = require('../repositories/estado.repository');

async function getAll() {
  return repo.findAll();
}

module.exports = { getAll };
