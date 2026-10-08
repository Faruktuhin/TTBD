const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

// Directories setup
const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'public', 'uploads');
const CONTENT_FILE = path.join(DATA_DIR, 'content.json');
const SUBMISSIONS_FILE = path.join(DATA_DIR, 'submissions.json');
const CREDENTIALS_FILE = path.join(DATA_DIR, 'credentials.json');
const ANALYTICS_FILE = path.join(DATA_DIR, 'analytics.json');

const DEFAULT_DATA_DIR = path.join(__dirname, 'data-default');
const DEFAULT_UPLOADS_DIR = path.join(__dirname, 'public', 'uploads-default');

// Ensure directories exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Copy default content.json if it doesn't exist (e.g. on new persistent volume mount)
if (!fs.existsSync(CONTENT_FILE)) {
  const defaultContentPath = path.join(DEFAULT_DATA_DIR, 'content.json');
  if (fs.existsSync(defaultContentPath)) {
    try {
      fs.copyFileSync(defaultContentPath, CONTENT_FILE);
      console.log('Initialized data/content.json with default template.');
    } catch (err) {
      console.error('Failed to copy default content.json:', err);
    }
  }
}

// Copy default uploads if uploads folder is empty (e.g. on new persistent volume mount)
try {
  const uploadFiles = fs.readdirSync(UPLOADS_DIR).filter(f => f !== '.gitkeep');
  if (uploadFiles.length === 0 && fs.existsSync(DEFAULT_UPLOADS_DIR)) {
    const defaultFiles = fs.readdirSync(DEFAULT_UPLOADS_DIR);
    defaultFiles.forEach(file => {
      const srcPath = path.join(DEFAULT_UPLOADS_DIR, file);
      const destPath = path.join(UPLOADS_DIR, file);
      fs.copyFileSync(srcPath, destPath);
    });
    console.log('Initialized public/uploads with default design assets.');
  }
} catch (err) {
  console.error('Failed to initialize default uploads:', err);
}

// Ensure submissions file exists
if (!fs.existsSync(SUBMISSIONS_FILE)) {
  fs.writeFileSync(SUBMISSIONS_FILE, JSON.stringify([], null, 2), 'utf-8');
}

// Ensure credentials file exists
if (!fs.existsSync(CREDENTIALS_FILE)) {
  const initialCreds = {
    username: process.env.ADMIN_USERNAME || 'admin',
    password: process.env.ADMIN_PASSWORD || 'admin123'
  };
  fs.writeFileSync(CREDENTIALS_FILE, JSON.stringify(initialCreds, null, 2), 'utf-8');
}

// In-memory token store (token -> { username, expiresAt })
const activeTokens = new Map();

// Periodic expired token cleanup (every 10 minutes)
setInterval(() => {
  const now = Date.now();
  for (const [token, session] of activeTokens.entries()) {
    if (session.expiresAt < now) {
      activeTokens.delete(token);
    }
  }
}, 10 * 60 * 1000);

// In-memory rate limiting stores
const loginLimiterStore = new Map();
const submissionsLimiterStore = new Map();

// Rate limiter middleware
function rateLimiter(store, maxRequests, windowMs) {
  return (req, res, next) => {
    const ip = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    const now = Date.now();
    const record = store.get(ip);
    
    if (!record) {
      store.set(ip, { count: 1, resetTime: now + windowMs });
      return next();
    }
    
    if (now > record.resetTime) {
      record.count = 1;
      record.resetTime = now + windowMs;
      return next();
    }
    
    record.count++;
    if (record.count > maxRequests) {
      return res.status(429).json({ error: 'Too many requests, please try again later.' });
    }
    next();
  };
}

// Periodically clean up rate limiter stores (every 15 minutes)
setInterval(() => {
  const now = Date.now();
  for (const [ip, record] of loginLimiterStore.entries()) {
    if (now > record.resetTime) loginLimiterStore.delete(ip);
  }
  for (const [ip, record] of submissionsLimiterStore.entries()) {
    if (now > record.resetTime) submissionsLimiterStore.delete(ip);
  }
}, 15 * 60 * 1000);

// Authentication Middleware
function authenticateAdmin(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing session token' });
  }
  const token = authHeader.split(' ')[1];
  const session = activeTokens.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) activeTokens.delete(token);
    return res.status(401).json({ error: 'Unauthorized: Session expired or invalid' });
  }
  // Slide window expiration (extend by another 2 hours on activity)
  session.expiresAt = Date.now() + 2 * 60 * 60 * 1000;
  req.adminUser = session.username;
  next();
}

