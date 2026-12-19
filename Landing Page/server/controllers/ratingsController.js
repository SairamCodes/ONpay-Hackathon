import crypto from 'node:crypto';
import { query } from '../config/db.js';
import {
  getStudentTrustProfile,
  recalculateAndSaveTrustScore,
} from '../services/trustScoreService.js';
import { validateUserId, validateUuid } from '../utils/validation.js';

function mapRatingRow(row) {
  return {
    id: row.id,
    exchangeId: row.exchange_id,
    reviewerId: row.reviewer_id,
    revieweeId: row.reviewee_id,
    reviewerName: row.reviewer_name || 'Student',
    rating: Number(row.rating),
    comment: row.comment || null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function submitExchangeRating(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'exchangeId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const exchangeId = idCheck.value;

    const rawRating = Number(req.body?.rating);
    if (!Number.isInteger(rawRating) || rawRating < 1 || rawRating > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
    }

    const comment = req.body?.comment
      ? String(req.body.comment).trim().slice(0, 500)
      : null;

    const txRes = await query(
      `SELECT id, need_cash_user_id, have_cash_user_id, status
       FROM transactions
       WHERE id = $1
       LIMIT 1`,
      [exchangeId]
    );
    const tx = txRes.rows[0];
    if (!tx) {
      return res.status(404).json({ error: 'Exchange not found.' });
    }

    const isParticipant =
      tx.need_cash_user_id === req.user.id || tx.have_cash_user_id === req.user.id;
    if (!isParticipant) {
      return res.status(403).json({
        error: 'Forbidden: you can only rate exchanges you participated in.',
      });
    }

    if (tx.status !== 'COMPLETED') {
      return res.status(409).json({
        error: `Ratings can only be submitted after exchange completion (current status: ${tx.status}).`,
      });
    }

    const revieweeId =
      tx.need_cash_user_id === req.user.id ? tx.have_cash_user_id : tx.need_cash_user_id;

    if (revieweeId === req.user.id) {
      return res.status(400).json({ error: 'You cannot rate yourself.' });
    }

    const existing = await query(
      `SELECT id FROM exchange_ratings
       WHERE exchange_id = $1 AND reviewer_id = $2
       LIMIT 1`,
      [exchangeId, req.user.id]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({
        error: 'You have already submitted a rating for this exchange.',
      });
    }

    const inserted = await query(
      `INSERT INTO exchange_ratings (
         id, exchange_id, reviewer_id, reviewee_id, rating, comment, created_at, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
       RETURNING *`,
      [crypto.randomUUID(), exchangeId, req.user.id, revieweeId, rawRating, comment]
    );

    const revieweeTrust = await recalculateAndSaveTrustScore(revieweeId);

    return res.status(201).json({
      rating: mapRatingRow({ ...inserted.rows[0], reviewer_name: req.user.fullName }),
      revieweeTrust,
    });
  } catch (err) {
    if (err?.code === '23505') {
      return res.status(409).json({
        error: 'You have already submitted a rating for this exchange.',
      });
    }
    console.error('[ONPay Ratings] submitExchangeRating error:', err.message);
    return res.status(500).json({ error: 'Failed to submit rating.' });
  }
}

export async function getExchangeRatings(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'exchangeId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const exchangeId = idCheck.value;

    const txRes = await query(
      `SELECT id, need_cash_user_id, have_cash_user_id
       FROM transactions
       WHERE id = $1
       LIMIT 1`,
      [exchangeId]
    );
    const tx = txRes.rows[0];
    if (!tx) {
      return res.status(404).json({ error: 'Exchange not found.' });
    }

    const isParticipant =
      tx.need_cash_user_id === req.user.id ||
      tx.have_cash_user_id === req.user.id ||
      req.user.role === 'ADMIN';
    if (!isParticipant) {
      return res.status(403).json({
        error: 'Forbidden: you cannot view ratings for an exchange you did not participate in.',
      });
    }

    const ratingsRes = await query(
      `SELECT er.*, u.full_name AS reviewer_name
       FROM exchange_ratings er
       LEFT JOIN users u ON u.id = er.reviewer_id
       WHERE er.exchange_id = $1
       ORDER BY er.created_at ASC`,
      [exchangeId]
    );

    const mapped = ratingsRes.rows.map(mapRatingRow);
    const myRating = mapped.find((r) => r.reviewerId === req.user.id) ?? null;
    const otherRating = mapped.find((r) => r.reviewerId !== req.user.id) ?? null;

    return res.json({
      ratings: mapped,
      myRating,
      otherRating,
    });
  } catch (err) {
    console.error('[ONPay Ratings] getExchangeRatings error:', err.message);
    return res.status(500).json({ error: 'Failed to load exchange ratings.' });
  }
}

export async function getStudentTrustScore(req, res) {
  try {
    const idCheck = validateUserId(req.params.id);
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const profile = await getStudentTrustProfile(idCheck.value);
    if (!profile) {
      return res.status(404).json({ error: 'Student not found.' });
    }
    return res.json(profile);
  } catch (err) {
    console.error('[ONPay Trust] getStudentTrustScore error:', err.message);
    return res.status(500).json({ error: 'Failed to load trust score.' });
  }
}
