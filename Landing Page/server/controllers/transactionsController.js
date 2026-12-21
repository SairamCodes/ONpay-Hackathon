import crypto from 'node:crypto';
import { query, withTransaction } from '../config/db.js';
import { config } from '../config/env.js';
import { expireStaleTransactions } from '../services/matchingService.js';
import { hydrateTransactionRecord, issueExchangeOtp } from '../services/transactionService.js';
import { evaluateAndRecordUserMisuse } from '../services/misuseIntegrationService.js';
import { recalculateAndSaveTrustScore } from '../services/trustScoreService.js';
import { verifyOtpHash } from '../utils/crypto.js';
import { canRevealCounterpartyContact } from '../utils/privacy.js';
import { validateUuid } from '../utils/validation.js';

async function loadParticipantTx(db, txId, userId, forUpdate = false) {
  const res = await db.query(
    `SELECT * FROM transactions
     WHERE id = $1 AND (need_cash_user_id = $2 OR have_cash_user_id = $2)
     LIMIT 1 ${forUpdate ? 'FOR UPDATE' : ''}`,
    [txId, userId]
  );
  return res.rows[0] || null;
}

export async function listTransactions(req, res) {
  try {
    await expireStaleTransactions({ query });
    const resRows = await query(
      `SELECT * FROM transactions
       WHERE need_cash_user_id = $1 OR have_cash_user_id = $1
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    const transactions = await Promise.all(
      resRows.rows.map((row) => hydrateTransactionRecord({ query }, row, req.user.id))
    );

    return res.json({ transactions });
  } catch (err) {
    console.error('[ONPay Tx] listTransactions error:', err);
    return res.status(500).json({ error: 'Failed to load transactions.' });
  }
}

export async function acceptTransaction(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'transactionId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const txId = idCheck.value;
    const termsAcknowledged = Boolean(req.body?.termsAcknowledged);
    if (!termsAcknowledged) {
      return res.status(400).json({ error: 'Please acknowledge the Exchange Terms.' });
    }

    const outcome = await withTransaction(async (client) => {
      const tx = await loadParticipantTx(client, txId, req.user.id, true);
      if (!tx) return { status: 404, error: 'Transaction not found.' };
      if (tx.status !== 'MATCHED') {
        return {
          status: 409,
          error: `Transaction cannot be accepted from status ${tx.status}.`,
        };
      }

      await client.query(
        `UPDATE transaction_confirmations
         SET terms_version = 'v1', terms_acknowledged_at = NOW(), updated_at = NOW()
         WHERE transaction_id = $1 AND user_id = $2`,
        [txId, req.user.id]
      );

      const updated = await client.query(
        `UPDATE transactions
         SET status = 'ACCEPTED', accepted_at = NOW(), accepted_by = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [req.user.id, txId]
      );

      return {
        status: 200,
        transaction: await hydrateTransactionRecord(client, updated.rows[0], req.user.id),
      };
    });

    if (outcome.error) {
      return res.status(outcome.status).json({ error: outcome.error });
    }
    void evaluateAndRecordUserMisuse(req.user.id).catch(() => {});
    return res.json({ transaction: outcome.transaction });
  } catch (err) {
    console.error('[ONPay Tx] acceptTransaction error:', err);
    return res.status(500).json({ error: 'Failed to accept transaction.' });
  }
}

export async function generateMyOtp(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'transactionId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const txId = idCheck.value;
    const outcome = await withTransaction(async (client) => {
      const tx = await loadParticipantTx(client, txId, req.user.id, false);
      if (!tx) return { status: 404, error: 'Transaction not found.' };
      if (['COMPLETED', 'CANCELLED', 'EXPIRED', 'DISPUTED'].includes(tx.status)) {
        return { status: 409, error: `Cannot generate OTP when transaction is ${tx.status}.` };
      }
      const issued = await issueExchangeOtp(client, txId, req.user.id, req.user.id);
      return { status: 200, ...issued };
    });

    if (outcome.error) {
      return res.status(outcome.status).json({ error: outcome.error });
    }
    return res.json({
      myOtp: outcome.myOtp,
      expiresAt: outcome.expiresAt,
      action: outcome.action,
    });
  } catch (err) {
    console.error('[ONPay Tx] generateMyOtp error:', err);
    return res.status(400).json({ error: err.message || 'Failed to generate OTP.' });
  }
}

