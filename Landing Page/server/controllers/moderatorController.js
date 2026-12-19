import { query, withTransaction } from '../config/db.js';
import { recordAuditLog } from '../services/auditService.js';
import { evaluateUserActivity } from '../services/misuseDetectionService.js';
import { evaluateAllRecentUsers } from '../services/misuseIntegrationService.js';
import { recalculateAndSaveTrustScore } from '../services/trustScoreService.js';
import { validateUserId, validateUuid } from '../utils/validation.js';

export async function getModeratorOverview(_req, res) {
  try {
    const [disputesRes, flagsRes] = await Promise.all([
      query(`
        SELECT
          d.id,
          d.transaction_id,
          d.raised_by,
          COALESCE(u.full_name, u.first_name, 'Student') AS raised_by_name,
          d.reason,
          d.status,
          t.amount,
          t.status AS transaction_status,
          d.resolution_outcome,
          d.resolution_note,
          d.created_at
        FROM disputes d
        JOIN transactions t ON t.id = d.transaction_id
        LEFT JOIN users u ON u.id = d.raised_by
        ORDER BY d.created_at DESC
      `),
      query(`
        SELECT
          mf.id,
          mf.user_id,
          COALESCE(u.full_name, u.first_name, 'Student') AS user_name,
          COALESCE(u.email, '') AS user_email,
          mf.rule_code,
          mf.reason,
          mf.evidence,
          mf.severity,
          mf.review_status,
          mf.created_at
        FROM misuse_flags mf
        LEFT JOIN users u ON u.id = mf.user_id
        ORDER BY mf.created_at DESC
      `),
    ]);

    return res.json({
      disputes: disputesRes.rows.map((d) => ({
        ...d,
        amount: Number(d.amount),
        created_at: new Date(d.created_at).toISOString(),
      })),
      misuseFlags: flagsRes.rows.map((f) => ({
        ...f,
        evidence: f.evidence || {},
        created_at: new Date(f.created_at).toISOString(),
      })),
    });
  } catch (err) {
    console.error('[ONPay Moderator] getModeratorOverview error:', err);
    return res.status(500).json({ error: 'Failed to load moderator overview.' });
  }
}

export async function getMisuseFlags(_req, res) {
  try {
    const flagsRes = await query(`
      SELECT
        mf.id,
        mf.user_id,
        COALESCE(u.full_name, u.first_name, 'Student') AS user_name,
        COALESCE(u.email, '') AS user_email,
        mf.rule_code,
        mf.reason,
        mf.evidence,
        mf.severity,
        mf.review_status,
        mf.created_at
      FROM misuse_flags mf
      LEFT JOIN users u ON u.id = mf.user_id
      ORDER BY mf.created_at DESC
    `);

    return res.json({
      flags: flagsRes.rows.map((f) => ({
        ...f,
        evidence: f.evidence || {},
        created_at: new Date(f.created_at).toISOString(),
      })),
    });
  } catch (err) {
    console.error('[ONPay Moderator] getMisuseFlags error:', err);
    return res.status(500).json({ error: 'Failed to load misuse flags.' });
  }
}

export async function evaluateMisuse(req, res) {
  try {
    const { userId, events, thresholds, referenceTime } = req.body ?? {};

    // Synthetic / manual single-user evaluation mode
    if (userId && Array.isArray(events)) {
      const evaluation = evaluateUserActivity(userId, events, {
        thresholds,
        referenceTime,
      });
      return res.json({
        mode: 'synthetic',
        evaluation,
      });
    }

    // Live 24h evaluation across active database users
    const evaluations = await evaluateAllRecentUsers({ thresholds });
    const flagged = evaluations.filter((e) => e.suspicious);

    await recordAuditLog({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'EVALUATE_MISUSE',
      targetType: 'SYSTEM',
      targetId: 'rolling_24h',
      outcome: 'SUCCESS',
      metadata: { evaluatedUsers: evaluations.length, flaggedUsers: flagged.length },
    }).catch(() => {});

    return res.json({
      mode: 'live',
      evaluatedUsers: evaluations.length,
      flaggedUsers: flagged.length,
      evaluations,
    });
  } catch (err) {
    console.error('[ONPay Moderator] evaluateMisuse error:', err);
    return res.status(500).json({ error: 'Failed to run misuse evaluation.' });
  }
}

