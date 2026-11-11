require('dotenv').config({ path: require('path').join(__dirname, '.env') });

// CRITICAL: Validate JWT_SECRET in production
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  console.error('❌ FATAL: JWT_SECRET must be defined in production environment');
  console.error('   Set JWT_SECRET in your .env file or environment variables');
  process.exit(1);
}

if (!process.env.JWT_SECRET) {
  console.warn('⚠️  WARNING: JWT_SECRET not set. Using fallback for development only.');
  console.warn('   This is insecure and should NEVER be used in production!');
}

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const databaseService = require('./config/database');
const Users = require('./models/Users');
const bcrypt = require('bcryptjs');

// Import routes
const authRoutes = require('./routes/auth');
const kidsProgram2Routes = require('./routes/kidsProgram');
const contactRoutes = require('./routes/contact');
const articlesRoutes = require('./routes/articles');
const notificationRoutes = require('./routes/notifications');
const publicAnnouncementRoutes = require('./routes/publicAnnouncements');
const libraryRoutes = require('./routes/library');
const orthodoxLibraryRoutes = require('./routes/orthodoxLibrary');
const volunteerProfileRoutes = require('./routes/volunteerProfiles');
const documentsRoutes = require('./routes/documents');
const certificatesRoutes = require('./routes/certificates');
const webhookRoutes = require('./routes/webhooks');
// CMS routes
const membersRoutes = require('./routes/members');
const accountingRoutes = require('./routes/accounting');
const inventoryRoutes = require('./routes/inventory');
const reportsRoutes = require('./routes/reports');
const taskRoutes = require('./routes/tasks');
const promiseRoutes = require('./routes/promises');
const memberContributionsRoutes = require('./routes/memberContributions');
const userManagementRoutes = require('./routes/userManagement');
const signaturesRoutes = require('./routes/signatures');
const memberCardsRoutes = require('./routes/memberCards');
const paymentRoutes = require('./routes/payments');

// Initialize express
const app = express();
const PORT = process.env.PORT || 3001;
const isDevelopment = process.env.NODE_ENV === 'development';
const isProduction = process.env.NODE_ENV === 'production';

// Connect to MongoDB
databaseService.connect();

// CORS configuration - Updated for front-admin Static Web App
const allowedOrigins = [
// Production domains
'https://erotc.org',
'https://www.erotc.org',
'https://cms.erotc.org',
// Azure Static Web Apps domains
'https://agreeable-plant-06f731700.2.azurestaticapps.net', // Admin panel
'https://ashy-cliff-058ad9c00.1.azurestaticapps.net', // Public website
'https://salmon-wave-03a997b1e.azurestaticapps.net', // Orthodox Library SWA
'https://cms-system-czggf5bjhxgkacat.australiaeast-01.azurewebsites.net', // Backend (self)
'https://library.erotc.org', // Orthodox Library (custom domain)
// Local development
'http://localhost:3000',
'http://localhost:3001',
'http://localhost:5500',
'http://localhost:8080',
'http://127.0.0.1:3000',
'http://127.0.0.1:3001',
'http://127.0.0.1:5500',
'http://127.0.0.1:8080'
];

console.log('🔄 Environment:', process.env.NODE_ENV);
console.log('🔄 Allowed CORS origins:', allowedOrigins);

app.use(cors({
origin: function(origin, callback) {
console.log('🔍 CORS request from origin:', origin);
    
// Allow requests with no origin (like mobile apps, Postman, same-origin, or file://)
if (!origin || origin === 'null') {
console.log('✅ CORS: Allowing request with no/null origin');
return callback(null, true);
}

// Allow localhost in development
if (isDevelopment && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
console.log('✅ CORS: Allowing localhost in development');
return callback(null, true);
}

// Check if origin is in allowed list
if (allowedOrigins.includes(origin)) {
console.log('✅ CORS: Origin is in allowed list');
return callback(null, true);
}

// Also allow any azurestaticapps.net domain (for staging environments)
if (origin.includes('azurestaticapps.net')) {
console.log('✅ CORS: Allowing Azure Static Web Apps domain');
return callback(null, true);
}

console.log('❌ CORS: Blocked origin:', origin);
callback(new Error('CORS policy does not allow access from origin: ' + origin), false);
},
credentials: true,
methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
exposedHeaders: ['Content-Length', 'X-Request-Id'],
maxAge: 86400 // 24 hours
}));

