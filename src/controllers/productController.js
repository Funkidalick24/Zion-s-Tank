// Product listing and search with same-denomination default
const { Product, Category, User, Denomination } = require('../models');
const { Op } = require('sequelize');
const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const { isAllowedProductImageUrl } = require('../utils/securityValidation');

// Build sorting
function buildSort(sort) {
  switch ((sort || '').toLowerCase()) {
    case 'price_asc':
      return [['price', 'ASC'], ['createdAt', 'DESC']];
    case 'price_desc':
      return [['price', 'DESC'], ['createdAt', 'DESC']];
    case 'trust_desc':
      return [[{ model: User, as: 'seller' }, 'trust_score', 'DESC'], ['createdAt', 'DESC']];
    case 'newest':
    default:
      return [['createdAt', 'DESC']];
  }
}

// GET /products
// Query: q, categoryId, minPrice, maxPrice, active (true/false), approved (true/false), sort, page, limit, all (true to disable same-denom default)
async function listProducts(req, res) {
  try {
    const {
      q,
      categoryId,
      minPrice,
      maxPrice,
      sort,
      page = '1',
      limit = '20',
      all
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const perPage = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * perPage;

    // Build where clause
    // Public marketplace responses must never expose drafts or inactive listings.
    const where = { isActive: true, isApproved: true };

    // Filter by category
    if (categoryId) {
      const parsedCategoryId = Number(categoryId);
      if (Number.isInteger(parsedCategoryId) && parsedCategoryId > 0) where.categoryId = parsedCategoryId;
    }

    // Filter by price
    if (minPrice || maxPrice) {
      where.price = {};
      if (minPrice) where.price[Op.gte] = Number(minPrice);
      if (maxPrice) where.price[Op.lte] = Number(maxPrice);
    }

    // Public endpoints intentionally ignore client-supplied active/approved flags.
    // Visibility is controlled by moderation and seller account status, never by query parameters.

    // Filter by q (search)
    if (q) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${q}%` } },
        { description: { [Op.iLike]: `%${q}%` } }
      ];
    }

    // Same-denomination default
    const include = [
      {
        model: User,
        as: 'seller',
        where: { isActive: true },
        required: true,
        include: [
          {
            model: Denomination,
            as: 'denomination'
          }
        ]
      },
      {
        model: Category,
        as: 'category'
      }
    ];

    if (req.user && all !== 'true' && req.user.denominationId) {
      include[0].where = { ...include[0].where, denominationId: req.user.denominationId };
    }

    const { count, rows: products } = await Product.findAndCountAll({
      where,
      include,
      limit: perPage,
      offset,
      order: buildSort(sort || 'newest')
    });

    const filteredProducts = products.map(product => ({
      id: product.id,
      sellerId: product.sellerId,
      name: product.name,
      description: product.description,
      price: product.price,
      categoryId: product.categoryId,
      inventoryCount: product.inventoryCount,
      imageUrls: product.imageUrls,
      isActive: product.isActive,
      isApproved: product.isApproved,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
      seller: {
        id: product.seller.id,
        firstName: product.seller.firstName,
        lastName: product.seller.lastName,
        businessName: product.seller.businessName,
        trustScore: product.seller.trustScore,
        isVerified: product.seller.isVerified,
        denominationId: product.seller.denominationId,
        denomination: product.seller.denomination ? {
          id: product.seller.denomination.id,
          name: product.seller.denomination.name
        } : null
      },
      category: product.category ? {
        id: product.category.id,
        name: product.category.name
      } : null
    }));

    // Use the count from Sequelize
    const total = count;
    const paginatedProducts = filteredProducts;

    res.status(200).json({
      success: true,
      products: paginatedProducts,
      pagination: {
        currentPage: pageNum,
        totalPages: Math.ceil(total / perPage),
        total
      },
      sameDenominationDefault: !!(req.user && all !== 'true' && req.user.denominationId),
      info: req.user && all !== 'true' && !req.user.denominationId
        ? 'User has no denomination; no denomination filter applied'
        : undefined
    });
  } catch (err) {
    console.error('listProducts error:', err);
    res.status(500).json({ success: false, message: 'Server error listing products' });
  }
}

// GET /products/:id
async function getProductById(req, res) {
  try {
    const id = req.params.id;
    const product = await Product.findOne({
      where: { id, isActive: true, isApproved: true },
      include: [
        {
          model: User,
          as: 'seller',
          where: { isActive: true },
          required: true,
          include: [
            {
              model: Denomination,
              as: 'denomination'
            }
          ]
        },
        {
          model: Category,
          as: 'category'
        }
      ]
    });

    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

    const productWithIncludes = {
      id: product.id,
      sellerId: product.sellerId,
      name: product.name,
      description: product.description,
      price: product.price,
      categoryId: product.categoryId,
      inventoryCount: product.inventoryCount,
      imageUrls: product.imageUrls,
      isActive: product.isActive,
      isApproved: product.isApproved,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
      seller: {
        id: product.seller.id,
        firstName: product.seller.firstName,
        lastName: product.seller.lastName,
        businessName: product.seller.businessName,
        trustScore: product.seller.trustScore,
        isVerified: product.seller.isVerified,
        denominationId: product.seller.denominationId,
        denomination: product.seller.denomination ? {
          id: product.seller.denomination.id,
          name: product.seller.denomination.name
        } : null
      },
      category: product.category ? {
        id: product.category.id,
        name: product.category.name
      } : null
    };

    // Optional: if same-denomination default should affect detail view listing of related items only; here we just return the item.
    res.status(200).json({ success: true, product: productWithIncludes });
  } catch (err) {
    console.error('getProductById error:', err);
    res.status(500).json({ success: false, message: 'Server error retrieving product' });
  }
}

// Render marketplace page
async function renderMarketplace(req, res, next) {
  try {
    const {
      q,
      category,
      price,
      sort,
      page = '1',
      limit = '20'
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const perPage = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * perPage;

    // Only approved listings from active sellers are visible to marketplace visitors.
    const where = { isActive: true, isApproved: true };

    if (q) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${q}%` } },
        { description: { [Op.iLike]: `%${q}%` } }
      ];
    }

    if (category) {
      const categoryId = Number(category);
      if (Number.isInteger(categoryId) && categoryId > 0) {
        where.categoryId = categoryId;
      }
    }

    if (price) {
      const [min, max] = price.split('-');
      if (min) where.price = { ...where.price, [Op.gte]: Number(min) };
      if (max) where.price = { ...where.price, [Op.lte]: Number(max) };
    }

    const include = [
      {
        model: User,
        as: 'seller',
        where: { isActive: true },
        required: true,
        include: [{ model: Denomination, as: 'denomination' }]
      },
      { model: Category, as: 'category' }
    ];

    const { count, rows: products } = await Product.findAndCountAll({
      where,
      include,
      limit: perPage,
      offset,
      order: buildSort(sort || 'newest')
    });

    const categories = await Category.findAll({ order: [['name', 'ASC']] });

    return res.render('marketplace', {
      title: 'Marketplace',
      user: req.user,
      products,
      categories,
      pagination: {
        currentPage: pageNum,
        totalPages: Math.ceil(count / perPage),
        total: count
      },
      filters: { q, category, price, sort }
    });
  } catch (err) {
    console.error('renderMarketplace error:', err);
    if (!res.headersSent) {
      return res.status(200).render('marketplace', {
        title: 'Marketplace',
        user: req.user,
        products: [],
        categories: [],
        pagination: {
          currentPage: 1,
          totalPages: 1,
          total: 0
        },
        filters: { q: '', category: '', price: '', sort: 'newest' }
      });
    }
  }
}


