/**
 * utils/validators.js
 * -------------------
 * Centralized input validation helpers and strict allowlists.
 * Validates user input before it reaches controllers or SQL queries.
 */

const { isValidKadunaLgaWard } = require('./kadunaLocations');

const ALLOWED_CATEGORIES = [
  'Road',
  'Water',
  'Streetlight',
  'Drainage and Flooding',
  'Waste',
  'Electricity',
  'Other',
];
const ALLOWED_STATUSES = ['Pending', 'In Progress', 'Resolved', 'Rejected', 'Withdrawn'];
const ADMIN_UPDATABLE_STATUSES = ['Pending', 'In Progress', 'Resolved', 'Rejected'];

/**
 * Normalizes and checks a string field length.
 */
function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Validates positive integer route IDs (e.g. /api/complaints/:id).
 * Returns the parsed integer or null if invalid.
 */
function parsePositiveInt(value) {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return null;
}

/**
 * Validates resident registration payload.
 */
function validateRegistration(body = {}) {
  const errors = [];
  const fullName = cleanString(body.full_name);
  const email = cleanString(body.email).toLowerCase();
  const phone = cleanString(body.phone);
  const address = cleanString(body.address);
  const password = typeof body.password === 'string' ? body.password : '';

  if (fullName.length < 2 || fullName.length > 120) {
    errors.push('Full name must be between 2 and 120 characters.');
  }
  if (!isValidEmail(email) || email.length > 255) {
    errors.push('Please provide a valid email address.');
  }
  if (phone.length > 30) {
    errors.push('Phone number must not exceed 30 characters.');
  }
  if (address.length > 255) {
    errors.push('Address must not exceed 255 characters.');
  }
  if (password.length < 8 || password.length > 128) {
    errors.push('Password must be between 8 and 128 characters.');
  }

  return {
    valid: errors.length === 0,
    errors,
    data: {
      full_name: fullName,
      email,
      phone: phone || null,
      address: address || null,
      password,
    },
  };
}

/**
 * Validates login credentials.
 */
function validateLogin(body = {}) {
  const errors = [];
  const email = cleanString(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';

  if (!isValidEmail(email)) {
    errors.push('Please provide a valid email address.');
  }
  if (password.length === 0) {
    errors.push('Password is required.');
  }

  return {
    valid: errors.length === 0,
    errors,
    data: { email, password },
  };
}

/**
 * Validates complaint create/edit fields against length limits and category allowlist.
 */
function validateComplaintPayload(body = {}) {
  const errors = [];
  const title = cleanString(body.title);
  const category = cleanString(body.category);
  const lga = cleanString(body.lga);
  const ward = cleanString(body.ward);
  const location = cleanString(body.location);
  const description = cleanString(body.description);

  if (title.length < 5 || title.length > 150) {
    errors.push('Title must be between 5 and 150 characters.');
  }
  if (!ALLOWED_CATEGORIES.includes(category)) {
    errors.push(`Category must be one of: ${ALLOWED_CATEGORIES.join(', ')}.`);
  }
  if (!lga || !ward || !isValidKadunaLgaWard(lga, ward)) {
    errors.push('Please select a valid Kaduna LGA and matching Ward.');
  }
  if (location.length < 3 || location.length > 200) {
    errors.push('Street / landmark must be between 3 and 200 characters.');
  }
  if (description.length < 10 || description.length > 2000) {
    errors.push('Description must be between 10 and 2000 characters.');
  }

  return {
    valid: errors.length === 0,
    errors,
    data: { title, category, lga, ward, location, description },
  };
}

/**
 * Validates admin status update + remark payload.
 */
function validateStatusUpdate(body = {}) {
  const errors = [];
  const status = cleanString(body.status);
  const remark = cleanString(body.remark);

  if (!ADMIN_UPDATABLE_STATUSES.includes(status)) {
    errors.push(`Status must be one of: ${ADMIN_UPDATABLE_STATUSES.join(', ')}.`);
  }
  if (remark.length > 1000) {
    errors.push('Remark must not exceed 1000 characters.');
  }

  return {
    valid: errors.length === 0,
    errors,
    data: { status, remark: remark || null },
  };
}

/**
 * Validates optional resident withdrawal reason.
 */
function validateWithdrawPayload(body = {}) {
  const errors = [];
  const remark = cleanString(body.remark);

  if (remark.length > 500) {
    errors.push('Withdrawal reason must not exceed 500 characters.');
  }

  return {
    valid: errors.length === 0,
    errors,
    data: { remark: remark || 'Complaint withdrawn by resident.' },
  };
}

/**
 * Validates public contact form payload.
 */
function validateContactPayload(body = {}) {
  const errors = [];
  const name = cleanString(body.name);
  const email = cleanString(body.email).toLowerCase();
  const subject = cleanString(body.subject);
  const message = cleanString(body.message);

  if (name.length < 2 || name.length > 120) {
    errors.push('Name must be between 2 and 120 characters.');
  }
  if (!isValidEmail(email) || email.length > 255) {
    errors.push('Please provide a valid email address.');
  }
  if (subject.length < 3 || subject.length > 150) {
    errors.push('Subject must be between 3 and 150 characters.');
  }
  if (message.length < 10 || message.length > 2000) {
    errors.push('Message must be between 10 and 2000 characters.');
  }

  return {
    valid: errors.length === 0,
    errors,
    data: { name, email, subject, message },
  };
}

module.exports = {
  ALLOWED_CATEGORIES,
  ALLOWED_STATUSES,
  ADMIN_UPDATABLE_STATUSES,
  cleanString,
  isValidEmail,
  parsePositiveInt,
  validateRegistration,
  validateLogin,
  validateComplaintPayload,
  validateStatusUpdate,
  validateWithdrawPayload,
  validateContactPayload,
};