// Security middleware
app.use(helmet({
contentSecurityPolicy: isProduction ? {
directives: {
defaultSrc: ["'self'"],
styleSrc: ["'self'", "'unsafe-inline'"],
scriptSrc: ["'self'", "'unsafe-inline'"],
imgSrc: ["'self'", "data:", "https:"],
connectSrc: ["'self'"],
}
} : false,
crossOriginEmbedderPolicy: false,
crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// Additional security headers
app.use((req, res, next) => {
  // Strict Transport Security (HSTS)
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  
  // X-Content-Type-Options
  res.setHeader('X-Content-Type-Options', 'nosniff');
  
  // X-Frame-Options
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  
  // X-XSS-Protection
  res.setHeader('X-XSS-Protection', '1; mode=block');
  
  // Referrer Policy
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  // Permissions Policy
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  
  next();
});

// Trust proxy
app.set('trust proxy', 1);

// Explicit OPTIONS handler for all routes (preflight requests)
app.options('*', cors({
  origin: function(origin, callback) {
    if (!origin || allowedOrigins.includes(origin) || (origin && origin.includes('azurestaticapps.net'))) {
      return callback(null, true);
    }
    callback(new Error('CORS not allowed'), false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
}));

// Rate limiting - more lenient in development
const limiter = rateLimit({
windowMs: 15 * 60 * 1000,
max: isDevelopment ? 1000 : 100, // Higher limit for development
standardHeaders: true,
legacyHeaders: false,
skip: (req) => {
// Skip rate limiting for health checks and development
return req.path === '/api/health' || (isDevelopment && req.ip === '::1');
},
message: {
status: 429,
error: 'Too many requests, please try again later.'
}
});
app.use(limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Check if directories exist first
const websitePath = path.join(__dirname, '../frontend-website');
const adminPath = path.join(__dirname, '../frontend-admin');
const kidsAdminPath = path.join(__dirname, '../../church-website/frontend/kids-admin');

console.log('📁 Checking static file directories:');
console.log(`   Website exists: ${fs.existsSync(websitePath)} - ${websitePath}`);
console.log(`   Admin exists: ${fs.existsSync(adminPath)} - ${adminPath}`);
console.log(`   Kids Admin exists: ${fs.existsSync(kidsAdminPath)} - ${kidsAdminPath}`);

if (!fs.existsSync(websitePath)) {
console.error('❌ ERROR: Website frontend directory not found!');
// Create a simple fallback
if (isDevelopment) {
fs.mkdirSync(websitePath, { recursive: true });
fs.writeFileSync(path.join(websitePath, 'index.html'), '<h1>Website under construction</h1>');
fs.writeFileSync(path.join(websitePath, '404.html'), '<h1>Page not found</h1>');
}
}

if (!fs.existsSync(adminPath)) {
console.error('❌ ERROR: Admin frontend directory not found!');
if (isDevelopment) {
fs.mkdirSync(adminPath, { recursive: true });
fs.writeFileSync(path.join(adminPath, 'admin.html'), '<h1>Admin Panel</h1>');
}
} else {
// Debug what's actually in the frontend-admin directory
console.log('📁 Contents of admin directory:');
try {
const adminFiles = fs.readdirSync(adminPath);
console.log('   Files:', adminFiles.slice(0, 10)); // Show first 10 files

// Check for common files
const hasIndexHtml = adminFiles.includes('index.html');
const hasAdminHtml = adminFiles.includes('admin.html');
const hasCmsHtml = adminFiles.includes('cms.html');
console.log(`   Has index.html: ${hasIndexHtml}`);
console.log(`   Has admin.html: ${hasAdminHtml}`);
console.log(`   Has cms.html: ${hasCmsHtml}`);

if (hasIndexHtml && hasAdminHtml) {
console.log('✅ Both index.html and admin.html found - using index.html for /admin (Church Management), admin.html available for other uses');
} else if (hasIndexHtml && !hasAdminHtml) {
console.log('✅ Detected SPA structure (index.html present, no admin.html)');
console.log('👉 Will serve index.html for /admin and /cms routes');
}
} catch (err) {
console.error('   Error reading admin directory:', err.message);
}
}

// ================= FRONTEND ROUTE HANDLERS (BEFORE STATIC MIDDLEWARE) =================
// These must come BEFORE static middleware to override default file serving

// Main website
app.get('/', (req, res) => {
    res.sendFile(path.join(websitePath, 'index.html'));
});

// Serve static files FIRST (before any routing)
app.use(express.static(websitePath));

// Add explicit MIME type for CSS files to fix MIME type issues
app.use('/admin', (req, res, next) => {
    if (req.path.endsWith('.css')) {
        res.setHeader('Content-Type', 'text/css');
    }
    next();
}, express.static(adminPath)); // Church Management System

app.use('/cms', express.static(kidsAdminPath)); // Kids Program Admin
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ---------- ORTHODOX LIBRARY PROXY ----------
// This routes all requests starting with /library to a separate Next.js process
// running on port 3002 (development) or configured via LIBRARY_PORT env var.
const { createProxyMiddleware } = require('http-proxy-middleware');
const libraryPort = process.env.LIBRARY_PORT || 3002;
const libraryTarget = `http://localhost:${libraryPort}`;

app.use('/library', createProxyMiddleware({
  target: libraryTarget,
  changeOrigin: true,
  ws: true,
  // preserve the /library prefix so the Next.js app sees its basePath
  pathRewrite: {
    '^/library': '/library'
  }
}));

// Admin panel - serve index.html for Church Management System
app.get('/admin', (req, res) => {
    const indexHtmlPath = path.join(adminPath, 'index.html');
    
    if (fs.existsSync(indexHtmlPath)) {
        console.log('📁 Serving index.html for Church Management System admin');
        res.sendFile(indexHtmlPath);
    } else {
        res.status(404).send('<h1>Admin panel not found</h1><p>index.html does not exist in frontend-admin directory.</p>');
    }
});

app.get('/admin/', (req, res) => {
    res.redirect('/admin');
});

// CMS panel - serve Kids Program Admin
app.get('/cms', (req, res) => {
    const kidsAdminHtmlPath = path.join(kidsAdminPath, 'admin.html');
    
    if (fs.existsSync(kidsAdminHtmlPath)) {
        console.log('📁 Serving admin.html for Kids Program CMS');
        res.sendFile(kidsAdminHtmlPath);
    } else {
        res.status(404).send('<h1>Kids Admin panel not found</h1><p>admin.html does not exist in kids-admin directory.</p>');
    }
});

app.get('/cms/', (req, res) => {
    res.redirect('/cms');
});

// SPA routing support - catch-all for admin routes (serve index.html for Church Management)
// This should come AFTER static file middleware
app.get('/admin/*', (req, res, next) => {
    const requestPath = req.path;
    
    // If it's a request for a static file, let it fall through to 404
    if (requestPath.match(/\.(css|js|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot|html)$/)) {
        return next();
    }
    
    // Otherwise, serve the index HTML for SPA routing
    const indexHtmlPath = path.join(adminPath, 'index.html');
    
    if (fs.existsSync(indexHtmlPath)) {
        console.log('📁 Serving index.html for Church Management SPA route:', req.path);
        res.sendFile(indexHtmlPath);
    } else {
        res.status(404).send('<h1>Admin panel not found</h1>');
    }
});

// SPA routing support for CMS (Kids Program Admin)
app.get('/cms/*', (req, res, next) => {
    const requestPath = req.path;
    
    // If it's a request for a static file, let it fall through to 404
    if (requestPath.match(/\.(css|js|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot|html)$/)) {
        return next();
    }
    
    // Otherwise, serve the admin HTML for Kids Program SPA routing
    const kidsAdminHtmlPath = path.join(kidsAdminPath, 'admin.html');
    
    if (fs.existsSync(kidsAdminHtmlPath)) {
        console.log('📁 Serving admin.html for Kids Program SPA route:', req.path);
        res.sendFile(kidsAdminHtmlPath);
    } else {
        res.status(404).send('<h1>Kids Admin panel not found</h1>');
    }
});

// Debugging middleware for development

// Debugging middleware for development
if (isDevelopment) {
app.use((req, res, next) => {
console.log(`${new Date().toISOString()} - ${req.method} ${req.url} - IP: ${req.ip}`);
next();
});

app.use('/admin', (req, res, next) => {
console.log(`📁 Admin request: ${req.originalUrl}`);
next();
});

app.use('/cms', (req, res, next) => {
console.log(`📁 CMS request: ${req.originalUrl}`);
next();
});
}

// ================= PUBLIC API ROUTES =================
app.use('/api/auth', authRoutes);
app.use('/api/kids-program', kidsProgram2Routes);
app.use('/api/contact', contactRoutes);
app.use('/api/articles', articlesRoutes);
app.use('/api/library', libraryRoutes); // Orthodox Library (public access)
app.use('/api/orthodox-library', orthodoxLibraryRoutes); // Orthodox Library API (public + admin)
app.use('/api/volunteers', volunteerProfileRoutes); // Volunteer profiles & registration
app.use('/api/payments', paymentRoutes);
app.use('/api/webhooks', webhookRoutes); // Webhooks (no auth — called by external services)

// Public member routes (no auth) - must be mounted BEFORE the protected /api/members route
const express_router_public = require('express').Router();
const Member = require('./models/Member');
express_router_public.options('/update/:token', (req, res) => res.status(200).end());
express_router_public.get('/update/:token', async (req, res) => {
  try {
    const { token } = req.params;
    const member = await Member.findOne({ updateToken: token, updateTokenExpiry: { $gt: new Date() } });
    if (!member) return res.status(404).json({ success: false, error: 'Invalid or expired update link' });
    if (member.updateTokenUsed) return res.status(410).json({ success: false, error: 'This update link has already been used.', code: 'TOKEN_ALREADY_USED', usedAt: member.updateTokenUsedAt });
    res.json({ success: true, member: { id: member._id, displayId: member.displayId, firstName: member.firstName, lastName: member.lastName, email: member.email, phone: member.phone, address: member.address, dob: member.dob, joinDate: member.joinDate, status: member.status, emergencyContactName: member.emergencyContactName, emergencyContactPhone: member.emergencyContactPhone, notes: member.notes } });
  } catch (e) { res.status(500).json({ success: false, error: 'Failed to load member details' }); }
});
express_router_public.put('/update/:token', async (req, res) => {
  try {
    const { token } = req.params;
    const updateData = req.body;
    const member = await Member.findOne({ updateToken: token, updateTokenExpiry: { $gt: new Date() } });
    if (!member) return res.status(404).json({ success: false, error: 'Invalid or expired update link' });
    if (member.updateTokenUsed) return res.status(410).json({ success: false, error: 'This update link has already been used.', code: 'TOKEN_ALREADY_USED' });
    if (!updateData.updateDeclaration) return res.status(400).json({ success: false, error: 'You must confirm the accuracy of your updated information to proceed' });
    const allowedFields = ['firstName','lastName','email','phone','address','dob','status','emergencyContactName','emergencyContactPhone','notes'];
    allowedFields.forEach(field => { if (updateData[field] !== undefined) { member[field] = field === 'dob' && updateData[field] ? new Date(updateData[field]) : updateData[field]; } });
    member.updateTokenUsed = true;
    member.updateTokenUsedAt = new Date();
    member.lastUpdated = new Date();
    const updated = await member.save();
    res.json({ success: true, message: 'Member details updated successfully', member: { displayId: updated.displayId, firstName: updated.firstName, lastName: updated.lastName, email: updated.email } });
  } catch (e) { res.status(500).json({ success: false, error: 'Failed to update member details' }); }
});
express_router_public.post('/register', async (req, res) => {
  // delegate to membersRoutes by falling through — handled below in protected mount
  // but we need it public, so inline it here
  try {
    const { firstName, lastName, email, phone, address, dob, emergencyContactName, emergencyContactPhone, notes, declaration } = req.body;
    if (!firstName) return res.status(400).json({ success: false, error: 'First name is required' });
    if (!lastName) return res.status(400).json({ success: false, error: 'Last name is required' });
    if (!declaration) return res.status(400).json({ success: false, error: 'You must agree to the declaration to complete registration' });
    if (email) { const existing = await Member.findOne({ email }); if (existing) return res.status(400).json({ success: false, error: 'A member with this email already exists' }); }
    const crypto = require('crypto');
    const updateToken = crypto.randomBytes(32).toString('hex');
    const updateTokenExpiry = new Date(); updateTokenExpiry.setFullYear(updateTokenExpiry.getFullYear() + 1);
    const newMember = new Member({ firstName, lastName, email, phone, address, dob: dob ? new Date(dob) : undefined, status: 'pending', verificationStatus: 'pending', emergencyContactName, emergencyContactPhone, notes, joinDate: new Date(), updateToken, updateTokenExpiry });
    const saved = await newMember.save();
    res.status(201).json({ success: true, message: 'Registration submitted successfully!', member: { id: saved._id, displayId: saved.displayId, firstName: saved.firstName, lastName: saved.lastName, email: saved.email, status: 'pending', verificationStatus: 'pending' } });
  } catch (e) { res.status(500).json({ success: false, error: 'Registration failed. Please try again.' }); }
});
app.use('/api/members', express_router_public);

// ================= PROTECTED CMS API ROUTES =================
// STEP 5: All CMS routes now require authentication
const { authenticateToken } = require('./middleware/auth');
const { authorizeModuleByMethod } = require('./middleware/modulePermissions');

app.use('/api/members', authenticateToken, authorizeModuleByMethod('members'), membersRoutes);
app.use('/api/member-cards', authenticateToken, memberCardsRoutes);
app.use('/api/accounting', authenticateToken, authorizeModuleByMethod('accounting'), accountingRoutes);
app.use('/api/inventory', authenticateToken, authorizeModuleByMethod('inventory'), inventoryRoutes);
app.use('/api/reports', authenticateToken, authorizeModuleByMethod('reports'), reportsRoutes);
app.use('/api/tasks', authenticateToken, authorizeModuleByMethod('tasks'), taskRoutes);
app.use('/api/promises', authenticateToken, authorizeModuleByMethod('promises'), promiseRoutes);
app.use('/api/member-contributions', authenticateToken, authorizeModuleByMethod('contributions'), memberContributionsRoutes);
app.use('/api/user-management', authenticateToken, userManagementRoutes);
app.use('/api/signatures', authenticateToken, authorizeModuleByMethod('accounting'), signaturesRoutes);
app.use('/api/documents', authenticateToken, authorizeModuleByMethod('documents'), documentsRoutes);
app.use('/api/certificates', authenticateToken, authorizeModuleByMethod('certificates'), certificatesRoutes); // Church document registry
app.use('/api/notifications', notificationRoutes); // Auth handled in route file
app.use('/api/announcements', publicAnnouncementRoutes);

// Health endpoint
app.get('/api/health', async (req, res) => {
try {
const dbStatus = await databaseService.healthCheck();
res.json({
status: 'ok',
timestamp: new Date().toISOString(),
uptime: process.uptime(),
environment: process.env.NODE_ENV,
db: dbStatus,
version: process.env.npm_package_version || '1.0.0'
});
} catch (error) {
res.status(503).json({ 
status: 'error',
error: 'Health check failed',
details: error.message 
});
}
});

// SECURE ADMIN CREATION ENDPOINT - Only accessible in development
if (isDevelopment) {
app.get('/create-admin', async (req, res) => {
try {
// Only allow from localhost in development
if (!req.ip.includes('127.0.0.1') && !req.ip.includes('::1')) {
return res.status(403).send('Access denied');
}

const existing = await Users.findOne({ email: 'admin@erotc.org' });
if (existing) return res.send('Admin already exists');

const hashedPassword = await bcrypt.hash('admin123', 12);

const admin = new Users({
name: 'Admin User',
email: 'admin@erotc.org',
username: 'admin',
password: hashedPassword,
role: 'super-admin',
isActive: true,
accountStatus: 'active',
emailVerified: true,
permissions: ['read', 'write', 'delete', 'manage-users', 'super-admin']
});

await admin.save();
res.send('Admin created successfully. Credentials: admin / admin123');
} catch (error) {
res.status(500).send('Error creating admin: ' + error.message);
}
});
}

// Admin-only route for development
app.get('/dev-tools', (req, res) => {
if (isDevelopment) {
res.send(`<h1>Development Tools</h1>
<ul>
<li><a href="/create-admin">Create Admin User</a></li>
<li><a href="/api/health">Health Check</a></li>
<li><a href="/admin">Admin Panel</a></li>
<li><a href="/cms">CMS Panel</a></li>
</ul>`);
} else {
res.status(404).send('Not found');
}
});

// 404 handler - check if file exists first
app.use('*', (req, res) => {
if (req.originalUrl.startsWith('/api')) {
return res.status(404).json({ error: 'API endpoint not found' });
}

const notFoundPath = path.join(websitePath, '404.html');
if (fs.existsSync(notFoundPath)) {
res.status(404).sendFile(notFoundPath);
} else {
res.status(404).send('<h1>Page not found</h1>');
}
});

// Error handling middleware
app.use((error, req, res, next) => {
console.error('Server error:', error);

if (error.message.includes('CORS policy')) {
return res.status(403).json({ 
error: 'CORS Error: Request blocked',
details: 'Your domain is not allowed to access this resource'
});
}

res.status(error.status || 500).json({ 
error: isProduction ? 'Internal server error' : error.message,
...(isDevelopment && { stack: error.stack })
});
});

// Graceful shutdown
const server = app.listen(PORT, () => {
console.log(`🚀 Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
console.log(`🌐 Main site: http://localhost:${PORT}`);
console.log(`🔧 Admin panel: http://localhost:${PORT}/admin`);
console.log(`📊 CMS panel: http://localhost:${PORT}/cms`);
if (isDevelopment) {
console.log(`🛠️  Dev tools: http://localhost:${PORT}/dev-tools`);
console.log(`👤 Create admin: http://localhost:${PORT}/create-admin`);
}
console.log('✅ Allowed CORS origins:', allowedOrigins);
});

module.exports = app;