export async function markUpiSent(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'transactionId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const txId = idCheck.value;
    const outcome = await withTransaction(async (client) => {
      const tx = await loadParticipantTx(client, txId, req.user.id, true);
      if (!tx) return { status: 404, error: 'Transaction not found.' };
      if (tx.need_cash_user_id !== req.user.id) {
        return {
          status: 403,
          error: 'Only the Need Cash participant can mark UPI payment as sent.',
        };
      }
      if (tx.status !== 'ACCEPTED') {
        return {
          status: 409,
          error: `Cannot mark UPI sent when status is ${tx.status}.`,
        };
      }

      const haveUserRes = await client.query(
        `SELECT upi_id FROM users WHERE id = $1 LIMIT 1`,
        [tx.have_cash_user_id]
      );
      if (!haveUserRes.rows[0]?.upi_id?.trim()) {
        return {
          status: 400,
          error: 'The cash provider has not added their UPI ID yet.',
        };
      }

      await client.query(
        `UPDATE transaction_confirmations
         SET upi_payment_confirmed = TRUE, upi_payment_confirmed_at = NOW(), updated_at = NOW()
         WHERE transaction_id = $1 AND user_id = $2`,
        [txId, req.user.id]
      );

      const updated = await client.query(
        `UPDATE transactions
         SET status = 'UPI_SENT', upi_sent_at = NOW(), upi_sent_by = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [req.user.id, txId]
      );

      return {
        status: 200,
        transaction: await hydrateTransactionRecord(client, updated.rows[0], req.user.id),
      };
    });

    if (outcome.error) {
      return res.status(outcome.status).json({ error: outcome.error });
    }
    void evaluateAndRecordUserMisuse(req.user.id).catch(() => {});
    return res.json({ transaction: outcome.transaction });
  } catch (err) {
    console.error('[ONPay Tx] markUpiSent error:', err);
    return res.status(500).json({ error: 'Failed to update UPI status.' });
  }
}

export async function markCashHandedOver(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'transactionId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const txId = idCheck.value;
    const outcome = await withTransaction(async (client) => {
      const tx = await loadParticipantTx(client, txId, req.user.id, true);
      if (!tx) return { status: 404, error: 'Transaction not found.' };
      if (tx.have_cash_user_id !== req.user.id) {
        return {
          status: 403,
          error: 'Only the Have Cash participant can mark physical cash as handed over.',
        };
      }
      if (tx.status !== 'UPI_SENT') {
        return {
          status: 409,
          error: `Cannot mark cash handed over when status is ${tx.status}.`,
        };
      }

      await client.query(
        `UPDATE transaction_confirmations
         SET cash_handover_confirmed = TRUE, cash_handover_confirmed_at = NOW(), updated_at = NOW()
         WHERE transaction_id = $1 AND user_id = $2`,
        [txId, req.user.id]
      );

      const updated = await client.query(
        `UPDATE transactions
         SET status = 'CASH_HANDED_OVER', cash_handed_over_at = NOW(), cash_handed_over_by = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [req.user.id, txId]
      );

      return {
        status: 200,
        transaction: await hydrateTransactionRecord(client, updated.rows[0], req.user.id),
      };
    });

    if (outcome.error) {
      return res.status(outcome.status).json({ error: outcome.error });
    }
    void evaluateAndRecordUserMisuse(req.user.id).catch(() => {});
    return res.json({ transaction: outcome.transaction });
  } catch (err) {
    console.error('[ONPay Tx] markCashHandedOver error:', err);
    return res.status(500).json({ error: 'Failed to update cash handover status.' });
  }
}

