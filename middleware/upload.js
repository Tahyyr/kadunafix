/**
 * middleware/upload.js
 * --------------------
 * Handles optional complaint photo uploads in memory (never written to disk).
 * Enforces max 1 MB size and strictly validates JPG/PNG by MIME type,
 * file extension, and magic-byte file signature.
 */

const path = require('path');
const multer = require('multer');

const MAX_PHOTO_BYTES = 1024 * 1024; // 1 MB
const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png']);
const ALLOWED_EXTS = new Set(['.jpg', '.jpeg', '.png']);

const storage = multer.memoryStorage();

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_MIMES.has(file.mimetype) || !ALLOWED_EXTS.has(ext)) {
    const err = new Error('Only JPG and PNG images are allowed.');
    err.statusCode = 400;
    return cb(err);
  }
  return cb(null, true);
}

const uploadSinglePhoto = multer({
  storage,
  limits: {
    fileSize: MAX_PHOTO_BYTES,
    files: 1,
  },
  fileFilter,
}).single('photo');

/**
 * Inspects the first bytes (magic numbers) of the uploaded buffer
 * so renamed non-image files (e.g., .exe or .html renamed to .jpg) are rejected.
 */
function detectImageMimeFromBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8) {
    return null;
  }

  // JPEG signature: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  return null;
}

/**
 * Middleware wrapper that parses optional single photo and validates its magic bytes.
 */
function handlePhotoUpload(req, res, next) {
  uploadSinglePhoto(req, res, (err) => {
    if (err) {
      return next(err);
    }

    if (!req.file) {
      return next();
    }

    const detectedMime = detectImageMimeFromBytes(req.file.buffer);
    if (!detectedMime || detectedMime !== (req.file.mimetype === 'image/jpg' ? 'image/jpeg' : req.file.mimetype)) {
      const invalidErr = new Error('Uploaded file is not a valid JPG or PNG image.');
      invalidErr.statusCode = 400;
      return next(invalidErr);
    }

    req.file.validatedMime = detectedMime;
    return next();
  });
}

module.exports = {
  MAX_PHOTO_BYTES,
  detectImageMimeFromBytes,
  handlePhotoUpload,
};
