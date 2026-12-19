// Product listing and search routes
const express = require('express');
const router = express.Router();

const { listProducts, getProductById, listMyProducts, createProduct, updateMyProduct, deleteMyProduct, uploadProductImage } = require('../controllers/productController');
const { authenticate, optionalAuthenticate } = require('../middleware/auth');

const requireSeller = (req, res, next) => {
  if (!['seller', 'both', 'admin'].includes(req.user.role)) {
    return res.status(403).json({ success: false, message: 'A seller account is required to manage listings.' });
  }
  next();
};

// Public listing with same-denomination default when token is provided
router.get('/products', optionalAuthenticate, listProducts);

// Public product detail (no auth required)
router.get('/products/:id', getProductById);

// Seller-owned listing management. All writes are scoped to the authenticated seller.
router.get('/my/products', authenticate, requireSeller, listMyProducts);
router.post('/my/products/images', authenticate, requireSeller, uploadProductImage);
router.post('/my/products', authenticate, requireSeller, createProduct);
router.put('/my/products/:id', authenticate, requireSeller, updateMyProduct);
router.delete('/my/products/:id', authenticate, requireSeller, deleteMyProduct);

module.exports = router;