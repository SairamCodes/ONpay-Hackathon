import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { generateSixDigitOtp, hashOtp } from '../utils/crypto.js';
import {
  canRevealCounterpartyContact,
  maskPhoneNumber,
  maskUpiId,
} from '../utils/privacy.js';

function mapConfirmation(row) {
  if (!row) {
    return {
      cashHandoverConfirmed: false,
      cashHandoverConfirmedAt: null,
      upiPaymentConfirmed: false,
      upiPaymentConfirmedAt: null,
      crossVerified: false,
      crossVerifiedAt: null,
      termsVersion: null,
      termsAcknowledgedAt: null,
    };
  }
  return {
    cashHandoverConfirmed: Boolean(row.cash_handover_confirmed),
    cashHandoverConfirmedAt: row.cash_handover_confirmed_at
      ? new Date(row.cash_handover_confirmed_at).toISOString()
      : null,
    upiPaymentConfirmed: Boolean(row.upi_payment_confirmed),
    upiPaymentConfirmedAt: row.upi_payment_confirmed_at
      ? new Date(row.upi_payment_confirmed_at).toISOString()
      : null,
    crossVerified: Boolean(row.cross_verified),
    crossVerifiedAt: row.cross_verified_at
      ? new Date(row.cross_verified_at).toISOString()
      : null,
    termsVersion: row.terms_version ?? null,
    termsAcknowledgedAt: row.terms_acknowledged_at
      ? new Date(row.terms_acknowledged_at).toISOString()
      : null,
  };
}

export async function hydrateTransactionRecord(db, txRow, currentUserId) {
  const isNeedCash = txRow.need_cash_user_id === currentUserId;
  const myRole = isNeedCash ? 'NEED_CASH' : 'HAVE_CASH';
  const otherUserId = isNeedCash ? txRow.have_cash_user_id : txRow.need_cash_user_id;

  const usersRes = await db.query(
    `SELECT id, first_name, full_name, avatar_preference, campus, upi_id, phone_number,
            trust_score, trust_provisional, average_rating, rating_count, completed_exchanges_count
     FROM users
     WHERE id = ANY($1::text[])`,
    [[txRow.need_cash_user_id, txRow.have_cash_user_id]]
  );
  const confsRes = await db.query(
    `SELECT * FROM transaction_confirmations WHERE transaction_id = $1`,
    [txRow.id]
  );
  const otpsRes = await db.query(
    `SELECT owner_user_id, used, attempts, expires_at
     FROM exchange_otps
     WHERE transaction_id = $1`,
    [txRow.id]
  );
  const disputeRes = await db.query(
    `SELECT * FROM disputes WHERE transaction_id = $1 LIMIT 1`,
    [txRow.id]
  );
  const ratingsRes = await db.query(
    `SELECT id, reviewer_id, reviewee_id, rating, comment, created_at
     FROM exchange_ratings
     WHERE exchange_id = $1`,
    [txRow.id]
  );

  const usersById = new Map(usersRes.rows.map((u) => [u.id, u]));
  const otherUser = usersById.get(otherUserId);
  const haveCashUser = usersById.get(txRow.have_cash_user_id);

  const confByUser = new Map(confsRes.rows.map((c) => [c.user_id, c]));
  const myConf = confByUser.get(currentUserId);
  const otherConf = confByUser.get(otherUserId);

  const otpByOwner = new Map(otpsRes.rows.map((o) => [o.owner_user_id, o]));
  const myOtpRow = otpByOwner.get(currentUserId);
  const otherOtpRow = otpByOwner.get(otherUserId);

  const haveCashUpiId = haveCashUser?.upi_id?.trim() || null;
  const cashProviderHasUpi = Boolean(haveCashUpiId);
  const revealContact = canRevealCounterpartyContact(txRow.status);
  const upiUri =
    revealContact && haveCashUpiId
      ? `upi://pay?pa=${encodeURIComponent(haveCashUpiId)}&pn=${encodeURIComponent(
          haveCashUser?.full_name || 'ONPay Student'
        )}&am=${encodeURIComponent(String(txRow.amount))}&cu=INR&tn=${encodeURIComponent(
          'ONPay Campus Exchange'
        )}`
      : null;

  const disputeRow = disputeRes.rows[0] || null;

  return {
    id: txRow.id,
    needCashRequestId: txRow.need_cash_request_id,
    haveCashRequestId: txRow.have_cash_request_id,
    myRole,
    amountInr: Number(txRow.amount),
    distanceMeters: Number(txRow.distance_meters),
    status: txRow.status,
    termsVersion: txRow.terms_version || 'v1',
    contactVisible: revealContact,
    otherParticipant: {
      id: otherUser?.id ?? otherUserId,
      firstName: otherUser?.first_name ?? 'Student',
      fullName: otherUser?.full_name ?? 'Student',
      avatarPreference: otherUser?.avatar_preference === 'female' ? 'female' : 'male',
      campus: otherUser?.campus ?? 'Main University Campus',
      phoneNumber: revealContact ? otherUser?.phone_number || null : null,
      maskedPhone: maskPhoneNumber(otherUser?.phone_number),
      maskedUpiId: maskUpiId(otherUser?.upi_id),
      trustScore: Number(otherUser?.trust_score ?? 75),
      trustProvisional: otherUser?.trust_provisional !== false,
      averageRating:
        otherUser?.average_rating !== null && otherUser?.average_rating !== undefined
          ? Number(otherUser.average_rating)
          : null,
      ratingCount: Number(otherUser?.rating_count ?? 0),
      completedExchanges: Number(otherUser?.completed_exchanges_count ?? 0),
    },
    myRating: ratingsRes.rows.find((r) => r.reviewer_id === currentUserId)
      ? {
          id: ratingsRes.rows.find((r) => r.reviewer_id === currentUserId).id,
          rating: Number(ratingsRes.rows.find((r) => r.reviewer_id === currentUserId).rating),
          comment: ratingsRes.rows.find((r) => r.reviewer_id === currentUserId).comment || null,
          createdAt: new Date(
            ratingsRes.rows.find((r) => r.reviewer_id === currentUserId).created_at
          ).toISOString(),
        }
      : null,
    otherRating: ratingsRes.rows.find((r) => r.reviewer_id !== currentUserId)
      ? {
          id: ratingsRes.rows.find((r) => r.reviewer_id !== currentUserId).id,
          rating: Number(ratingsRes.rows.find((r) => r.reviewer_id !== currentUserId).rating),
          comment: ratingsRes.rows.find((r) => r.reviewer_id !== currentUserId).comment || null,
          createdAt: new Date(
            ratingsRes.rows.find((r) => r.reviewer_id !== currentUserId).created_at
          ).toISOString(),
        }
      : null,
    cashProviderHasUpi,
    testUpiUri: upiUri,
    testUpiId: revealContact ? haveCashUpiId : null,
    myOtpStatus: {
      generated: Boolean(myOtpRow),
      used: Boolean(myOtpRow?.used),
      expiresAt: myOtpRow?.expires_at ? new Date(myOtpRow.expires_at).toISOString() : null,
    },
    otherOtpStatus: {
      generated: Boolean(otherOtpRow),
      used: Boolean(otherOtpRow?.used),
      attemptsRemaining: otherOtpRow
        ? Math.max(0, config.otpMaxAttempts - Number(otherOtpRow.attempts ?? 0))
        : config.otpMaxAttempts,
    },
    myConfirmation: mapConfirmation(myConf),
    otherConfirmation: mapConfirmation(otherConf),
    dispute: disputeRow
      ? {
          id: disputeRow.id,
          raisedBy: disputeRow.raised_by,
          reason: disputeRow.reason,
          status: disputeRow.status,
          resolutionOutcome: disputeRow.resolution_outcome ?? null,
          resolutionNote: disputeRow.resolution_note ?? null,
          createdAt: new Date(disputeRow.created_at).toISOString(),
          resolvedAt: disputeRow.resolved_at
            ? new Date(disputeRow.resolved_at).toISOString()
            : null,
        }
      : null,
    createdAt: new Date(txRow.created_at).toISOString(),
    updatedAt: new Date(txRow.updated_at).toISOString(),
    matchedAt: txRow.matched_at ? new Date(txRow.matched_at).toISOString() : undefined,
    acceptedAt: txRow.accepted_at ? new Date(txRow.accepted_at).toISOString() : null,
    upiSentAt: txRow.upi_sent_at ? new Date(txRow.upi_sent_at).toISOString() : null,
    cashHandedOverAt: txRow.cash_handed_over_at
      ? new Date(txRow.cash_handed_over_at).toISOString()
      : null,
    completedAt: txRow.completed_at ? new Date(txRow.completed_at).toISOString() : null,
    cancelledAt: txRow.cancelled_at ? new Date(txRow.cancelled_at).toISOString() : null,
    cancelledBy: txRow.cancelled_by ?? null,
    expiredAt: txRow.expired_at ? new Date(txRow.expired_at).toISOString() : null,
    disputedAt: txRow.disputed_at ? new Date(txRow.disputed_at).toISOString() : null,
    expiresAt: txRow.expires_at ? new Date(txRow.expires_at).toISOString() : null,
  };
}

