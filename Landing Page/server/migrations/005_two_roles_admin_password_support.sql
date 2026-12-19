-- Migration 005: Two-Role Model (STUDENT, ADMIN), Admin Password Auth, and Support Tickets

-- 1. Add password_hash to users for Admin email+password authentication
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS password_hash text;

-- 2. Safely migrate any CAMPUS_MODERATOR users to STUDENT (preserving historical audit_logs intact)
UPDATE users
SET role = 'STUDENT', is_moderator = FALSE
WHERE role = 'CAMPUS_MODERATOR';

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('STUDENT', 'ADMIN'));

-- 3. Persistent Support Tickets / Issue Reporting Table
CREATE TABLE IF NOT EXISTS support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code text UNIQUE NOT NULL,
  student_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (
    category IN (
      'CASH_HANDOVER',
      'UPI_COORDINATION',
      'USER_MISCONDUCT',
      'SUSPICIOUS_ACTIVITY',
      'INCORRECT_LISTING',
      'ACCOUNT_ISSUE',
      'OTHER'
    )
  ),
  transaction_id uuid NULL REFERENCES transactions(id) ON DELETE SET NULL,
  description text NOT NULL,
  evidence_note text NULL,
  status text NOT NULL DEFAULT 'OPEN' CHECK (
    status IN ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED')
  ),
  admin_response text NULL,
  internal_note text NULL,
  student_followup text NULL,
  reviewed_by text NULL,
  resolved_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_student ON support_tickets (student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets (status, created_at DESC);
