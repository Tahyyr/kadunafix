/**
 * controllers/complaintController.js
 * ----------------------------------
 * Resident complaint operations.
 * Every query is strictly scoped to req.session.user.id so residents can
 * only view, search, edit, or delete their own complaints.
 * Editing and deleting are permitted ONLY while status === 'Pending'.
 */

const { query, getClient } = require('../config/db');
const {
  ALLOWED_CATEGORIES,
  ALLOWED_STATUSES,
  cleanString,
  parsePositiveInt,
  validateComplaintPayload,
  validateWithdrawPayload,
} = require('../utils/validators');

function escapeLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

function mapComplaintRow(row) {
  return {
    id: row.id,
    tracking_code: row.tracking_code,
    user_id: row.user_id,
    title: row.title,
    category: row.category,
    lga: row.lga || 'Not specified',
    ward: row.ward || 'Not specified',
    location: row.location,
    description: row.description,
    status: row.status,
    admin_remarks: row.admin_remarks,
    has_photo: Boolean(row.photo_mime),
    photo_mime: row.photo_mime || null,
    photo_size: row.photo_size || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * Computes total and per-status counts for one resident (used on resident dashboard).
 */
async function getResidentStatusCounts(userId) {
  const result = await query(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE status = 'Pending')::int AS pending,
       COUNT(*) FILTER (WHERE status = 'In Progress')::int AS in_progress,
       COUNT(*) FILTER (WHERE status = 'Resolved')::int AS resolved,
       COUNT(*) FILTER (WHERE status = 'Rejected')::int AS rejected,
       COUNT(*) FILTER (WHERE status = 'Withdrawn')::int AS withdrawn
     FROM complaints
     WHERE user_id = $1`,
    [userId]
  );
  return result.rows[0];
}

/**
 * GET /api/complaints
 * Lists only the logged-in resident's complaints, with optional search/category/status filters.
 */
async function listMyComplaints(req, res, next) {
  try {
    const userId = req.session.user.id;
    const search = cleanString(req.query.search);
    const category = cleanString(req.query.category);
    const status = cleanString(req.query.status);

    const conditions = ['user_id = $1'];
    const params = [userId];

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

    if (search) {
      params.push(`%${escapeLike(search)}%`);
      const idx = params.length;
      conditions.push(
        `(tracking_code ILIKE $${idx} ESCAPE '\\' OR title ILIKE $${idx} ESCAPE '\\' OR lga ILIKE $${idx} ESCAPE '\\' OR ward ILIKE $${idx} ESCAPE '\\' OR location ILIKE $${idx} ESCAPE '\\' OR description ILIKE $${idx} ESCAPE '\\')`
      );
    }

    const sql = `
      SELECT id, tracking_code, user_id, title, category, lga, ward, location, description,
             status, admin_remarks, photo_mime, photo_size, created_at, updated_at
      FROM complaints
      WHERE ${conditions.join(' AND ')}
      ORDER BY created_at DESC, id DESC
    `;

    const [listResult, counts] = await Promise.all([
      query(sql, params),
      getResidentStatusCounts(userId),
    ]);

    return res.json({
      counts,
      complaints: listResult.rows.map(mapComplaintRow),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/complaints/:id
 * Returns one of the resident's own complaints along with its status history timeline.
 */
async function getMyComplaintById(req, res, next) {
  try {
    const complaintId = parsePositiveInt(req.params.id);
    if (!complaintId) {
      return res.status(400).json({ error: 'Invalid complaint ID.' });
    }

    const userId = req.session.user.id;

    const complaintResult = await query(
      `SELECT id, tracking_code, user_id, title, category, lga, ward, location, description,
              status, admin_remarks, photo_mime, photo_size, created_at, updated_at
       FROM complaints
       WHERE id = $1 AND user_id = $2`,
      [complaintId, userId]
    );

    if (complaintResult.rowCount === 0) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    const historyResult = await query(
      `SELECT h.id, h.old_status, h.new_status, h.remark, h.changed_at,
              u.full_name AS changed_by_name, u.role AS changed_by_role
       FROM complaint_status_history h
       LEFT JOIN users u ON u.id = h.changed_by
       WHERE h.complaint_id = $1
       ORDER BY h.changed_at ASC, h.id ASC`,
      [complaintId]
    );

    return res.json({
      complaint: mapComplaintRow(complaintResult.rows[0]),
      history: historyResult.rows,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/complaints
 * Creates a complaint in Pending status and records its initial history row atomically.
 */
async function createComplaint(req, res, next) {
  const { valid, errors, data } = validateComplaintPayload(req.body);
  if (!valid) {
    return res.status(400).json({ error: errors[0], errors });
  }

  const userId = req.session.user.id;
  const photoData = req.file ? req.file.buffer : null;
  const photoMime = req.file ? req.file.validatedMime : null;
  const photoSize = req.file ? req.file.size : null;

  const client = await getClient();
  try {
    await client.query('BEGIN');

    // tracking_code is generated atomically by complaint_tracking_seq DEFAULT in PostgreSQL
    const insertResult = await client.query(
      `INSERT INTO complaints
         (user_id, title, category, lga, ward, location, description, status, photo_data, photo_mime, photo_size)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'Pending', $8, $9, $10)
       RETURNING id, tracking_code, user_id, title, category, lga, ward, location, description,
                 status, admin_remarks, photo_mime, photo_size, created_at, updated_at`,
      [
        userId,
        data.title,
        data.category,
        data.lga,
        data.ward,
        data.location,
        data.description,
        photoData,
        photoMime,
        photoSize,
      ]
    );

    const created = insertResult.rows[0];

    await client.query(
      `INSERT INTO complaint_status_history
         (complaint_id, old_status, new_status, remark, changed_by)
       VALUES ($1, NULL, 'Pending', $2, $3)`,
      [created.id, 'Complaint submitted by resident.', userId]
    );

    await client.query('COMMIT');

    return res.status(201).json({
      message: 'Complaint submitted successfully.',
      complaint: mapComplaintRow(created),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    return next(err);
  } finally {
    client.release();
  }
}

/**
 * PUT /api/complaints/:id
 * Allows resident to edit their own complaint ONLY while status === 'Pending'.
 */
async function updateMyComplaint(req, res, next) {
  try {
    const complaintId = parsePositiveInt(req.params.id);
    if (!complaintId) {
      return res.status(400).json({ error: 'Invalid complaint ID.' });
    }

    const userId = req.session.user.id;

    const existingResult = await query(
      'SELECT id, status FROM complaints WHERE id = $1 AND user_id = $2',
      [complaintId, userId]
    );

    if (existingResult.rowCount === 0) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    if (existingResult.rows[0].status !== 'Pending') {
      return res.status(403).json({
        error: 'Only Pending complaints can be edited by residents.',
      });
    }

    const { valid, errors, data } = validateComplaintPayload(req.body);
    if (!valid) {
      return res.status(400).json({ error: errors[0], errors });
    }

    const removePhoto = req.body && req.body.remove_photo === 'true';

    let sql;
    let params;

    if (req.file) {
      sql = `
        UPDATE complaints
        SET title = $1, category = $2, lga = $3, ward = $4, location = $5, description = $6,
            photo_data = $7, photo_mime = $8, photo_size = $9, updated_at = NOW()
        WHERE id = $10 AND user_id = $11 AND status = 'Pending'
        RETURNING id, tracking_code, user_id, title, category, lga, ward, location, description,
                  status, admin_remarks, photo_mime, photo_size, created_at, updated_at
      `;
      params = [
        data.title,
        data.category,
        data.lga,
        data.ward,
        data.location,
        data.description,
        req.file.buffer,
        req.file.validatedMime,
        req.file.size,
        complaintId,
        userId,
      ];
    } else if (removePhoto) {
      sql = `
        UPDATE complaints
        SET title = $1, category = $2, lga = $3, ward = $4, location = $5, description = $6,
            photo_data = NULL, photo_mime = NULL, photo_size = NULL, updated_at = NOW()
        WHERE id = $7 AND user_id = $8 AND status = 'Pending'
        RETURNING id, tracking_code, user_id, title, category, lga, ward, location, description,
                  status, admin_remarks, photo_mime, photo_size, created_at, updated_at
      `;
      params = [data.title, data.category, data.lga, data.ward, data.location, data.description, complaintId, userId];
    } else {
      sql = `
        UPDATE complaints
        SET title = $1, category = $2, lga = $3, ward = $4, location = $5, description = $6, updated_at = NOW()
        WHERE id = $7 AND user_id = $8 AND status = 'Pending'
        RETURNING id, tracking_code, user_id, title, category, lga, ward, location, description,
                  status, admin_remarks, photo_mime, photo_size, created_at, updated_at
      `;
      params = [data.title, data.category, data.lga, data.ward, data.location, data.description, complaintId, userId];
    }

    const updated = await query(sql, params);
    if (updated.rowCount === 0) {
      return res.status(409).json({
        error: 'Complaint could not be updated because it is no longer Pending.',
      });
    }

    return res.json({
      message: 'Complaint updated successfully.',
      complaint: mapComplaintRow(updated.rows[0]),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/complaints/:id
 * Allows resident to delete their own complaint ONLY while status === 'Pending'.
 */
async function deleteMyComplaint(req, res, next) {
  try {
    const complaintId = parsePositiveInt(req.params.id);
    if (!complaintId) {
      return res.status(400).json({ error: 'Invalid complaint ID.' });
    }

    const userId = req.session.user.id;

    const existingResult = await query(
      'SELECT id, status FROM complaints WHERE id = $1 AND user_id = $2',
      [complaintId, userId]
    );

    if (existingResult.rowCount === 0) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    if (existingResult.rows[0].status !== 'Pending') {
      return res.status(403).json({
        error: 'Only Pending complaints can be deleted by residents.',
      });
    }

    const deleted = await query(
      "DELETE FROM complaints WHERE id = $1 AND user_id = $2 AND status = 'Pending' RETURNING id",
      [complaintId, userId]
    );

    if (deleted.rowCount === 0) {
      return res.status(409).json({
        error: 'Complaint could not be deleted because it is no longer Pending.',
      });
    }

    return res.json({ message: 'Complaint deleted successfully.' });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/complaints/:id/photo
 * Streams the stored JPG/PNG photo only to the complaint owner or an admin.
 */
async function getComplaintPhoto(req, res, next) {
  try {
    const complaintId = parsePositiveInt(req.params.id);
    if (!complaintId) {
      return res.status(400).json({ error: 'Invalid complaint ID.' });
    }

    const result = await query(
      'SELECT user_id, photo_data, photo_mime FROM complaints WHERE id = $1',
      [complaintId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    const row = result.rows[0];
    const isOwner = row.user_id === req.session.user.id;
    const isAdmin = req.session.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    if (!row.photo_data || !row.photo_mime) {
      return res.status(404).json({ error: 'No photo attached to this complaint.' });
    }

    res.setHeader('Content-Type', row.photo_mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.send(row.photo_data);
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/complaints/:id/withdraw
 * Allows resident to withdraw their own complaint ONLY while status === 'Pending'.
 * Marks status = 'Withdrawn' and preserves the full history trail.
 */
async function withdrawMyComplaint(req, res, next) {
  const complaintId = parsePositiveInt(req.params.id);
  if (!complaintId) {
    return res.status(400).json({ error: 'Invalid complaint ID.' });
  }

  const { valid, errors, data } = validateWithdrawPayload(req.body);
  if (!valid) {
    return res.status(400).json({ error: errors[0], errors });
  }

  const userId = req.session.user.id;
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const currentResult = await client.query(
      'SELECT id, status FROM complaints WHERE id = $1 AND user_id = $2 FOR UPDATE',
      [complaintId, userId]
    );

    if (currentResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    if (currentResult.rows[0].status !== 'Pending') {
      await client.query('ROLLBACK');
      return res.status(403).json({
        error: 'Only Pending complaints can be withdrawn by residents.',
      });
    }

    const updatedResult = await client.query(
      `UPDATE complaints
       SET status = 'Withdrawn', updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND status = 'Pending'
       RETURNING id, tracking_code, user_id, title, category, lga, ward, location, description,
                 status, admin_remarks, photo_mime, photo_size, created_at, updated_at`,
      [complaintId, userId]
    );

    await client.query(
      `INSERT INTO complaint_status_history
         (complaint_id, old_status, new_status, remark, changed_by)
       VALUES ($1, 'Pending', 'Withdrawn', $2, $3)`,
      [complaintId, data.remark, userId]
    );

    await client.query('COMMIT');

    const historyResult = await query(
      `SELECT h.id, h.old_status, h.new_status, h.remark, h.changed_at,
              u.full_name AS changed_by_name, u.role AS changed_by_role
       FROM complaint_status_history h
       LEFT JOIN users u ON u.id = h.changed_by
       WHERE h.complaint_id = $1
       ORDER BY h.changed_at ASC, h.id ASC`,
      [complaintId]
    );

    return res.json({
      message: 'Complaint withdrawn successfully.',
      complaint: mapComplaintRow(updatedResult.rows[0]),
      history: historyResult.rows,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    return next(err);
  } finally {
    client.release();
  }
}

module.exports = {
  listMyComplaints,
  getMyComplaintById,
  createComplaint,
  updateMyComplaint,
  withdrawMyComplaint,
  deleteMyComplaint,
  getComplaintPhoto,
};