export async function issueExchangeOtp(db, transactionId, ownerUserId, actorUserId) {
  const existing = await db.query(
    `SELECT id, used FROM exchange_otps
     WHERE transaction_id = $1 AND owner_user_id = $2
     LIMIT 1`,
    [transactionId, ownerUserId]
  );

  if (existing.rows[0]?.used) {
    throw new Error('Your OTP has already been verified and cannot be regenerated.');
  }

  const rawOtp = generateSixDigitOtp();
  const otpHash = hashOtp(`tx:${transactionId}:${ownerUserId}`, rawOtp);
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
  const action = existing.rows.length > 0 ? 'REGENERATED' : 'GENERATED';

  await db.query(
    `INSERT INTO exchange_otps (id, transaction_id, owner_user_id, otp_hash, expires_at, attempts, used, created_at)
     VALUES ($1, $2, $3, $4, $5, 0, FALSE, NOW())
     ON CONFLICT (transaction_id, owner_user_id)
     DO UPDATE SET
       otp_hash = EXCLUDED.otp_hash,
       expires_at = EXCLUDED.expires_at,
       attempts = 0,
       used = FALSE,
       verified_by = NULL,
       verified_at = NULL`,
    [crypto.randomUUID(), transactionId, ownerUserId, otpHash, expiresAt]
  );

  await db.query(
    `INSERT INTO exchange_otp_audit (id, transaction_id, owner_user_id, action, actor_user_id, created_at)
     VALUES ($1, $2, $3, $4, $5, NOW())`,
    [crypto.randomUUID(), transactionId, ownerUserId, action, actorUserId]
  );

  return {
    myOtp: rawOtp,
    expiresAt: expiresAt.toISOString(),
    action,
  };
}