export async function reviewMisuseFlag(req, res) {
  try {
    const flagId = req.params.id;
    const reviewStatus = req.body?.reviewStatus;
    if (reviewStatus !== 'REVIEWED' && reviewStatus !== 'DISMISSED') {
      return res.status(400).json({ error: 'reviewStatus must be REVIEWED or DISMISSED.' });
    }

    const updated = await query(
      `UPDATE misuse_flags
       SET review_status = $1
       WHERE id = $2
       RETURNING *`,
      [reviewStatus, flagId]
    );

    if (updated.rows.length === 0) {
      return res.status(404).json({ error: 'Misuse flag not found.' });
    }

    await recordAuditLog({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'REVIEW_MISUSE_FLAG',
      targetType: 'MISUSE_FLAG',
      targetId: flagId,
      outcome: 'SUCCESS',
      metadata: { reviewStatus },
    });

    return res.json({ flag: updated.rows[0] });
  } catch (err) {
    console.error('[ONPay Moderator] reviewMisuseFlag error:', err);
    return res.status(500).json({ error: 'Failed to update misuse flag status.' });
  }
}

export async function resolveDispute(req, res) {
  try {
    const disputeId = req.params.id;
    const outcome = req.body?.outcome;
    const resolutionNote = String(req.body?.resolutionNote ?? '').trim();

    if (outcome !== 'COMPLETED' && outcome !== 'CANCELLED') {
      return res.status(400).json({ error: 'Outcome must be COMPLETED or CANCELLED.' });
    }

    const result = await withTransaction(async (client) => {
      const dispRes = await client.query(
        `SELECT * FROM disputes WHERE id = $1 LIMIT 1 FOR UPDATE`,
        [disputeId]
      );
      const dispute = dispRes.rows[0];
      if (!dispute) {
        return { status: 404, error: 'Dispute not found.' };
      }
      if (dispute.status === 'RESOLVED') {
        return { status: 409, error: 'Dispute is already resolved.' };
      }

      await client.query(
        `UPDATE disputes
         SET status = 'RESOLVED',
             resolution_outcome = $1,
             resolution_note = $2,
             resolved_by = $3,
             resolved_at = NOW()
         WHERE id = $4`,
        [outcome, resolutionNote || `Resolved as ${outcome}`, req.user.id, disputeId]
      );

      if (outcome === 'COMPLETED') {
        await client.query(
          `UPDATE transactions
           SET status = 'COMPLETED', completed_at = NOW(), updated_at = NOW()
           WHERE id = $1`,
          [dispute.transaction_id]
        );
      } else {
        await client.query(
          `UPDATE transactions
           SET status = 'CANCELLED', cancelled_at = NOW(), cancelled_by = $1, updated_at = NOW()
           WHERE id = $2`,
          [req.user.id, dispute.transaction_id]
        );
      }

      return { status: 200, transactionId: dispute.transaction_id };
    });

    if (result.error) {
      await recordAuditLog({
        actorUserId: req.user.id,
        actorRole: req.user.role,
        action: 'RESOLVE_DISPUTE',
        targetType: 'DISPUTE',
        targetId: disputeId,
        outcome: 'FAILURE',
        metadata: { outcome, reason: result.error },
      }).catch(() => {});
      return res.status(result.status).json({ error: result.error });
    }

    const txUsersRes = await query(
      `SELECT need_cash_user_id, have_cash_user_id FROM transactions WHERE id = $1 LIMIT 1`,
      [result.transactionId]
    );
    if (txUsersRes.rows[0]) {
      await Promise.all([
        recalculateAndSaveTrustScore(txUsersRes.rows[0].need_cash_user_id),
        recalculateAndSaveTrustScore(txUsersRes.rows[0].have_cash_user_id),
      ]).catch(() => {});
    }

    await recordAuditLog({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'RESOLVE_DISPUTE',
      targetType: 'DISPUTE',
      targetId: disputeId,
      outcome: 'SUCCESS',
      metadata: { outcome, resolutionNote: resolutionNote || `Resolved as ${outcome}` },
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error('[ONPay Moderator] resolveDispute error:', err);
    return res.status(500).json({ error: 'Failed to resolve dispute.' });
  }
}

export async function blockUser(req, res) {
  try {
    const idCheck = validateUserId(req.params.id);
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const targetUserId = idCheck.value;
    const blocked = req.body?.blocked !== false;
    const reason = String(req.body?.reason ?? '').trim();

    if (blocked && reason.length < 3) {
      return res.status(400).json({ error: 'Block reason must be at least 3 characters.' });
    }

    const userRes = await query(
      `SELECT id, role FROM users WHERE id = $1 LIMIT 1`,
      [targetUserId]
    );
    const targetUser = userRes.rows[0];
    if (!targetUser) {
      return res.status(404).json({ error: 'User not found.' });
    }

    if (targetUser.role === 'ADMIN') {
      await recordAuditLog({
        actorUserId: req.user.id,
        actorRole: req.user.role,
        action: blocked ? 'BLOCK_USER' : 'UNBLOCK_USER',
        targetType: 'USER',
        targetId: targetUserId,
        outcome: 'FAILURE',
        metadata: { reason: 'Cannot block ADMIN user' },
      }).catch(() => {});
      return res.status(403).json({ error: 'Moderators cannot block administrator accounts.' });
    }

    const updated = await query(
      `UPDATE users
       SET is_blocked = $1,
           blocked_reason = $2,
           blocked_at = CASE WHEN $1 THEN NOW() ELSE NULL END,
           blocked_by = CASE WHEN $1 THEN $3 ELSE NULL END
       WHERE id = $4
       RETURNING id, full_name, is_blocked, blocked_reason`,
      [blocked, blocked ? reason.slice(0, 250) : null, req.user.id, targetUserId]
    );

    await recordAuditLog({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: blocked ? 'BLOCK_USER' : 'UNBLOCK_USER',
      targetType: 'USER',
      targetId: targetUserId,
      outcome: 'SUCCESS',
      metadata: { blocked, reason: blocked ? reason.slice(0, 250) : 'Unblocked' },
    });

    return res.json({ user: updated.rows[0] });
  } catch (err) {
    console.error('[ONPay Moderator] blockUser error:', err.message);
    return res.status(500).json({ error: 'Failed to update user block status.' });
  }
}

export async function removeListing(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'listingId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const listingId = idCheck.value;
    const reason = String(req.body?.reason ?? '').trim();
    if (reason.length < 3) {
      return res.status(400).json({ error: 'Removal reason must be at least 3 characters.' });
    }

    const updated = await query(
      `UPDATE cash_requests
       SET status = 'REMOVED',
           removed_by = $1,
           removed_at = NOW(),
           removal_reason = $2,
           updated_at = NOW()
       WHERE id = $3 AND status IN ('PENDING', 'EXPIRED')
       RETURNING id, user_id, status, removal_reason`,
      [req.user.id, reason.slice(0, 250), listingId]
    );

    if (updated.rows.length === 0) {
      await recordAuditLog({
        actorUserId: req.user.id,
        actorRole: req.user.role,
        action: 'REMOVE_LISTING',
        targetType: 'LISTING',
        targetId: listingId,
        outcome: 'FAILURE',
        metadata: { reason: 'Listing not found or already matched/closed' },
      }).catch(() => {});
      return res.status(404).json({
        error: 'Listing not found or cannot be removed in its current status.',
      });
    }

    await recordAuditLog({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'REMOVE_LISTING',
      targetType: 'LISTING',
      targetId: listingId,
      outcome: 'SUCCESS',
      metadata: { targetUserId: updated.rows[0].user_id, reason: reason.slice(0, 250) },
    });

    return res.json({ listing: updated.rows[0] });
  } catch (err) {
    console.error('[ONPay Moderator] removeListing error:', err.message);
    return res.status(500).json({ error: 'Failed to remove listing.' });
  }
}
