/**
 * middleware/upload.js
 * --------------------
 * Handles optional complaint photo uploads in memory (never written to disk).
 * Accepts JPG/PNG up to 10 MB, validates magic bytes, auto-orients, strips
 * EXIF/GPS metadata, and compresses to under 1 MB with sharp before saving.
 */

const path = require('path');
const multer = require('multer');
const sharp = require('sharp');

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB upload limit
const MAX_STORED_BYTES = 1024 * 1024; // 1 MB stored limit in PostgreSQL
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
    fileSize: MAX_UPLOAD_BYTES,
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
 * Auto-orients image, strips EXIF/GPS metadata, and compresses to under 1 MB.
 */
async function compressPhotoBuffer(inputBuffer) {
  const attempts = [
    { maxDim: 1600, quality: 82 },
    { maxDim: 1400, quality: 72 },
    { maxDim: 1200, quality: 60 },
    { maxDim: 1000, quality: 45 },
  ];

  for (const { maxDim, quality } of attempts) {
    // Calling .rotate() with no arguments applies EXIF orientation;
    // omitting .withMetadata() removes all EXIF/GPS metadata.
    const out = await sharp(inputBuffer)
      .rotate()
      .resize({
        width: maxDim,
        height: maxDim,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality, mozjpeg: true })
      .toBuffer();

    if (out.length <= MAX_STORED_BYTES) {
      return out;
    }
  }

  const err = new Error('Photo could not be compressed below 1 MB. Please choose a smaller image.');
  err.statusCode = 400;
  throw err;
}

/**
 * Middleware wrapper that parses optional single photo, validates magic bytes,
 * and compresses it below 1 MB without GPS/EXIF metadata.
 */
function handlePhotoUpload(req, res, next) {
  uploadSinglePhoto(req, res, async (err) => {
    if (err) {
      return next(err);
    }

    if (!req.file) {
      return next();
    }

    const detectedMime = detectImageMimeFromBytes(req.file.buffer);
    const normalizedMime = req.file.mimetype === 'image/jpg' ? 'image/jpeg' : req.file.mimetype;
    if (!detectedMime || detectedMime !== normalizedMime) {
      const invalidErr = new Error('Uploaded file is not a valid JPG or PNG image.');
      invalidErr.statusCode = 400;
      return next(invalidErr);
    }

    try {
      const compressed = await compressPhotoBuffer(req.file.buffer);
      req.file.buffer = compressed;
      req.file.size = compressed.length;
      req.file.validatedMime = 'image/jpeg';
      return next();
    } catch (compressErr) {
      return next(compressErr);
    }
  });
}

module.exports = {
  MAX_UPLOAD_BYTES,
  MAX_STORED_BYTES,
  detectImageMimeFromBytes,
  compressPhotoBuffer,
  handlePhotoUpload,
};
