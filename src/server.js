// Main server file
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const dotenv = require('dotenv');
const path = require('path');
const expressLayouts = require('express-ejs-layouts');

// Load environment variables
dotenv.config();

const routes = require('./routes');
const { optionalAuthenticate } = require('./middleware/auth');
const { renderDirectory } = require('./controllers/directoryController');
const { renderMarketplace } = require('./controllers/productController');
const { renderEvents } = require('./controllers/eventController');

// Create Express app
const app = express();
const PORT = process.env.PORT || 3000;

// Set view engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));
app.use(expressLayouts);
app.set('layout', 'layout');

// Middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      scriptSrcAttr: ["'unsafe-inline'"], // Allow inline event handlers
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdnjs.cloudflare.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"]
    }
  }
})); // Security headers
const configuredOrigins = (process.env.CORS_ORIGINS || '').split(',').map(origin => origin.trim()).filter(Boolean);
const developmentOrigins = process.env.NODE_ENV === 'production' ? [] : ['http://localhost:3000', 'http://127.0.0.1:3000'];
const allowedOrigins = [...new Set([...developmentOrigins, ...configuredOrigins])];
app.use(cors({
  origin(origin, callback) {
    // Same-origin requests are allowed; cross-origin frontends must be configured explicitly.
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS'));
  },
  credentials: false
})); // Same-origin by default; explicitly allow configured frontends only.
app.use(express.json({ limit: '8mb' })); // Includes bounded base64 product image uploads
app.use(express.urlencoded({ extended: true, limit: '100kb', parameterLimit: 1000 })); // Parse URL-encoded bodies