// HTML Escaping Utility for Server-side sanitization
function escapeHTML(str) {
  if (!str) return '';
  return str.replace(/[&<>'"]/g, 
    tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
  );
}

// Middleware
app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Security Headers Middleware
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com https://cdn.jsdelivr.net; img-src 'self' data: https://images.unsplash.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; frame-src 'self' https://www.google.com;");
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

// Multer Upload Configuration with strict validation
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, UPLOADS_DIR);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const rawExt = path.extname(file.originalname).toLowerCase();
    const ext = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'].includes(rawExt) ? rawExt : '.jpg';
    cb(null, file.fieldname + '-' + uniqueSuffix + ext);
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: function (req, file, cb) {
    const allowedMimes = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/svg+xml', 'image/webp'];
    const allowedExts = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'];
    const fileExt = path.extname(file.originalname).toLowerCase();
    
    if (allowedMimes.includes(file.mimetype) && allowedExts.includes(fileExt)) {
      cb(null, true);
    } else {
      cb(new Error('Only image files (.png, .jpg, .jpeg, .gif, .svg, .webp) are allowed!'));
    }
  }
});

// Helper to read content JSON
function readContent() {
  try {
    if (fs.existsSync(CONTENT_FILE)) {
      const data = fs.readFileSync(CONTENT_FILE, 'utf-8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.error('Error reading content file:', err);
  }
  return null;
}

// Helper to write content JSON
function writeContent(data) {
  try {
    fs.writeFileSync(CONTENT_FILE, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (err) {
    console.error('Error writing content file:', err);
    return false;
  }
}

// Helper to read submissions
function readSubmissions() {
  try {
    if (fs.existsSync(SUBMISSIONS_FILE)) {
      const data = fs.readFileSync(SUBMISSIONS_FILE, 'utf-8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.error('Error reading submissions file:', err);
  }
  return [];
}

// Helper to write submissions
function writeSubmissions(data) {
  try {
    fs.writeFileSync(SUBMISSIONS_FILE, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (err) {
    console.error('Error writing submissions file:', err);
    return false;
  }
}

// Helper to read credentials
function readCredentials() {
  try {
    if (fs.existsSync(CREDENTIALS_FILE)) {
      const data = fs.readFileSync(CREDENTIALS_FILE, 'utf-8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.error('Error reading credentials file:', err);
  }
  return {
    username: process.env.ADMIN_USERNAME || 'admin',
    password: process.env.ADMIN_PASSWORD || 'admin123'
  };
}

// Helper to write credentials
function writeCredentials(creds) {
  try {
    fs.writeFileSync(CREDENTIALS_FILE, JSON.stringify(creds, null, 2), 'utf-8');
    return true;
  } catch (err) {
    console.error('Error writing credentials file:', err);
    return false;
  }
}

// API Routes

// 1. Get CMS Content
app.get('/api/content', (req, res) => {
  const content = readContent();
  if (content) {
    res.json(content);
  } else {
    res.status(500).json({ error: 'Failed to load content' });
  }
});

// 2. Save/Update CMS Content
app.post('/api/content', authenticateAdmin, (req, res) => {
  const content = req.body;
  if (!content || typeof content !== 'object') {
    return res.status(400).json({ error: 'Invalid content body' });
  }
  
  const success = writeContent(content);
  if (success) {
    res.json({ success: true, message: 'Content saved successfully' });
  } else {
    res.status(500).json({ error: 'Failed to save content' });
  }
});

// 3. Get Contact Form Submissions
app.get('/api/submissions', authenticateAdmin, (req, res) => {
  const submissions = readSubmissions();
  res.json(submissions);
});

// 4. Submit Contact Form (from public site)
app.post('/api/submissions', rateLimiter(submissionsLimiterStore, 5, 10 * 60 * 1000), (req, res) => {
  const { name, email, subject, message } = req.body;
  if (!name || !email || !message) {
    return res.status(400).json({ error: 'Name, email, and message are required fields' });
  }

  // Strict email format validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ error: 'Invalid email format' });
  }

  // Length constraints
  if (name.length > 100 || (subject && subject.length > 150) || message.length > 2000) {
    return res.status(400).json({ error: 'Input length constraints exceeded' });
  }
  
  const submissions = readSubmissions();
  const newSubmission = {
    id: Date.now().toString(),
    name: escapeHTML(name.trim()),
    email: escapeHTML(email.trim()),
    subject: escapeHTML((subject || 'No Subject').trim()),
    message: escapeHTML(message.trim()),
    timestamp: new Date().toISOString()
  };
  
  submissions.unshift(newSubmission); // Newest first
  const success = writeSubmissions(submissions);
  
  if (success) {
    res.json({ success: true, message: 'Submission logged successfully' });
  } else {
    res.status(500).json({ error: 'Failed to save submission' });
  }
});

// 5. Delete a Submission
app.delete('/api/submissions/:id', authenticateAdmin, (req, res) => {
  const id = req.params.id;
  let submissions = readSubmissions();
  const initialLength = submissions.length;
  
  submissions = submissions.filter(sub => sub.id !== id);
  if (submissions.length === initialLength) {
    return res.status(404).json({ error: 'Submission not found' });
  }
  
  const success = writeSubmissions(submissions);
  if (success) {
    res.json({ success: true, message: 'Submission deleted' });
  } else {
    res.status(500).json({ error: 'Failed to update submissions' });
  }
});

// 6. Admin Login
app.post('/api/admin/login', rateLimiter(loginLimiterStore, 5, 15 * 60 * 1000), (req, res) => {
  const { username, password } = req.body;
  const creds = readCredentials();
  
  if (username === creds.username && password === creds.password) {
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = Date.now() + 2 * 60 * 60 * 1000; // 2 hours
    activeTokens.set(token, { username, expiresAt });
    res.json({ success: true, token: token });
  } else {
    res.status(401).json({ success: false, message: 'Invalid username or password' });
  }
});

// GET Admin Username (to populate account settings form)
app.get('/api/admin/username', authenticateAdmin, (req, res) => {
  const creds = readCredentials();
  res.json({ username: creds.username });
});

// Update Admin Credentials
app.post('/api/admin/credentials', authenticateAdmin, (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }
  if (username.trim().length < 3 || password.trim().length < 6) {
    return res.status(400).json({ error: 'Username must be at least 3 characters and password at least 6 characters' });
  }
  
  const success = writeCredentials({
    username: username.trim(),
    password: password.trim()
  });
  
  if (success) {
    res.json({ success: true, message: 'Credentials updated successfully' });
  } else {
    res.status(500).json({ error: 'Failed to save credentials' });
  }
});

// 7. File Upload Endpoint
app.post('/api/upload', authenticateAdmin, (req, res) => {
  upload.single('file')(req, res, function (err) {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: `Upload error: ${err.message}` });
    } else if (err) {
      return res.status(400).json({ error: err.message });
    }
    
    if (!req.file) {
      return res.status(400).json({ error: 'No file was uploaded' });
    }
    
    const fileUrl = `/uploads/${req.file.filename}`;
    res.json({ success: true, fileUrl: fileUrl });
  });
});

// Analytics tracking helper
function recordPageView(req) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    const hash = crypto.createHash('sha256').update(ip + today + 'ttbd_salt').digest('hex').slice(0, 12);
    const ua = (req.headers['user-agent'] || '').toLowerCase();
    const isMobile = /mobile|android|iphone|ipad|tablet/i.test(ua);

    let analytics = {
      totalViews: 0,
      dailyStats: {},
      devices: { desktop: 0, mobile: 0 },
      lastUpdated: new Date().toISOString()
    };

    if (fs.existsSync(ANALYTICS_FILE)) {
      try {
        analytics = JSON.parse(fs.readFileSync(ANALYTICS_FILE, 'utf-8'));
      } catch (e) {}
    }

    analytics.totalViews = (analytics.totalViews || 0) + 1;
    if (!analytics.dailyStats[today]) {
      analytics.dailyStats[today] = { views: 0, visitors: [] };
    }
    analytics.dailyStats[today].views = (analytics.dailyStats[today].views || 0) + 1;

    if (!Array.isArray(analytics.dailyStats[today].visitors)) {
      analytics.dailyStats[today].visitors = [];
    }
    if (!analytics.dailyStats[today].visitors.includes(hash)) {
      analytics.dailyStats[today].visitors.push(hash);
    }

    if (!analytics.devices) analytics.devices = { desktop: 0, mobile: 0 };
    if (isMobile) {
      analytics.devices.mobile = (analytics.devices.mobile || 0) + 1;
    } else {
      analytics.devices.desktop = (analytics.devices.desktop || 0) + 1;
    }

    analytics.lastUpdated = new Date().toISOString();
    fs.writeFileSync(ANALYTICS_FILE, JSON.stringify(analytics, null, 2), 'utf-8');
  } catch (err) {
    console.error('Analytics tracking error:', err);
  }
}

// 8. Public Pageview Tracking
app.post('/api/track', (req, res) => {
  recordPageView(req);
  res.json({ success: true });
});

// 9. Admin Live Analytics Endpoint
app.get('/api/analytics', authenticateAdmin, (req, res) => {
  let analytics = {
    totalViews: 0,
    dailyStats: {},
    devices: { desktop: 0, mobile: 0 },
    lastUpdated: new Date().toISOString()
  };

  if (fs.existsSync(ANALYTICS_FILE)) {
    try {
      analytics = JSON.parse(fs.readFileSync(ANALYTICS_FILE, 'utf-8'));
    } catch (e) {}
  }

  const today = new Date().toISOString().slice(0, 10);
  const todayViews = analytics.dailyStats[today] ? analytics.dailyStats[today].views : 0;
  const todayVisitors = analytics.dailyStats[today] ? (analytics.dailyStats[today].visitors || []).length : 0;

  const allVisitors = new Set();
  Object.values(analytics.dailyStats || {}).forEach(day => {
    (day.visitors || []).forEach(v => allVisitors.add(v));
  });

  const dailyTrend = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const stat = analytics.dailyStats[dateStr] || { views: 0, visitors: [] };
    dailyTrend.push({
      date: dateStr,
      label: label,
      views: stat.views || 0,
      visitors: (stat.visitors || []).length
    });
  }

  res.json({
    totalViews: analytics.totalViews || 0,
    totalVisitors: allVisitors.size,
    todayViews: todayViews,
    todayVisitors: todayVisitors,
    devices: analytics.devices || { desktop: 0, mobile: 0 },
    dailyTrend: dailyTrend,
    lastUpdated: analytics.lastUpdated || new Date().toISOString()
  });
});

// Start the server
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
