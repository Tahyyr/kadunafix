-- ============================================================================
-- Community Complaint Reporting System (SIWES Project #51)
-- Database Schema (Compatible with PostgreSQL 13+ and Aiven PostgreSQL)
-- Safe & idempotent: never drops or overwrites existing tables or data.
-- ============================================================================

-- 1. Sequence for guaranteed-unique, race-condition-free tracking codes
--    Example output: CMP-2026-00001, CMP-2026-00002, ...
CREATE SEQUENCE IF NOT EXISTS complaint_tracking_seq
  START WITH 1
  INCREMENT BY 1;

-- 2. Users table (residents and administrators)
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  full_name     VARCHAR(120) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  phone         VARCHAR(30),
  address       VARCHAR(255),
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'resident'
                CHECK (role IN ('resident', 'admin')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 3. Complaints table (includes optional JPG/PNG photo stored in PostgreSQL)
CREATE TABLE IF NOT EXISTS complaints (
  id            SERIAL PRIMARY KEY,
  tracking_code VARCHAR(24)  NOT NULL UNIQUE
                DEFAULT (
                  'CMP-' ||
                  TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY') ||
                  '-' ||
                  LPAD(nextval('complaint_tracking_seq')::text, 5, '0')
                ),
  user_id       INTEGER      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         VARCHAR(150) NOT NULL,
  category      VARCHAR(40)  NOT NULL
                CONSTRAINT chk_complaints_category
                CHECK (category IN ('Road', 'Water', 'Streetlight', 'Drainage and Flooding', 'Waste', 'Electricity', 'Other')),
  lga           VARCHAR(100) NOT NULL DEFAULT 'Not specified',
  ward          VARCHAR(100) NOT NULL DEFAULT 'Not specified',
  location      VARCHAR(200) NOT NULL,
  description   TEXT         NOT NULL,
  status        VARCHAR(20)  NOT NULL DEFAULT 'Pending'
                CONSTRAINT chk_complaints_status
                CHECK (status IN ('Pending', 'In Progress', 'Resolved', 'Rejected', 'Withdrawn')),
  admin_remarks TEXT,
  photo_data    BYTEA,
  photo_mime    VARCHAR(50)
                CHECK (photo_mime IS NULL OR photo_mime IN ('image/jpeg', 'image/png')),
  photo_size    INTEGER
                CHECK (photo_size IS NULL OR (photo_size > 0 AND photo_size <= 1048576)),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 4. Complaint status history table (full audit trail of every status change)
CREATE TABLE IF NOT EXISTS complaint_status_history (
  id            SERIAL PRIMARY KEY,
  complaint_id  INTEGER     NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  old_status    VARCHAR(20)
                CONSTRAINT chk_history_old_status
                CHECK (old_status IS NULL OR old_status IN ('Pending', 'In Progress', 'Resolved', 'Rejected', 'Withdrawn')),
  new_status    VARCHAR(20) NOT NULL
                CONSTRAINT chk_history_new_status
                CHECK (new_status IN ('Pending', 'In Progress', 'Resolved', 'Rejected', 'Withdrawn')),
  remark        TEXT,
  changed_by    INTEGER     REFERENCES users(id) ON DELETE SET NULL,
  changed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. PostgreSQL session store table (used by connect-pg-simple)
CREATE TABLE IF NOT EXISTS user_sessions (
  sid    VARCHAR      NOT NULL PRIMARY KEY,
  sess   JSON         NOT NULL,
  expire TIMESTAMP(6) NOT NULL
);

-- 6. Performance indexes
CREATE INDEX IF NOT EXISTS idx_complaints_user_id
  ON complaints(user_id);

CREATE INDEX IF NOT EXISTS idx_complaints_status_category
  ON complaints(status, category);

CREATE INDEX IF NOT EXISTS idx_complaints_created_at
  ON complaints(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_history_complaint_changed
  ON complaint_status_history(complaint_id, changed_at ASC);

CREATE INDEX IF NOT EXISTS idx_user_sessions_expire
  ON user_sessions(expire);

-- 7. Safe non-destructive migration for existing databases adding 'Withdrawn' status
DO $$
DECLARE
  c_name TEXT;
BEGIN
  -- Upgrade complaints.status CHECK constraint if it does not yet include 'Withdrawn'
  FOR c_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'complaints'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
      AND pg_get_constraintdef(oid) NOT ILIKE '%Withdrawn%'
  LOOP
    EXECUTE format('ALTER TABLE complaints DROP CONSTRAINT %I', c_name);
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'complaints'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%Withdrawn%'
  ) THEN
    ALTER TABLE complaints
      ADD CONSTRAINT chk_complaints_status
      CHECK (status IN ('Pending', 'In Progress', 'Resolved', 'Rejected', 'Withdrawn'));
  END IF;

  -- Upgrade complaint_status_history CHECK constraints if needed
  FOR c_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'complaint_status_history'::regclass
      AND contype = 'c'
      AND (pg_get_constraintdef(oid) ILIKE '%old_status%' OR pg_get_constraintdef(oid) ILIKE '%new_status%')
      AND pg_get_constraintdef(oid) NOT ILIKE '%Withdrawn%'
  LOOP
    EXECUTE format('ALTER TABLE complaint_status_history DROP CONSTRAINT %I', c_name);
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'complaint_status_history'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%old_status%'
      AND pg_get_constraintdef(oid) ILIKE '%Withdrawn%'
  ) THEN
    ALTER TABLE complaint_status_history
      ADD CONSTRAINT chk_history_old_status
      CHECK (old_status IS NULL OR old_status IN ('Pending', 'In Progress', 'Resolved', 'Rejected', 'Withdrawn'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'complaint_status_history'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%new_status%'
      AND pg_get_constraintdef(oid) ILIKE '%Withdrawn%'
  ) THEN
    ALTER TABLE complaint_status_history
      ADD CONSTRAINT chk_history_new_status
      CHECK (new_status IN ('Pending', 'In Progress', 'Resolved', 'Rejected', 'Withdrawn'));
  END IF;

  -- Add lga and ward columns to existing complaints table if missing
  ALTER TABLE complaints ADD COLUMN IF NOT EXISTS lga VARCHAR(100) NOT NULL DEFAULT 'Not specified';
  ALTER TABLE complaints ADD COLUMN IF NOT EXISTS ward VARCHAR(100) NOT NULL DEFAULT 'Not specified';

  -- Upgrade complaints.category CHECK constraint if it does not yet include 'Drainage and Flooding'
  ALTER TABLE complaints ALTER COLUMN category TYPE VARCHAR(40);
  FOR c_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'complaints'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%category%'
      AND pg_get_constraintdef(oid) NOT ILIKE '%Drainage and Flooding%'
  LOOP
    EXECUTE format('ALTER TABLE complaints DROP CONSTRAINT %I', c_name);
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'complaints'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%Drainage and Flooding%'
  ) THEN
    ALTER TABLE complaints
      ADD CONSTRAINT chk_complaints_category
      CHECK (category IN ('Road', 'Water', 'Streetlight', 'Drainage and Flooding', 'Waste', 'Electricity', 'Other'));
  END IF;
END $$;

-- 8. Contact messages submitted via public Contact page
CREATE TABLE IF NOT EXISTS contact_messages (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(120) NOT NULL,
  email      VARCHAR(255) NOT NULL,
  subject    VARCHAR(150) NOT NULL,
  message    TEXT         NOT NULL,
  is_read    BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at
  ON contact_messages(created_at DESC);
