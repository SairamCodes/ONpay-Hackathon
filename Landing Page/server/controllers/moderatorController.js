import { query, withTransaction } from '../config/db.js';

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
        created_at: new Date(f.created_at).toISOString(),
      })),
    });
  } catch (err) {
    console.error('[ONPay Moderator] getModeratorOverview error:', err);
    return res.status(500).json({ error: 'Failed to load moderator overview.' });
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

      return { status: 200 };
    });

    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error('[ONPay Moderator] resolveDispute error:', err);
    return res.status(500).json({ error: 'Failed to resolve dispute.' });
  }
}
