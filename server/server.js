// CampusCare - main server file.
require('dotenv').config({ quiet: true });
const express = require('express');
const path = require('path');

// Fail early with a clear message if the .env file is incomplete
const required = process.env.DATABASE_URL ? ['JWT_SECRET'] : ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_SECRET'];
const missingEnv = required.filter((name) => !process.env[name]);
if (missingEnv.length > 0) {
  const msg = `Missing ${missingEnv.join(', ')} in environment variables. Copy .env.example to .env (or set them in Vercel) and fill them in.`;
  console.error(msg);
  if (require.main === module) {
    process.exit(1);
  }
}

const app = express();
const PORT = process.env.PORT || 3000;

// --- Middleware ---------------------------------------------------
app.use(express.json());                                   // reads JSON request bodies
app.use(express.static(path.join(__dirname, '..', 'public'))); // the frontend (used locally; Vercel serves public/ via CDN)

// Clear JSON error on serverless deploys if env vars are missing
app.use('/api', (req, res, next) => {
  if (missingEnv.length > 0) {
    return res.status(500).json({ message: `Server configuration incomplete: missing ${missingEnv.join(', ')}.` });
  }
  next();
});

// --- API routes ---------------------------------------------------
app.use('/api/auth', require('./routes/auth'));
app.use('/api/complaints', require('./routes/complaints'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api', require('./routes/meta'));                 // /api/meta, /api/classify, /api/public/settings

// Unknown API URL -> JSON 404 (instead of an HTML page)
app.use('/api', (req, res) => res.status(404).json({ message: 'API route not found.' }));

// --- Central error handler ----------------------------------------
// Every error thrown in a route ends up here, so the client always gets clean JSON.
app.use((err, req, res, next) => {
  // Invalid JSON in the request body
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid JSON in request.' });
  }
  // File too big (multer)
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'The file is too large (maximum 5 MB).' });
  }
  // PostgreSQL unique violation, e.g. "Key (email)=(x) already exists."
  if (err.code === '23505') {
    const match = /Key \((.+?)\)=/.exec(err.detail || '');
    const field = match ? match[1].replace(/_/g, ' ') : 'value';
    return res.status(409).json({ message: `A record with this ${field} already exists.` });
  }
  // Errors we threw on purpose with a status (validation etc.)
  if (err.status) {
    return res.status(err.status).json({ message: err.message });
  }
  console.error(err); // unexpected error: log details on the server only
  res.status(500).json({ message: 'Something went wrong on the server.' });
});

// Start HTTP server only when run directly (e.g. `npm start`);
// Vercel imports the exported Express app as a serverless handler.
if (require.main === module) {
  app.listen(PORT, () => console.log(`CampusCare running at http://localhost:${PORT}`));
}

module.exports = app;
