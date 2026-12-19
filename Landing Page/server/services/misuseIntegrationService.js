import crypto from 'node:crypto';
import { query } from '../config/db.js';
import {
  DEFAULT_MISUSE_THRESHOLDS,
  evaluateUserActivity,
  severityForRiskLevel,
} from './misuseDetectionService.js';

/**
 * Fetches rolling 24-hour activity events for a user from real ONPay tables:
 * - cash_requests (REQUEST_CREATED, REQUEST_CANCELLED)
 * - transactions (TRANSACTION_MATCHED / TRANSACTION_COMPLETED, TRANSACTION_CANCELLED)
 * - disputes (DISPUTE_RAISED)
 */
export async function fetchUserRollingEvents(userId, windowHours = 24) {
  const intervalParam = `${Math.max(1, Number(windowHours) || 24)} hours`;

  const [reqRes, txRes, dispRes] = await Promise.all([
    query(
      `SELECT id, amount, status, created_at, cancelled_at
       FROM cash_requests
       WHERE user_id = $1
         AND (created_at >= NOW() - $2::interval OR cancelled_at >= NOW() - $2::interval)`,
      [userId, intervalParam]
    ),
    query(
      `SELECT id, need_cash_user_id, have_cash_user_id, amount, status,
              matched_at, completed_at, cancelled_at, cancelled_by
       FROM transactions
       WHERE (need_cash_user_id = $1 OR have_cash_user_id = $1)
         AND (
           matched_at >= NOW() - $2::interval
           OR completed_at >= NOW() - $2::interval
           OR cancelled_at >= NOW() - $2::interval
         )`,
      [userId, intervalParam]
    ),
    query(
      `SELECT id, transaction_id, created_at
       FROM disputes
       WHERE raised_by = $1 AND created_at >= NOW() - $2::interval`,
      [userId, intervalParam]
    ),
  ]);

  const events = [];

  for (const r of reqRes.rows) {
    events.push({
      eventId: `req_created_${r.id}`,
      eventType: 'REQUEST_CREATED',
      timestamp: r.created_at,
      amount: Number(r.amount),
      applicableLimit: DEFAULT_MISUSE_THRESHOLDS.defaultTransactionLimit,
    });
    if (r.status === 'CANCELLED' && r.cancelled_at) {
      events.push({
        eventId: `req_cancelled_${r.id}`,
        eventType: 'REQUEST_CANCELLED',
        timestamp: r.cancelled_at,
        amount: Number(r.amount),
      });
    }
  }

  for (const t of txRes.rows) {
    const counterpartyId =
      t.need_cash_user_id === userId ? t.have_cash_user_id : t.need_cash_user_id;

    events.push({
      eventId: `tx_exchange_${t.id}`,
      eventType: t.status === 'COMPLETED' ? 'TRANSACTION_COMPLETED' : 'TRANSACTION_MATCHED',
      timestamp: t.completed_at || t.matched_at,
      counterpartyId,
      amount: Number(t.amount),
      applicableLimit: DEFAULT_MISUSE_THRESHOLDS.defaultTransactionLimit,
    });

    if (t.status === 'CANCELLED' && t.cancelled_by === userId && t.cancelled_at) {
      events.push({
        eventId: `tx_cancelled_${t.id}`,
        eventType: 'TRANSACTION_CANCELLED',
        timestamp: t.cancelled_at,
        counterpartyId,
        amount: Number(t.amount),
      });
    }
  }

  for (const d of dispRes.rows) {
    events.push({
      eventId: `dispute_${d.id}`,
      eventType: 'DISPUTE_RAISED',
      timestamp: d.created_at,
    });
  }

  return events;
}

/**
 * Evaluates a user's real 24h DB activity and persists OPEN misuse flags for moderator review.
 * Never automatically bans or freezes user funds.
 */
export async function evaluateAndRecordUserMisuse(userId, options = {}) {
  const events = await fetchUserRollingEvents(
    userId,
    options.thresholds?.windowHours ?? DEFAULT_MISUSE_THRESHOLDS.windowHours
  );
  const evaluation = evaluateUserActivity(userId, events, {
    ...options,
    referenceTime: options.referenceTime ?? new Date().toISOString(),
  });

  if (!evaluation.suspicious) {
    return { evaluation, createdFlags: [] };
  }

  const createdFlags = [];
  for (const detail of evaluation.ruleDetails) {
    const existingOpen = await query(
      `SELECT id FROM misuse_flags
       WHERE user_id = $1 AND rule_code = $2 AND review_status = 'OPEN'
       LIMIT 1`,
      [userId, detail.ruleCode]
    );

    const evidence = {
      ruleCode: detail.ruleCode,
      count: detail.count,
      threshold: detail.threshold,
      timestamps: detail.timestamps,
      counterparties: detail.counterparties ?? undefined,
      amounts: detail.amounts ?? undefined,
      riskLevel: evaluation.riskLevel,
      evaluatedAt: evaluation.evaluatedAt,
    };

    const severity = severityForRiskLevel(evaluation.riskLevel);

    if (existingOpen.rows.length > 0) {
      const updated = await query(
        `UPDATE misuse_flags
         SET reason = $1, evidence = $2::jsonb, severity = $3
         WHERE id = $4
         RETURNING *`,
        [detail.reason, JSON.stringify(evidence), severity, existingOpen.rows[0].id]
      );
      createdFlags.push(updated.rows[0]);
    } else {
      const inserted = await query(
        `INSERT INTO misuse_flags (id, user_id, rule_code, reason, evidence, severity, review_status, created_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'OPEN', NOW())
         RETURNING *`,
        [
          crypto.randomUUID(),
          userId,
          detail.ruleCode,
          detail.reason,
          JSON.stringify(evidence),
          severity,
        ]
      );
      createdFlags.push(inserted.rows[0]);
    }
  }

  return { evaluation, createdFlags };
}

/**
 * Runs misuse detection across all users who have activity in the last 24 hours.
 */
export async function evaluateAllRecentUsers(options = {}) {
  const usersRes = await query(
    `SELECT DISTINCT user_id FROM (
       SELECT user_id FROM cash_requests WHERE created_at >= NOW() - INTERVAL '24 hours'
       UNION
       SELECT need_cash_user_id AS user_id FROM transactions WHERE matched_at >= NOW() - INTERVAL '24 hours'
       UNION
       SELECT have_cash_user_id AS user_id FROM transactions WHERE matched_at >= NOW() - INTERVAL '24 hours'
       UNION
       SELECT raised_by AS user_id FROM disputes WHERE created_at >= NOW() - INTERVAL '24 hours'
     ) active_users`
  );

  const results = [];
  for (const row of usersRes.rows) {
    const res = await evaluateAndRecordUserMisuse(row.user_id, options);
    results.push(res.evaluation);
  }
  return results;
}
