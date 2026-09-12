const repo = require('../repositories/rol.repository');

async function getAll() {
  return repo.findAll();
}

module.exports = { getAll };
