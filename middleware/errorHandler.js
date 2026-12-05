/**
 * middleware/errorHandler.js
 * --------------------------
 * Centralized Express error handler.
 * Translates upload, validation, and database errors into safe JSON responses
 * without leaking internal stack traces or secrets to the client.
 */

const multer = require('multer');

function notFoundHandler(req, res, next) {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found.' });
  }
  return next();
}

function errorHandler(err, _req, res, _next) {
  // Multer file upload errors
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Photo size must not exceed 10 MB.' });
    }
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }

  // Malformed JSON request body
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }

  // PostgreSQL unique constraint violation (e.g., duplicate email)
  if (err.code === '23505') {
    return res.status(409).json({ error: 'A record with this unique value already exists.' });
  }

  const statusCode = err.statusCode || 500;
  if (statusCode >= 500) {
    console.error('Server error:', err.message);
  }

  return res.status(statusCode).json({
    error: statusCode >= 500 ? 'Internal server error. Please try again later.' : err.message,
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
