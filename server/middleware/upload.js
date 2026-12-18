// Evidence upload handling (multer).
// The file is kept in memory and then saved inside PostgreSQL (BYTEA column),
// so nothing is written to the server's disk.
// Only images and PDFs up to 5 MB are accepted.
const multer = require('multer');

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_TYPES.includes(file.mimetype)) {
      const err = new Error('Only JPG, PNG, WEBP, GIF images or PDF files are allowed.');
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  }
});

// The browser's file type can be faked, so we also check the first bytes of the file.
function looksLikeAllowedFile(buffer) {
  const starts = (bytes, offset = 0) => bytes.every((b, i) => buffer[offset + i] === b);
  return (
    starts([0xff, 0xd8, 0xff]) ||                       // JPEG
    starts([0x89, 0x50, 0x4e, 0x47]) ||                 // PNG
    starts([0x47, 0x49, 0x46, 0x38]) ||                 // GIF
    (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) || // WEBP
    starts([0x25, 0x50, 0x44, 0x46])                    // PDF
  );
}

module.exports = upload;
module.exports.looksLikeAllowedFile = looksLikeAllowedFile;
