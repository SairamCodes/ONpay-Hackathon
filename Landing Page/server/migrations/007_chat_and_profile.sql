-- 007_chat_and_profile.sql
-- Adds student username support on users and persistent conversations + messages tables for ONPay Real-Time Chat.
-- Backward-compatible and idempotent.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS username TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower_unique
  ON public.users (LOWER(username))
  WHERE username IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exchange_id UUID NOT NULL UNIQUE REFERENCES public.transactions(id) ON DELETE CASCADE,
  participant_one TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  participant_two TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT conversations_distinct_participants CHECK (participant_one <> participant_two)
);

CREATE INDEX IF NOT EXISTS idx_conversations_p1_updated
  ON public.conversations (participant_one, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_conversations_p2_updated
  ON public.conversations (participant_two, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_created
  ON public.messages (conversation_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_messages_unread
  ON public.messages (conversation_id, sender_id)
  WHERE read_at IS NULL;

-- Row Level Security: deny direct unauthenticated/anon table access;
-- ONPay backend enforces HTTP-only session auth + participant ownership on every chat API call.
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'conversations' AND policyname = 'conversations_deny_anon'
  ) THEN
    CREATE POLICY conversations_deny_anon ON public.conversations
      FOR ALL TO anon, authenticated
      USING (FALSE)
      WITH CHECK (FALSE);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'messages' AND policyname = 'messages_deny_anon'
  ) THEN
    CREATE POLICY messages_deny_anon ON public.messages
      FOR ALL TO anon, authenticated
      USING (FALSE)
      WITH CHECK (FALSE);
  END IF;
END $$;

-- Add tables to supabase_realtime publication if available
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END IF;
END $$;
