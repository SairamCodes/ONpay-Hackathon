-- 008_unique_pair_conversations.sql
-- Enforces one canonical conversation per unique student pair,
-- safely merging any existing duplicate conversations while preserving all messages and exchange records.

-- 1. Optional exchange context on individual messages
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS exchange_id UUID NULL REFERENCES public.transactions(id) ON DELETE SET NULL;

-- 2. Drop per-exchange uniqueness before merging duplicate pair conversations
ALTER TABLE public.conversations
  DROP CONSTRAINT IF EXISTS conversations_exchange_id_key;

-- 3. Merge existing duplicate conversations for the same unordered participant pair
DO $$
DECLARE
  pair_rec RECORD;
  canonical_id UUID;
  latest_exch_id UUID;
  latest_upd TIMESTAMPTZ;
BEGIN
  FOR pair_rec IN
    SELECT
      LEAST(participant_one, participant_two) AS p_min,
      GREATEST(participant_one, participant_two) AS p_max,
      COUNT(*) AS cnt
    FROM public.conversations
    GROUP BY 1, 2
    HAVING COUNT(*) > 1
  LOOP
    -- Canonical conversation: earliest created_at
    SELECT id INTO canonical_id
    FROM public.conversations
    WHERE LEAST(participant_one, participant_two) = pair_rec.p_min
      AND GREATEST(participant_one, participant_two) = pair_rec.p_max
    ORDER BY created_at ASC, id ASC
    LIMIT 1;

    -- Latest exchange_id and updated_at across the pair's conversations
    SELECT exchange_id, updated_at INTO latest_exch_id, latest_upd
    FROM public.conversations
    WHERE LEAST(participant_one, participant_two) = pair_rec.p_min
      AND GREATEST(participant_one, participant_two) = pair_rec.p_max
    ORDER BY updated_at DESC, created_at DESC
    LIMIT 1;

    -- Re-associate all messages from duplicate conversations to canonical_id
    UPDATE public.messages m
    SET conversation_id = canonical_id
    FROM public.conversations c
    WHERE m.conversation_id = c.id
      AND LEAST(c.participant_one, c.participant_two) = pair_rec.p_min
      AND GREATEST(c.participant_one, c.participant_two) = pair_rec.p_max
      AND c.id <> canonical_id;

    -- Update canonical row metadata
    UPDATE public.conversations
    SET
      exchange_id = COALESCE(latest_exch_id, exchange_id),
      updated_at = GREATEST(updated_at, COALESCE(latest_upd, updated_at))
    WHERE id = canonical_id;

    -- Delete only the now-empty duplicate conversation rows
    DELETE FROM public.conversations
    WHERE LEAST(participant_one, participant_two) = pair_rec.p_min
      AND GREATEST(participant_one, participant_two) = pair_rec.p_max
      AND id <> canonical_id;
  END LOOP;
END $$;

-- 4. Enforce unique participant-pair uniqueness
CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_unique_pair
  ON public.conversations (
    LEAST(participant_one, participant_two),
    GREATEST(participant_one, participant_two)
  );
