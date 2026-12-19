-- R4: Role-Based Access Control, Student Contact Privacy, Audit Trail, and Rate Limiting

-- 1. Users: role, phone_number, and moderation block fields
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'STUDENT',
  ADD COLUMN IF NOT EXISTS phone_number text,
  ADD COLUMN IF NOT EXISTS is_blocked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS blocked_reason text,
  ADD COLUMN IF NOT EXISTS blocked_at timestamptz,
  ADD COLUMN IF NOT EXISTS blocked_by text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_role_check'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_role_check
      CHECK (role IN ('STUDENT', 'CAMPUS_MODERATOR', 'ADMIN'));
  END IF;
END $$;

-- Sync existing moderators to CAMPUS_MODERATOR role
UPDATE users
SET role = 'CAMPUS_MODERATOR'
WHERE is_moderator = TRUE AND role = 'STUDENT';

-- 2. Cash requests: support moderator listing removal
ALTER TABLE cash_requests
  ADD COLUMN IF NOT EXISTS removed_by text,
  ADD COLUMN IF NOT EXISTS removed_at timestamptz,
  ADD COLUMN IF NOT EXISTS removal_reason text;

ALTER TABLE cash_requests DROP CONSTRAINT IF EXISTS cash_requests_status_check;
ALTER TABLE cash_requests
  ADD CONSTRAINT cash_requests_status_check
  CHECK (status IN ('PENDING', 'MATCHED', 'CANCELLED', 'EXPIRED', 'REMOVED'));

-- 3. Persistent Admin & Moderator Audit Trail
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id text NOT NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('STUDENT', 'CAMPUS_MODERATOR', 'ADMIN', 'SYSTEM')),
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('SUCCESS', 'FAILURE')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs (actor_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs (action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_target ON audit_logs (target_id);

-- 4. Shared Persistent Rate Limit Store
CREATE TABLE IF NOT EXISTS rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL DEFAULT 0,
  window_start timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_expires_at ON rate_limits (expires_at);