// Page routes
app.get('/', optionalAuthenticate, async (req, res) => {
  try {
    const { User, Event, Product } = require('./models');
    const { Op } = require('sequelize');

    // Get featured data for home page
    const [featuredUsers, upcomingEvents, featuredProducts] = await Promise.all([
      User.findAll({
        where: { isActive: true, isVerified: true },
        limit: 6,
        order: [['trustScore', 'DESC']],
        attributes: ['id', 'businessName', 'businessDescription', 'profileImageUrl', 'trustScore'],
        raw: true
      }),
      Event.findAll({
        where: { eventDate: { [Op.gte]: new Date() } },
        limit: 3,
        order: [['eventDate', 'ASC']],
        attributes: ['id', 'title', 'description', 'eventDate', 'location'],
        raw: true
      }),
      Product.findAll({
        where: { isActive: true, isApproved: true },
        limit: 6,
        order: [['createdAt', 'DESC']],
        attributes: ['id', 'name', 'description', 'price', 'imageUrls'],
        raw: true
      })
    ]);

    const normalizedProducts = featuredProducts.map(product => ({
      ...product,
      imageUrl: Array.isArray(product.imageUrls) ? product.imageUrls[0] : product.imageUrls
    }));

    return res.render('index', {
      title: 'Home',
      user: req.user ? req.user.toJSON() : null,
      featuredUsers,
      upcomingEvents,
      featuredProducts: normalizedProducts
    });
  } catch (err) {
    console.error('Home page error:', err);
    if (!res.headersSent) {
      return res.render('index', { title: 'Home', user: req.user ? req.user.toJSON() : null, featuredUsers: [], upcomingEvents: [], featuredProducts: [] });
    }
  }
});
app.get('/directory', optionalAuthenticate, renderDirectory);
app.get('/marketplace', optionalAuthenticate, renderMarketplace);
app.get('/events', optionalAuthenticate, renderEvents);
app.get('/contact', optionalAuthenticate, (req, res) => res.render('contact', { title: 'Contact Us', user: req.user }));
app.get('/login', optionalAuthenticate, (req, res) => res.render('login', { title: 'Login', user: req.user }));
app.get('/signin', optionalAuthenticate, (req, res) => res.render('login', { title: 'Login', user: req.user }));
app.get('/register', optionalAuthenticate, (req, res) => res.render('register-step1', { title: 'Register - Step 1', user: req.user }));
app.get('/register-step1', optionalAuthenticate, (req, res) => res.render('register-step1', { title: 'Register - Step 1', user: req.user }));
app.get('/register-step2', optionalAuthenticate, (req, res) => res.render('register-step2', { title: 'Register - Step 2', user: req.user }));
app.get('/register-step3', optionalAuthenticate, (req, res) => res.render('register-step3', { title: 'Register - Step 3', user: req.user }));
app.get('/register-step4', optionalAuthenticate, (req, res) => res.render('register-step4', { title: 'Register - Step 4', user: req.user }));
app.get('/signup', optionalAuthenticate, (req, res) => res.render('register-step1', { title: 'Register - Step 1', user: req.user }));
app.get('/profile', optionalAuthenticate, (req, res) => res.render('profile', { title: 'Profile', user: req.user }));
app.get('/dashboard', optionalAuthenticate, (req, res) => res.render('dashboard', { title: 'Member Dashboard', user: req.user }));
app.get('/business/:userId', optionalAuthenticate, async (req, res) => {
  try {
    const { User, Product, Denomination } = require('./models');
    const businessId = Number(req.params.userId);
    if (!Number.isInteger(businessId) || businessId <= 0) return res.status(404).render('error', { title: 'Business not found', user: req.user, message: 'The requested business could not be found.' });
    const business = await User.findOne({
      where: { id: businessId, isActive: true },
      attributes: ['id', 'firstName', 'lastName', 'businessName', 'businessDescription', 'profileImageUrl', 'phoneNumber', 'address', 'isVerified', 'trustScore', 'createdAt', 'role'],
      include: [{ model: Denomination, as: 'denomination', attributes: ['id', 'name'] }]
    });
    if (!business || !business.businessName) return res.status(404).render('error', { title: 'Business not found', user: req.user, message: 'The requested business could not be found.' });
    const products = await Product.findAll({ where: { sellerId: businessId, isActive: true, isApproved: true }, order: [['createdAt', 'DESC']], limit: 24 });
    return res.render('business', { title: business.businessName, user: req.user, business, products });
  } catch (error) {
    console.error('Business page error:', error);
    return res.status(500).render('error', { title: 'Unable to load business', user: req.user, message: 'Please try again later.' });
  }
});
app.get('/admin', optionalAuthenticate, (req, res) => res.render('admin', { title: 'Admin', user: req.user }));
app.get('/offline', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'offline.html')));

// Serve static files from public directory
if (process.env.PRODUCT_UPLOAD_DIR) {
  app.use('/uploads/products', express.static(path.resolve(process.env.PRODUCT_UPLOAD_DIR), { dotfiles: 'deny', index: false, maxAge: '1d' }));
}
app.use(express.static(path.join(__dirname, '..', 'public')));

// Initialize database
const { initializeDatabase } = require('./database/init');

// Routes
app.use('/api', routes);

// 404 handler - must come before error handling middleware
app.use('*', (req, res) => {
  // Check if request expects JSON (API routes)
  if (req.headers.accept && req.headers.accept.includes('application/json')) {
    res.status(404).json({
      success: false,
      message: 'Route not found'
    });
  } else {
    // For web page requests, render a 404 page or redirect to home
    res.status(404).render('error', {
      title: 'Page Not Found',
      user: req.user,
      message: 'The page you are looking for does not exist.'
    });
  }
});

// Error handling middleware - must come LAST
app.use((err, req, res, next) => {
  console.error(err.stack);
  if (!res.headersSent) {
    res.status(500).json({
      success: false,
      message: 'Something went wrong!'
    });
  }
});

// Start server
async function startServer() {
  try {
    // Initialize database (this includes connection test and model sync)
    await initializeDatabase();

    // Start server
    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Unable to start server:', error);
  }
}

// Start server if this file is executed directly
if (require.main === module) {
  startServer();
}

module.exports = app;