async function listMyProducts(req, res) {
  try {
    const products = await Product.findAll({
      where: { sellerId: req.user.id },
      include: [{ model: Category, as: 'category' }],
      order: [['createdAt', 'DESC']]
    });
    return res.json({ success: true, products });
  } catch (err) {
    console.error('listMyProducts error:', err);
    return res.status(500).json({ success: false, message: 'Unable to load your listings' });
  }
}

async function createProduct(req, res) {
  try {
    const { name, description, price, categoryId, inventoryCount, imageUrls } = req.body || {};
    const numericPrice = Number(price);
    const numericInventory = inventoryCount === undefined ? 0 : Number(inventoryCount);
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 160) {
      return res.status(400).json({ success: false, message: 'Product name is required and must be 160 characters or fewer.' });
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0 || numericPrice > 100000000) {
      return res.status(400).json({ success: false, message: 'Enter a valid positive price.' });
    }
    if (!Number.isInteger(numericInventory) || numericInventory < 0) {
      return res.status(400).json({ success: false, message: 'Inventory must be a non-negative whole number.' });
    }
    if (description && (typeof description !== 'string' || description.length > 5000)) {
      return res.status(400).json({ success: false, message: 'Description must be 5,000 characters or fewer.' });
    }
    let parsedCategoryId = null;
    if (categoryId !== undefined && categoryId !== null && categoryId !== '') {
      parsedCategoryId = Number(categoryId);
      if (!Number.isInteger(parsedCategoryId) || parsedCategoryId <= 0 || !(await Category.findByPk(parsedCategoryId))) {
        return res.status(400).json({ success: false, message: 'Select a valid category.' });
      }
    }
    const safeImages = Array.isArray(imageUrls) ? imageUrls.slice(0, 5).filter(isAllowedProductImageUrl) : [];
    const product = await Product.create({
      sellerId: req.user.id,
      name: name.trim(),
      description: description ? description.trim() : null,
      price: numericPrice,
      categoryId: parsedCategoryId,
      inventoryCount: numericInventory,
      imageUrls: safeImages,
      isActive: true,
      isApproved: false
    });
    return res.status(201).json({ success: true, message: 'Listing submitted for admin approval.', product });
  } catch (err) {
    console.error('createProduct error:', err);
    return res.status(500).json({ success: false, message: 'Unable to create listing' });
  }
}

