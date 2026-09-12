const { Router } = require('express');
const controller = require('../controllers/rol.controller');

const router = Router();

router.get('/', controller.getAll);

module.exports = router;
