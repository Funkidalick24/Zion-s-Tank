// Denomination routes
const express = require('express');
const router = express.Router();
const { getAllDenominations, addDenomination } = require('../controllers/denominationController');
const { authenticate, isAdmin } = require('../middleware/auth');

// Public routes
router.get('/', getAllDenominations);
router.post('/', authenticate, isAdmin, addDenomination);

module.exports = router;