async function updateMyProduct(req, res) {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) return res.status(400).json({ success: false, message: 'Invalid product ID.' });
    const product = await Product.findOne({ where: { id: productId, sellerId: req.user.id } });
    if (!product) return res.status(404).json({ success: false, message: 'Listing not found.' });
    const allowed = ['name', 'description', 'price', 'categoryId', 'inventoryCount', 'imageUrls', 'isActive'];
    const updates = {};
    for (const key of allowed) if (Object.prototype.hasOwnProperty.call(req.body || {}, key)) updates[key] = req.body[key];
    if (updates.name !== undefined && (typeof updates.name !== 'string' || !updates.name.trim() || updates.name.trim().length > 160)) return res.status(400).json({ success: false, message: 'Invalid product name.' });
    if (updates.price !== undefined && (!Number.isFinite(Number(updates.price)) || Number(updates.price) <= 0 || Number(updates.price) > 100000000)) return res.status(400).json({ success: false, message: 'Invalid price.' });
    if (updates.inventoryCount !== undefined && (!Number.isInteger(Number(updates.inventoryCount)) || Number(updates.inventoryCount) < 0)) return res.status(400).json({ success: false, message: 'Invalid inventory count.' });
    if (updates.description !== undefined && (typeof updates.description !== 'string' || updates.description.length > 5000)) return res.status(400).json({ success: false, message: 'Description must be 5,000 characters or fewer.' });
    if (updates.isActive !== undefined && typeof updates.isActive !== 'boolean') return res.status(400).json({ success: false, message: 'Invalid listing status.' });
    if (updates.categoryId !== undefined && updates.categoryId !== null && updates.categoryId !== '' && !(await Category.findByPk(Number(updates.categoryId)))) return res.status(400).json({ success: false, message: 'Invalid category.' });
    if (updates.imageUrls !== undefined && (!Array.isArray(updates.imageUrls) || updates.imageUrls.length > 5 || updates.imageUrls.some(url => !isAllowedProductImageUrl(url)))) return res.status(400).json({ success: false, message: 'Provide up to five valid image URLs.' });
    if (updates.name) updates.name = updates.name.trim();
    if (updates.price !== undefined) updates.price = Number(updates.price);
    if (updates.inventoryCount !== undefined) updates.inventoryCount = Number(updates.inventoryCount);
    if (updates.categoryId === '') updates.categoryId = null;
    // Any material edit returns the listing to moderation; sellers cannot approve their own products.
    if (Object.keys(updates).some(key => key !== 'isActive')) { updates.isApproved = false; updates.moderationNote = null; }
    await product.update(updates);
    return res.json({ success: true, message: 'Listing updated. Changes may require approval.', product });
  } catch (err) {
    console.error('updateMyProduct error:', err);
    return res.status(500).json({ success: false, message: 'Unable to update listing' });
  }
}

async function deleteMyProduct(req, res) {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) return res.status(400).json({ success: false, message: 'Invalid product ID.' });
    const product = await Product.findOne({ where: { id: productId, sellerId: req.user.id } });
    if (!product) return res.status(404).json({ success: false, message: 'Listing not found.' });
    await product.update({ isActive: false });
    return res.json({ success: true, message: 'Listing removed from the marketplace.' });
  } catch (err) {
    console.error('deleteMyProduct error:', err);
    return res.status(500).json({ success: false, message: 'Unable to remove listing' });
  }
}

async function uploadProductImage(req, res) {
  try {
    const { image } = req.body || {};
    if (typeof image !== 'string') return res.status(400).json({ success: false, message: 'Image data is required.' });
    const match = image.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) return res.status(400).json({ success: false, message: 'Only PNG, JPEG and WebP images are accepted.' });
    const buffer = Buffer.from(match[2], 'base64');
    if (!buffer.length || buffer.length > 5 * 1024 * 1024) return res.status(413).json({ success: false, message: 'Images must be 5 MB or smaller.' });
    const signatures = {
      png: buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])),
      jpeg: buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
      webp: buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP'
    };
    if (!signatures[match[1]]) return res.status(400).json({ success: false, message: 'The uploaded file does not match its declared image type.' });
    const extension = match[1] === 'jpeg' ? 'jpg' : match[1];
    const directory = process.env.PRODUCT_UPLOAD_DIR || path.join(__dirname, '..', '..', 'public', 'uploads', 'products');
    await fs.mkdir(directory, { recursive: true });
    const filename = crypto.randomUUID() + '.' + extension;
    await fs.writeFile(path.join(directory, filename), buffer, { flag: 'wx', mode: 0o644 });
    return res.status(201).json({ success: true, url: '/uploads/products/' + filename });
  } catch (error) {
    console.error('uploadProductImage error:', error);
    return res.status(500).json({ success: false, message: 'Unable to upload image.' });
  }
}

module.exports = {
  uploadProductImage,
  listProducts,
  getProductById,
  renderMarketplace,
  listMyProducts,
  createProduct,
  updateMyProduct,
  deleteMyProduct
};
