import crypto from 'node:crypto';
import { query } from '../config/db.js';
import { redactSensitive } from '../utils/privacy.js';

export async function recordAuditLog({
  actorUserId,
  actorRole,
  action,
  targetType,
  targetId,
  outcome = 'SUCCESS',
  metadata = {},
}) {
  const safeMetadata = redactSensitive(metadata || {});
  const res = await query(
    `INSERT INTO audit_logs (
       id, actor_user_id, actor_role, action, target_type, target_id, outcome, metadata, created_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, NOW())
     RETURNING *`,
    [
      crypto.randomUUID(),
      String(actorUserId || 'system'),
      String(actorRole || 'SYSTEM'),
      String(action),
      String(targetType),
      String(targetId),
      outcome === 'FAILURE' ? 'FAILURE' : 'SUCCESS',
      JSON.stringify(safeMetadata),
    ]
  );
  return res.rows[0];
}
