import { query, withTransaction } from '../config/db.js';
import { recordAuditLog } from '../services/auditService.js';
import { maskPhoneNumber, maskUpiId } from '../utils/privacy.js';
import { validateRole, validateUserId } from '../utils/validation.js';

export async function listUsers(req, res) {
  try {
    const search = String(req.query.search ?? '').trim();
    const params = [];
    let whereSql = '';

    if (search) {
      params.push(`%${search}%`);
      whereSql = `WHERE (u.full_name ILIKE $1 OR u.email ILIKE $1 OR u.id ILIKE $1)`;
    }

    const usersRes = await query(
      `SELECT u.id, u.first_name, u.last_name, u.full_name, u.email, u.campus, u.role,
              u.is_moderator, u.is_blocked, u.blocked_reason, u.verified_student,
              u.phone_number, u.upi_id, u.created_at,
              (SELECT COUNT(*)::int FROM support_tickets st WHERE st.student_id = u.id) AS ticket_count,
              (SELECT COUNT(*)::int FROM misuse_flags mf WHERE mf.user_id = u.id AND mf.review_status = 'OPEN') AS open_flag_count,
              (SELECT COUNT(*)::int FROM transactions t WHERE t.need_cash_user_id = u.id OR t.have_cash_user_id = u.id) AS exchange_count
       FROM users u
       ${whereSql}
       ORDER BY u.created_at DESC`,
      params
    );

    return res.json({
      users: usersRes.rows.map((u) => ({
        id: u.id,
        fullName: u.full_name,
        email: u.email,
        campus: u.campus,
        role: u.role === 'ADMIN' ? 'ADMIN' : 'STUDENT',
        isBlocked: Boolean(u.is_blocked),
        blockedReason: u.blocked_reason || null,
        verifiedStudent: Boolean(u.verified_student),
        maskedPhone: maskPhoneNumber(u.phone_number),
        maskedUpiId: maskUpiId(u.upi_id),
        ticketCount: Number(u.ticket_count ?? 0),
        openFlagCount: Number(u.open_flag_count ?? 0),
        exchangeCount: Number(u.exchange_count ?? 0),
        createdAt: new Date(u.created_at).toISOString(),
      })),
    });
  } catch (err) {
    console.error('[ONPay Admin] listUsers error:', err.message);
    return res.status(500).json({ error: 'Failed to load users.' });
  }
}

export async function getUserDetails(req, res) {
  try {
    const idCheck = validateUserId(req.params.id);
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const targetId = idCheck.value;

    const userRes = await query(
      `SELECT id, full_name, email, campus, role, is_blocked, blocked_reason,
              verified_student, phone_number, upi_id, created_at
       FROM users WHERE id = $1 LIMIT 1`,
      [targetId]
    );
    const u = userRes.rows[0];
    if (!u) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const [txRes, flagsRes, ticketsRes] = await Promise.all([
      query(
        `SELECT id, amount, status, created_at
         FROM transactions
         WHERE need_cash_user_id = $1 OR have_cash_user_id = $1
         ORDER BY created_at DESC LIMIT 20`,
        [targetId]
      ),
      query(
        `SELECT id, rule_code, reason, severity, review_status, created_at
         FROM misuse_flags WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`,
        [targetId]
      ),
      query(
        `SELECT id, ticket_code, category, status, description, created_at
         FROM support_tickets WHERE student_id = $1 ORDER BY created_at DESC LIMIT 20`,
        [targetId]
      ),
    ]);

    return res.json({
      user: {
        id: u.id,
        fullName: u.full_name,
        email: u.email,
        campus: u.campus,
        role: u.role === 'ADMIN' ? 'ADMIN' : 'STUDENT',
        isBlocked: Boolean(u.is_blocked),
        blockedReason: u.blocked_reason || null,
        maskedPhone: maskPhoneNumber(u.phone_number),
        maskedUpiId: maskUpiId(u.upi_id),
        createdAt: new Date(u.created_at).toISOString(),
      },
      exchanges: txRes.rows.map((t) => ({
        id: t.id,
        amount: Number(t.amount),
        status: t.status,
        createdAt: new Date(t.created_at).toISOString(),
      })),
      misuseFlags: flagsRes.rows,
      supportTickets: ticketsRes.rows,
    });
  } catch (err) {
    console.error('[ONPay Admin] getUserDetails error:', err.message);
    return res.status(500).json({ error: 'Failed to load user details.' });
  }
}

