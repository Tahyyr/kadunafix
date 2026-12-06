/**
 * controllers/publicController.js
 * -------------------------------
 * Public, privacy-safe endpoints for Track a Complaint, Public Reports,
 * Categories/Resolved summaries, and Contact form submissions.
 * NEVER returns names, emails, phones, descriptions, remarks, photos, or exact addresses.
 */

const { query } = require('../config/db');
const {
  ALLOWED_CATEGORIES,
  ALLOWED_STATUSES,
  cleanString,
  validateContactPayload,
} = require('../utils/validators');

function mapPublicRow(row) {
  return {
    tracking_code: row.tracking_code,
    category: row.category,
    lga: row.lga || 'Not specified',
    ward: row.ward || 'Not specified',
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * GET /api/public/track/:code
 * Returns status and timeline for one tracking code without personal details.
 */
async function trackByCode(req, res, next) {
  try {
    const code = cleanString(req.params.code).toUpperCase();
    if (!/^CMP-\d{4}-\d{5,}$/.test(code)) {
      return res.status(400).json({ error: 'Please enter a valid tracking code (e.g., CMP-2026-00001).' });
    }

    const compResult = await query(
      `SELECT id, tracking_code, category, lga, ward, status, created_at, updated_at
       FROM complaints
       WHERE UPPER(tracking_code) = $1`,
      [code]
    );

    if (compResult.rowCount === 0) {
      return res.status(404).json({ error: 'No complaint found with that tracking code.' });
    }

    const row = compResult.rows[0];
    const historyResult = await query(
      `SELECT old_status, new_status, changed_at
       FROM complaint_status_history
       WHERE complaint_id = $1
       ORDER BY changed_at ASC, id ASC`,
      [row.id]
    );

    return res.json({
      complaint: mapPublicRow(row),
      history: historyResult.rows,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/public/reports
 * Lists recent complaints with all personal/private fields stripped.
 */
async function listPublicReports(req, res, next) {
  try {
    const category = cleanString(req.query.category);
    const status = cleanString(req.query.status);
    const lga = cleanString(req.query.lga);

    const conditions = [];
    const params = [];

    if (category) {
      if (!ALLOWED_CATEGORIES.includes(category)) {
        return res.status(400).json({ error: 'Invalid category filter.' });
      }
      params.push(category);
      conditions.push(`category = $${params.length}`);
    }

    if (status) {
      if (!ALLOWED_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid status filter.' });
      }
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }

    if (lga) {
      params.push(lga);
      conditions.push(`lga = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [listResult, statsResult, catResult, liveResult] = await Promise.all([
      query(
        `SELECT tracking_code, category, lga, ward, status, created_at, updated_at
         FROM complaints
         ${whereClause}
         ORDER BY created_at DESC, id DESC
         LIMIT 50`,
        params
      ),
      query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status = 'Pending')::int AS pending,
          COUNT(*) FILTER (WHERE status = 'In Progress')::int AS in_progress,
          COUNT(*) FILTER (WHERE status = 'Resolved')::int AS resolved,
          COUNT(*) FILTER (WHERE status = 'Rejected')::int AS rejected,
          COUNT(*) FILTER (WHERE status = 'Withdrawn')::int AS withdrawn
        FROM complaints
      `),
      query(`
        SELECT category, COUNT(*)::int AS count
        FROM complaints
        GROUP BY category
      `),
      query(`
        SELECT
          (SELECT COUNT(*)::int FROM complaints WHERE created_at >= NOW() - INTERVAL '7 days') AS reports_this_week,
          (SELECT COUNT(*)::int FROM complaints WHERE status = 'Resolved' AND updated_at >= NOW() - INTERVAL '30 days') AS resolved_this_month,
          (SELECT COUNT(*)::int FROM complaint_status_history) AS total_status_updates
      `),
    ]);

    const byCategory = {
      Road: 0,
      Water: 0,
      Streetlight: 0,
      'Drainage and Flooding': 0,
      Waste: 0,
      Electricity: 0,
      Other: 0,
    };
    for (const row of catResult.rows) {
      byCategory[row.category] = row.count;
    }

    return res.json({
      counts: statsResult.rows[0],
      liveStats: liveResult.rows[0],
      byCategory,
      reports: listResult.rows.map(mapPublicRow),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/public/contact
 * Saves a contact message in PostgreSQL for admin review.
 */
async function submitContactMessage(req, res, next) {
  try {
    const { valid, errors, data } = validateContactPayload(req.body);
    if (!valid) {
      return res.status(400).json({ error: errors[0], errors });
    }

    await query(
      `INSERT INTO contact_messages (name, email, subject, message)
       VALUES ($1, $2, $3, $4)`,
      [data.name, data.email, data.subject, data.message]
    );

    return res.status(201).json({
      message: 'Your message has been received and saved for the project administrators.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  trackByCode,
  listPublicReports,
  submitContactMessage,
};
