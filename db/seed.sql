-- ============================================================================
-- Community Complaint Reporting System (SIWES Project #51)
-- Sample Data Script (Safe for live databases)
--
-- Security rule:
--   This script NEVER creates sample user accounts with known passwords.
--   It attaches sample complaints to an existing user (preferring a resident,
--   or the first user in `users`), and skips duplicates if run multiple times.
-- ============================================================================

DO $$
DECLARE
  target_user_id  INTEGER;
  admin_user_id   INTEGER;
  c_id            INTEGER;
BEGIN
  -- Prefer an existing resident account; fall back to any existing user
  SELECT id INTO target_user_id
  FROM users
  WHERE role = 'resident'
  ORDER BY id ASC
  LIMIT 1;

  IF target_user_id IS NULL THEN
    SELECT id INTO target_user_id
    FROM users
    ORDER BY id ASC
    LIMIT 1;
  END IF;

  IF target_user_id IS NULL THEN
    RAISE NOTICE 'No users found in database. Create an admin (npm run db:admin) or register a resident first, then re-run seed.';
    RETURN;
  END IF;

  SELECT id INTO admin_user_id
  FROM users
  WHERE role = 'admin'
  ORDER BY id ASC
  LIMIT 1;

  -- Sample 1: Road (Pending)
  IF NOT EXISTS (SELECT 1 FROM complaints WHERE title = 'Deep pothole near Market Junction') THEN
    INSERT INTO complaints (user_id, title, category, location, description, status)
    VALUES (
      target_user_id,
      'Deep pothole near Market Junction',
      'Road',
      'Market Junction, Ward 3',
      'A wide pothole has formed near the pedestrian crossing, causing motorists to swerve into oncoming traffic.',
      'Pending'
    )
    RETURNING id INTO c_id;

    INSERT INTO complaint_status_history (complaint_id, old_status, new_status, remark, changed_by)
    VALUES (c_id, NULL, 'Pending', 'Complaint submitted by resident.', target_user_id);
  END IF;

  -- Sample 2: Water (In Progress)
  IF NOT EXISTS (SELECT 1 FROM complaints WHERE title = 'Burst water pipe along Independence Avenue') THEN
    INSERT INTO complaints (user_id, title, category, location, description, status, admin_remarks)
    VALUES (
      target_user_id,
      'Burst water pipe along Independence Avenue',
      'Water',
      'No. 14 Independence Avenue',
      'Clean water has been leaking from an underground main pipe since yesterday morning, flooding the roadside.',
      'In Progress',
      'Maintenance crew dispatched for pipe isolation and repair.'
    )
    RETURNING id INTO c_id;

    INSERT INTO complaint_status_history (complaint_id, old_status, new_status, remark, changed_by)
    VALUES
      (c_id, NULL, 'Pending', 'Complaint submitted by resident.', target_user_id),
      (c_id, 'Pending', 'In Progress', 'Maintenance crew dispatched for pipe isolation and repair.', COALESCE(admin_user_id, target_user_id));
  END IF;

  -- Sample 3: Streetlight (Resolved)
  IF NOT EXISTS (SELECT 1 FROM complaints WHERE title = 'Broken streetlight poles at Unity Crescent') THEN
    INSERT INTO complaints (user_id, title, category, location, description, status, admin_remarks)
    VALUES (
      target_user_id,
      'Broken streetlight poles at Unity Crescent',
      'Streetlight',
      'Unity Crescent Phase 2',
      'Three consecutive streetlights have been dark for two weeks, creating safety concerns at night.',
      'Resolved',
      'Faulty LED drivers and timer relay replaced; lights tested and working.'
    )
    RETURNING id INTO c_id;

    INSERT INTO complaint_status_history (complaint_id, old_status, new_status, remark, changed_by)
    VALUES
      (c_id, NULL, 'Pending', 'Complaint submitted by resident.', target_user_id),
      (c_id, 'Pending', 'In Progress', 'Electrical team assigned to inspect the feeder line.', COALESCE(admin_user_id, target_user_id)),
      (c_id, 'In Progress', 'Resolved', 'Faulty LED drivers and timer relay replaced; lights tested and working.', COALESCE(admin_user_id, target_user_id));
  END IF;

  -- Sample 4: Other (Rejected)
  IF NOT EXISTS (SELECT 1 FROM complaints WHERE title = 'Private compound fence dispute') THEN
    INSERT INTO complaints (user_id, title, category, location, description, status, admin_remarks)
    VALUES (
      target_user_id,
      'Private compound fence dispute',
      'Other',
      'Plot 9 Sabo Lane',
      'Requesting municipal intervention regarding boundary wall placement between two private properties.',
      'Rejected',
      'Private land boundary disputes fall outside municipal works; please contact the Lands & Survey mediation office.'
    )
    RETURNING id INTO c_id;

    INSERT INTO complaint_status_history (complaint_id, old_status, new_status, remark, changed_by)
    VALUES
      (c_id, NULL, 'Pending', 'Complaint submitted by resident.', target_user_id),
      (c_id, 'Pending', 'Rejected', 'Private land boundary disputes fall outside municipal works; please contact the Lands & Survey mediation office.', COALESCE(admin_user_id, target_user_id));
  END IF;
END $$;