export async function changeUserRole(req, res) {
  try {
    const idCheck = validateUserId(req.params.id);
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const roleCheck = validateRole(req.body?.role);
    if (!roleCheck.valid) {
      return res.status(400).json({ error: roleCheck.error });
    }

    const targetUserId = idCheck.value;
    const nextRole = roleCheck.value;

    const result = await withTransaction(async (client) => {
      const existingRes = await client.query(
        `SELECT id, role, is_moderator FROM users WHERE id = $1 LIMIT 1 FOR UPDATE`,
        [targetUserId]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        return { status: 404, error: 'User not found.' };
      }

      const previousRole = existing.role || (existing.is_moderator ? 'CAMPUS_MODERATOR' : 'STUDENT');
      const isMod = nextRole === 'CAMPUS_MODERATOR' || nextRole === 'ADMIN';

      const updated = await client.query(
        `UPDATE users
         SET role = $1, is_moderator = $2
         WHERE id = $3
         RETURNING id, full_name, email, role, is_moderator, is_blocked`,
        [nextRole, isMod, targetUserId]
      );

      return {
        status: 200,
        previousRole,
        user: updated.rows[0],
      };
    });

    if (result.error) {
      await recordAuditLog({
        actorUserId: req.user.id,
        actorRole: req.user.role,
        action: 'CHANGE_USER_ROLE',
        targetType: 'USER',
        targetId: targetUserId,
        outcome: 'FAILURE',
        metadata: { requestedRole: nextRole, reason: result.error },
      }).catch(() => {});
      return res.status(result.status).json({ error: result.error });
    }

    await recordAuditLog({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'CHANGE_USER_ROLE',
      targetType: 'USER',
      targetId: targetUserId,
      outcome: 'SUCCESS',
      metadata: {
        previousRole: result.previousRole,
        newRole: nextRole,
      },
    });

    return res.json({
      user: {
        id: result.user.id,
        fullName: result.user.full_name,
        email: result.user.email,
        role: result.user.role,
        isBlocked: Boolean(result.user.is_blocked),
      },
    });
  } catch (err) {
    console.error('[ONPay Admin] changeUserRole error:', err.message);
    return res.status(500).json({ error: 'Failed to change user role.' });
  }
}

export async function getAuditLogs(req, res) {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.max(1, Math.min(100, Number(req.query.limit ?? 25) || 25));
    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (req.query.action) {
      params.push(String(req.query.action).trim().toUpperCase());
      conditions.push(`action = $${params.length}`);
    }
    if (req.query.actorRole) {
      params.push(String(req.query.actorRole).trim().toUpperCase());
      conditions.push(`actor_role = $${params.length}`);
    }
    if (req.query.outcome) {
      params.push(String(req.query.outcome).trim().toUpperCase());
      conditions.push(`outcome = $${params.length}`);
    }
    if (req.query.targetId) {
      params.push(String(req.query.targetId).trim());
      conditions.push(`target_id = $${params.length}`);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRes = await query(
      `SELECT COUNT(*)::int AS total FROM audit_logs ${whereSql}`,
      params
    );

    const listParams = [...params, limit, offset];
    const logsRes = await query(
      `SELECT id, actor_user_id, actor_role, action, target_type, target_id,
              outcome, metadata, created_at
       FROM audit_logs
       ${whereSql}
       ORDER BY created_at DESC
       LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams
    );

    return res.json({
      logs: logsRes.rows.map((row) => ({
        id: row.id,
        actorUserId: row.actor_user_id,
        actorRole: row.actor_role,
        action: row.action,
        targetType: row.target_type,
        targetId: row.target_id,
        outcome: row.outcome,
        metadata: row.metadata || {},
        createdAt: new Date(row.created_at).toISOString(),
      })),
      total: Number(countRes.rows[0]?.total ?? 0),
      page,
      limit,
    });
  } catch (err) {
    console.error('[ONPay Admin] getAuditLogs error:', err.message);
    return res.status(500).json({ error: 'Failed to load audit logs.' });
  }
}