export async function confirmCompletion(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'transactionId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const txId = idCheck.value;
    const otp = String(req.body?.otp ?? '').replace(/\D/g, '').slice(0, 6);
    if (otp.length !== 6) {
      return res.status(400).json({ error: 'Please enter the 6-digit OTP.' });
    }

    const outcome = await withTransaction(async (client) => {
      const tx = await loadParticipantTx(client, txId, req.user.id, true);
      if (!tx) return { status: 404, error: 'Transaction not found.' };
      if (!['CASH_HANDED_OVER', 'ACTIVE'].includes(tx.status)) {
        return {
          status: 409,
          error: `Cross-verification is only available after cash handover (current status: ${tx.status}).`,
        };
      }

      const otherUserId =
        tx.need_cash_user_id === req.user.id ? tx.have_cash_user_id : tx.need_cash_user_id;

      const myConfRes = await client.query(
        `SELECT cross_verified FROM transaction_confirmations
         WHERE transaction_id = $1 AND user_id = $2
         LIMIT 1`,
        [txId, req.user.id]
      );
      if (myConfRes.rows[0]?.cross_verified) {
        return { status: 409, error: 'You have already completed your verification.' };
      }

      const otherOtpRes = await client.query(
        `SELECT * FROM exchange_otps
         WHERE transaction_id = $1 AND owner_user_id = $2
         LIMIT 1
         FOR UPDATE`,
        [txId, otherUserId]
      );
      const otherOtp = otherOtpRes.rows[0];
      if (!otherOtp) {
        return {
          status: 400,
          error: 'The other participant has not generated their private OTP yet.',
        };
      }
      if (otherOtp.used) {
        return { status: 409, error: 'This OTP has already been used.' };
      }
      if (new Date(otherOtp.expires_at) <= new Date()) {
        return {
          status: 400,
          error: 'The other participant’s OTP has expired. Ask them to regenerate it.',
        };
      }
      if (Number(otherOtp.attempts) >= config.otpMaxAttempts) {
        return {
          status: 429,
          error: 'Maximum OTP attempts exceeded. Ask the other participant to regenerate their OTP.',
        };
      }

      const isMatch = verifyOtpHash(`tx:${txId}:${otherUserId}`, otp, otherOtp.otp_hash);
      if (!isMatch) {
        const nextAttempts = Number(otherOtp.attempts) + 1;
        await client.query(
          `UPDATE exchange_otps SET attempts = $1 WHERE id = $2`,
          [nextAttempts, otherOtp.id]
        );
        await client.query(
          `INSERT INTO exchange_otp_audit (id, transaction_id, owner_user_id, action, actor_user_id, created_at)
           VALUES ($1, $2, $3, $4, $5, NOW())`,
          [
            crypto.randomUUID(),
            txId,
            otherUserId,
            nextAttempts >= config.otpMaxAttempts ? 'LOCKED' : 'FAILED_ATTEMPT',
            req.user.id,
          ]
        );
        return { status: 400, error: 'Incorrect OTP. Please double-check with the other student.' };
      }

      // Mark OTP verified
      await client.query(
        `UPDATE exchange_otps
         SET used = TRUE, verified_by = $1, verified_at = NOW()
         WHERE id = $2`,
        [req.user.id, otherOtp.id]
      );
      await client.query(
        `INSERT INTO exchange_otp_audit (id, transaction_id, owner_user_id, action, actor_user_id, created_at)
         VALUES ($1, $2, $3, 'VERIFIED', $4, NOW())`,
        [crypto.randomUUID(), txId, otherUserId, req.user.id]
      );

      // Mark my confirmation cross_verified
      await client.query(
        `UPDATE transaction_confirmations
         SET cross_verified = TRUE, cross_verified_at = NOW(), updated_at = NOW()
         WHERE transaction_id = $1 AND user_id = $2`,
        [txId, req.user.id]
      );

      // Check if both participants are now cross_verified
      const allConfs = await client.query(
        `SELECT cross_verified FROM transaction_confirmations WHERE transaction_id = $1`,
        [txId]
      );
      const bothVerified =
        allConfs.rows.length >= 2 && allConfs.rows.every((r) => Boolean(r.cross_verified));

      let finalTxRow = tx;
      if (bothVerified) {
        const compRes = await client.query(
          `UPDATE transactions
           SET status = 'COMPLETED', completed_at = NOW(), handover_code_used = TRUE, updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [txId]
        );
        finalTxRow = compRes.rows[0];
      }

      return {
        status: 200,
        transaction: await hydrateTransactionRecord(client, finalTxRow, req.user.id),
        pendingOtherParticipant: !bothVerified,
        needUserId: tx.need_cash_user_id,
        haveUserId: tx.have_cash_user_id,
        message: bothVerified
          ? 'Both participants verified! Exchange marked COMPLETED.'
          : 'Your verification is recorded. Waiting for the other participant to verify your OTP.',
      };
    });

    if (outcome.error) {
      return res.status(outcome.status).json({ error: outcome.error });
    }
    if (!outcome.pendingOtherParticipant) {
      await Promise.all([
        recalculateAndSaveTrustScore(outcome.needUserId),
        recalculateAndSaveTrustScore(outcome.haveUserId),
      ]).catch(() => {});
    }
    return res.json({
      transaction: outcome.transaction,
      pendingOtherParticipant: outcome.pendingOtherParticipant,
      message: outcome.message,
    });
  } catch (err) {
    console.error('[ONPay Tx] confirmCompletion error:', err);
    return res.status(500).json({ error: 'Cross-verification failed.' });
  }
}

export async function cancelTransaction(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'transactionId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const txId = idCheck.value;
    const outcome = await withTransaction(async (client) => {
      const tx = await loadParticipantTx(client, txId, req.user.id, true);
      if (!tx) return { status: 404, error: 'Transaction not found.' };
      if (!['MATCHED', 'ACCEPTED', 'UPI_SENT', 'ACTIVE'].includes(tx.status)) {
        return {
          status: 409,
          error: `Transaction cannot be cancelled in status ${tx.status}.`,
        };
      }

      const updated = await client.query(
        `UPDATE transactions
         SET status = 'CANCELLED', cancelled_at = NOW(), cancelled_by = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [req.user.id, txId]
      );

      return {
        status: 200,
        needUserId: tx.need_cash_user_id,
        haveUserId: tx.have_cash_user_id,
        transaction: await hydrateTransactionRecord(client, updated.rows[0], req.user.id),
      };
    });

    if (outcome.error) {
      return res.status(outcome.status).json({ error: outcome.error });
    }
    void evaluateAndRecordUserMisuse(req.user.id).catch(() => {});
    await Promise.all([
      recalculateAndSaveTrustScore(outcome.needUserId),
      recalculateAndSaveTrustScore(outcome.haveUserId),
    ]).catch(() => {});
    return res.json({ transaction: outcome.transaction });
  } catch (err) {
    console.error('[ONPay Tx] cancelTransaction error:', err);
    return res.status(500).json({ error: 'Failed to cancel transaction.' });
  }
}

