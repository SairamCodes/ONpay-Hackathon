-- Migration 006: R3 Exchange Ratings, Student Trust Scores, and Analytics Indexes

-- 1. Exchange Ratings table
CREATE TABLE IF NOT EXISTS exchange_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exchange_id uuid NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  reviewer_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reviewee_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_no_self_rating CHECK (reviewer_id <> reviewee_id),
  CONSTRAINT uq_exchange_reviewer UNIQUE (exchange_id, reviewer_id)
);

CREATE INDEX IF NOT EXISTS idx_exchange_ratings_reviewee ON exchange_ratings (reviewee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_exchange_ratings_exchange ON exchange_ratings (exchange_id);

-- 2. Cached Trust Score fields on users (recalculated on completion, cancellation, rating, dispute)
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS trust_score integer NOT NULL DEFAULT 75,
  ADD COLUMN IF NOT EXISTS trust_provisional boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS average_rating numeric(3, 2) NULL,
  ADD COLUMN IF NOT EXISTS rating_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS completed_exchanges_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS trust_updated_at timestamptz NULL;

-- 3. Analytics query indexes
CREATE INDEX IF NOT EXISTS idx_transactions_created_status ON transactions (created_at DESC, status);
