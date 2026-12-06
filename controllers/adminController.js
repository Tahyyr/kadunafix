/**
 * controllers/adminController.js
 * ------------------------------
 * Administrator dashboard, search/filtering, edit, delete, and status/remark updates.
 * All routes using these handlers are protected by requireAuth + requireRole('admin').
 */

const { query, getClient } = require('../config/db');
const {
  ALLOWED_CATEGORIES,
  ALLOWED_STATUSES,
  cleanString,
  parsePositiveInt,
  validateComplaintPayload,
  validateStatusUpdate,
} = require('../utils/validators');

function escapeLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

function mapAdminComplaintRow(row) {
  return {
    id: row.id,
    tracking_code: row.tracking_code,
    user_id: row.user_id,
    resident_name: row.resident_name,
    resident_email: row.resident_email,
    resident_phone: row.resident_phone,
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
 * GET /api/admin/stats
 * Returns status and category breakdown counts for the admin dashboard.
 */
async function getStats(_req, res, next) {
  try {
    const statusResult = await query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'Pending')::int AS pending,
        COUNT(*) FILTER (WHERE status = 'In Progress')::int AS in_progress,
        COUNT(*) FILTER (WHERE status = 'Resolved')::int AS resolved,
        COUNT(*) FILTER (WHERE status = 'Rejected')::int AS rejected,
        COUNT(*) FILTER (WHERE status = 'Withdrawn')::int AS withdrawn
      FROM complaints
    `);

    const categoryResult = await query(`
      SELECT category, COUNT(*)::int AS count
      FROM complaints
      GROUP BY category
    `);

    const byCategory = {
      Road: 0,
      Water: 0,
      Streetlight: 0,
      'Drainage and Flooding': 0,
      Waste: 0,
      Electricity: 0,
      Other: 0,
    };
    for (const row of categoryResult.rows) {
      byCategory[row.category] = row.count;
    }

    return res.json({
      counts: statusResult.rows[0],
      byCategory,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/admin/complaints
 * Lists all complaints across all residents with search, status, and category filters.
 */
async function listAllComplaints(req, res, next) {
  try {
    const search = cleanString(req.query.search);
    const category = cleanString(req.query.category);
    const status = cleanString(req.query.status);

    const conditions = [];
    const params = [];

    if (category) {
      if (!ALLOWED_CATEGORIES.includes(category)) {
        return res.status(400).json({ error: 'Invalid category filter.' });
      }
      params.push(category);
      conditions.push(`c.category = $${params.length}`);
    }

    if (status) {
      if (!ALLOWED_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid status filter.' });
      }
      params.push(status);
      conditions.push(`c.status = $${params.length}`);
    }

    if (search) {
      params.push(`%${escapeLike(search)}%`);
      const idx = params.length;
      conditions.push(`(
        c.tracking_code ILIKE $${idx} ESCAPE '\\' OR
        c.title ILIKE $${idx} ESCAPE '\\' OR
        c.lga ILIKE $${idx} ESCAPE '\\' OR
        c.ward ILIKE $${idx} ESCAPE '\\' OR
        c.location ILIKE $${idx} ESCAPE '\\' OR
        c.description ILIKE $${idx} ESCAPE '\\' OR
        u.full_name ILIKE $${idx} ESCAPE '\\' OR
        u.email ILIKE $${idx} ESCAPE '\\'
      )`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT c.id, c.tracking_code, c.user_id, c.title, c.category, c.lga, c.ward, c.location,
             c.description, c.status, c.admin_remarks, c.photo_mime, c.photo_size,
             c.created_at, c.updated_at,
             u.full_name AS resident_name, u.email AS resident_email, u.phone AS resident_phone
      FROM complaints c
      JOIN users u ON u.id = c.user_id
      ${whereClause}
      ORDER BY c.created_at DESC, c.id DESC
    `;

    const result = await query(sql, params);
    return res.json({
      complaints: result.rows.map(mapAdminComplaintRow),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/admin/complaints/:id
 */
async function getComplaintById(req, res, next) {
  try {
    const complaintId = parsePositiveInt(req.params.id);
    if (!complaintId) {
      return res.status(400).json({ error: 'Invalid complaint ID.' });
    }

    const complaintResult = await query(
      `SELECT c.id, c.tracking_code, c.user_id, c.title, c.category, c.lga, c.ward, c.location,
              c.description, c.status, c.admin_remarks, c.photo_mime, c.photo_size,
              c.created_at, c.updated_at,
              u.full_name AS resident_name, u.email AS resident_email, u.phone AS resident_phone
       FROM complaints c
       JOIN users u ON u.id = c.user_id
       WHERE c.id = $1`,
      [complaintId]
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
      complaint: mapAdminComplaintRow(complaintResult.rows[0]),
      history: historyResult.rows,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/admin/complaints/:id
 * Allows admin to edit complaint details (any status).
 */
async function updateComplaint(req, res, next) {
  try {
    const complaintId = parsePositiveInt(req.params.id);
    if (!complaintId) {
      return res.status(400).json({ error: 'Invalid complaint ID.' });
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
        WHERE id = $10
        RETURNING id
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
      ];
    } else if (removePhoto) {
      sql = `
        UPDATE complaints
        SET title = $1, category = $2, lga = $3, ward = $4, location = $5, description = $6,
            photo_data = NULL, photo_mime = NULL, photo_size = NULL, updated_at = NOW()
        WHERE id = $7
        RETURNING id
      `;
      params = [data.title, data.category, data.lga, data.ward, data.location, data.description, complaintId];
    } else {
      sql = `
        UPDATE complaints
        SET title = $1, category = $2, lga = $3, ward = $4, location = $5, description = $6, updated_at = NOW()
        WHERE id = $7
        RETURNING id
      `;
      params = [data.title, data.category, data.lga, data.ward, data.location, data.description, complaintId];
    }

    const updated = await query(sql, params);
    if (updated.rowCount === 0) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    const fullResult = await query(
      `SELECT c.id, c.tracking_code, c.user_id, c.title, c.category, c.lga, c.ward, c.location,
              c.description, c.status, c.admin_remarks, c.photo_mime, c.photo_size,
              c.created_at, c.updated_at,
              u.full_name AS resident_name, u.email AS resident_email, u.phone AS resident_phone
       FROM complaints c
       JOIN users u ON u.id = c.user_id
       WHERE c.id = $1`,
      [complaintId]
    );

    return res.json({
      message: 'Complaint updated by admin.',
      complaint: mapAdminComplaintRow(fullResult.rows[0]),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/admin/complaints/:id/status
 * Atomically updates complaint status & remarks and appends a status history entry.
 */
async function updateComplaintStatus(req, res, next) {
  const complaintId = parsePositiveInt(req.params.id);
  if (!complaintId) {
    return res.status(400).json({ error: 'Invalid complaint ID.' });
  }

  const { valid, errors, data } = validateStatusUpdate(req.body);
  if (!valid) {
    return res.status(400).json({ error: errors[0], errors });
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const currentResult = await client.query(
      'SELECT id, status, admin_remarks FROM complaints WHERE id = $1 FOR UPDATE',
      [complaintId]
    );

    if (currentResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    const oldStatus = currentResult.rows[0].status;
    if (oldStatus === 'Withdrawn') {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'This complaint was withdrawn by the resident and cannot be changed.',
      });
    }

    const nextRemarks =
      data.remark !== null ? data.remark : currentResult.rows[0].admin_remarks;

    await client.query(
      `UPDATE complaints
       SET status = $1, admin_remarks = $2, updated_at = NOW()
       WHERE id = $3`,
      [data.status, nextRemarks, complaintId]
    );

    await client.query(
      `INSERT INTO complaint_status_history
         (complaint_id, old_status, new_status, remark, changed_by)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        complaintId,
        oldStatus,
        data.status,
        data.remark || `Status set to ${data.status}.`,
        req.session.user.id,
      ]
    );

    await client.query('COMMIT');

    const [updatedResult, historyResult] = await Promise.all([
      query(
        `SELECT c.id, c.tracking_code, c.user_id, c.title, c.category, c.lga, c.ward, c.location,
                c.description, c.status, c.admin_remarks, c.photo_mime, c.photo_size,
                c.created_at, c.updated_at,
                u.full_name AS resident_name, u.email AS resident_email, u.phone AS resident_phone
         FROM complaints c
         JOIN users u ON u.id = c.user_id
         WHERE c.id = $1`,
        [complaintId]
      ),
      query(
        `SELECT h.id, h.old_status, h.new_status, h.remark, h.changed_at,
                u.full_name AS changed_by_name, u.role AS changed_by_role
         FROM complaint_status_history h
         LEFT JOIN users u ON u.id = h.changed_by
         WHERE h.complaint_id = $1
         ORDER BY h.changed_at ASC, h.id ASC`,
        [complaintId]
      ),
    ]);

    return res.json({
      message: 'Complaint status updated.',
      complaint: mapAdminComplaintRow(updatedResult.rows[0]),
      history: historyResult.rows,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    return next(err);
  } finally {
    client.release();
  }
}

/**
 * DELETE /api/admin/complaints/:id
 */
async function deleteComplaint(req, res, next) {
  try {
    const complaintId = parsePositiveInt(req.params.id);
    if (!complaintId) {
      return res.status(400).json({ error: 'Invalid complaint ID.' });
    }

    const deleted = await query(
      'DELETE FROM complaints WHERE id = $1 RETURNING id',
      [complaintId]
    );

    if (deleted.rowCount === 0) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    return res.json({ message: 'Complaint deleted by admin.' });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/admin/contacts
 */
async function listContactMessages(_req, res, next) {
  try {
    const result = await query(
      `SELECT id, name, email, subject, message, is_read, created_at
       FROM contact_messages
       ORDER BY is_read ASC, created_at DESC, id DESC`
    );
    return res.json({ messages: result.rows });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/admin/contacts/:id/read
 */
async function markContactRead(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid message ID.' });
    }
    const updated = await query(
      `UPDATE contact_messages
       SET is_read = TRUE
       WHERE id = $1
       RETURNING id, is_read`,
      [id]
    );
    if (updated.rowCount === 0) {
      return res.status(404).json({ error: 'Contact message not found.' });
    }
    return res.json({ message: 'Marked as read.', contact: updated.rows[0] });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getStats,
  listAllComplaints,
  getComplaintById,
  updateComplaint,
  updateComplaintStatus,
  deleteComplaint,
  listContactMessages,
  markContactRead,
};