export async function raiseDispute(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'transactionId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const txId = idCheck.value;
    const reason = String(req.body?.reason ?? '').trim();
    if (reason.length < 5) {
      return res.status(400).json({ error: 'Dispute reason must be at least 5 characters.' });
    }

    const outcome = await withTransaction(async (client) => {
      const tx = await loadParticipantTx(client, txId, req.user.id, true);
      if (!tx) return { status: 404, error: 'Transaction not found.' };
      if (['COMPLETED', 'CANCELLED', 'EXPIRED', 'DISPUTED'].includes(tx.status)) {
        return {
          status: 409,
          error: `Cannot raise a dispute when transaction is ${tx.status}.`,
        };
      }

      await client.query(
        `INSERT INTO disputes (id, transaction_id, raised_by, reason, status, created_at)
         VALUES ($1, $2, $3, $4, 'OPEN', NOW())`,
        [crypto.randomUUID(), txId, req.user.id, reason.slice(0, 500)]
      );

      const updated = await client.query(
        `UPDATE transactions
         SET status = 'DISPUTED', disputed_at = NOW(), updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [txId]
      );

      return {
        status: 200,
        needUserId: tx.need_cash_user_id,
        haveUserId: tx.have_cash_user_id,
        transaction: await hydrateTransactionRecord(client, updated.rows[0], req.user.id),
      };
    });

    if (outcome.error) {
      return res.status(outcome.status).json({ error: outcome.error });
    }
    void evaluateAndRecordUserMisuse(req.user.id).catch(() => {});
    await Promise.all([
      recalculateAndSaveTrustScore(outcome.needUserId),
      recalculateAndSaveTrustScore(outcome.haveUserId),
    ]).catch(() => {});
    return res.json({ transaction: outcome.transaction });
  } catch (err) {
    console.error('[ONPay Tx] raiseDispute error:', err);
    return res.status(500).json({ error: 'Failed to raise dispute.' });
  }
}

export async function getTransactionContact(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'transactionId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const txId = idCheck.value;

    const txRes = await query(`SELECT * FROM transactions WHERE id = $1 LIMIT 1`, [txId]);
    const tx = txRes.rows[0];
    if (!tx) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }

    const isParticipant =
      tx.need_cash_user_id === req.user.id || tx.have_cash_user_id === req.user.id;
    if (!isParticipant) {
      return res.status(403).json({
        error: 'Forbidden: you are not a participant in this exchange.',
      });
    }

    if (!canRevealCounterpartyContact(tx.status)) {
      return res.status(403).json({
        error: `Contact details are only accessible during an accepted active exchange (current status: ${tx.status}).`,
      });
    }

    const otherUserId =
      tx.need_cash_user_id === req.user.id ? tx.have_cash_user_id : tx.need_cash_user_id;
    const otherRes = await query(
      `SELECT id, full_name, phone_number, upi_id FROM users WHERE id = $1 LIMIT 1`,
      [otherUserId]
    );
    const other = otherRes.rows[0];
    if (!other) {
      return res.status(404).json({ error: 'Counterparty not found.' });
    }

    const upiId = other.upi_id?.trim() || null;
    const upiUri = upiId
      ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
          other.full_name || 'ONPay Student'
        )}&am=${encodeURIComponent(String(tx.amount))}&cu=INR&tn=${encodeURIComponent(
          'ONPay Campus Exchange'
        )}`
      : null;

    return res.json({
      transactionId: tx.id,
      status: tx.status,
      counterparty: {
        id: other.id,
        fullName: other.full_name,
        phoneNumber: other.phone_number || null,
        upiId: tx.have_cash_user_id === other.id ? upiId : null,
        upiUri: tx.have_cash_user_id === other.id ? upiUri : null,
      },
    });
  } catch (err) {
    console.error('[ONPay Tx] getTransactionContact error:', err.message);
    return res.status(500).json({ error: 'Failed to retrieve counterparty contact details.' });
  }
}
