-- 009_nullable_conversation_exchange.sql
-- Allows one-to-one conversations started from Nearby Radar before an exchange exists,
-- while preserving unique participant-pair uniqueness.

ALTER TABLE public.conversations
  ALTER COLUMN exchange_id DROP NOT NULL;
