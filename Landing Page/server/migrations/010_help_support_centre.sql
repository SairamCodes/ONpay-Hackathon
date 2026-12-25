-- Migration 010: Help & Support Centre enhancements (subject, urgency, transaction snapshot, support_replies, RLS & indexes)
-- Backward-compatible and idempotent.

-- 1. Enhance support_tickets with subject, urgency flag, and transaction status snapshot
ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS subject text NULL,
  ADD COLUMN IF NOT EXISTS is_urgent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS transaction_status_snapshot text NULL;

-- Expand category check constraint while preserving all existing categories
ALTER TABLE public.support_tickets DROP CONSTRAINT IF EXISTS support_tickets_category_check;
ALTER TABLE public.support_tickets
  ADD CONSTRAINT support_tickets_category_check
  CHECK (
    category IN (
      'CASH_HANDOVER',
      'UPI_COORDINATION',
      'USER_MISCONDUCT',
      'SUSPICIOUS_ACTIVITY',
      'INCORRECT_LISTING',
      'ACCOUNT_ISSUE',
      'AUTHENTICATION',
      'LOCATION_DISCOVERY',
      'TRANSACTIONS',
      'UPI',
      'ACCOUNT',
      'SAFETY_DISPUTE',
      'OTHER'
    )
  );

CREATE INDEX IF NOT EXISTS idx_support_tickets_transaction
  ON public.support_tickets (transaction_id)
  WHERE transaction_id IS NOT NULL;

-- 2. Create support_replies table for threaded ticket conversations
CREATE TABLE IF NOT EXISTS public.support_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  sender_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  sender_role text NOT NULL DEFAULT 'STUDENT' CHECK (sender_role IN ('STUDENT', 'ADMIN')),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_replies_ticket_created
  ON public.support_replies (ticket_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_support_replies_sender
  ON public.support_replies (sender_id);

-- 3. Row Level Security: deny direct unauthenticated/anon table access;
-- ONPay backend enforces HTTP-only session auth + ticket ownership on every support API call.
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_replies ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'support_tickets' AND policyname = 'support_tickets_deny_anon'
  ) THEN
    CREATE POLICY support_tickets_deny_anon ON public.support_tickets
      FOR ALL TO anon, authenticated
      USING (FALSE)
      WITH CHECK (FALSE);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'support_replies' AND policyname = 'support_replies_deny_anon'
  ) THEN
    CREATE POLICY support_replies_deny_anon ON public.support_replies
      FOR ALL TO anon, authenticated
      USING (FALSE)
      WITH CHECK (FALSE);
  END IF;
END $$;
