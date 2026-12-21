import crypto from 'node:crypto';
import { query, withTransaction } from '../config/db.js';
import {
  expireStaleRequests,
  expireStaleTransactions,
  findMatchSuggestionsForRequest,
} from '../services/matchingService.js';
import { hydrateTransactionRecord, issueExchangeOtp } from '../services/transactionService.js';
import { evaluateAndRecordUserMisuse } from '../services/misuseIntegrationService.js';
import { calculateDistanceMeters } from '../utils/geo.js';
import { validateUuid } from '../utils/validation.js';

function mapRequestRow(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    transaction_type: row.request_type,
    amount: Number(row.amount),
    location_label: row.location_label,
    remarks: row.remarks,
    status: row.status,
    created_at: new Date(row.created_at).toISOString(),
    updated_at: new Date(row.updated_at).toISOString(),
    expires_at: new Date(row.expires_at).toISOString(),
    cancelled_at: row.cancelled_at ? new Date(row.cancelled_at).toISOString() : null,
    time_window_start: row.time_window_start
      ? new Date(row.time_window_start).toISOString()
      : undefined,
    time_window_end: row.time_window_end
      ? new Date(row.time_window_end).toISOString()
      : undefined,
  };
}

export async function getMyRequests(req, res) {
  try {
    await expireStaleRequests({ query });
    const result = await query(
      `SELECT * FROM cash_requests
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [req.user.id]
    );
    return res.json({ requests: result.rows.map(mapRequestRow) });
  } catch (err) {
    console.error('[ONPay Requests] getMyRequests error:', err);
    return res.status(500).json({ error: 'Failed to load your requests.' });
  }
}

export async function createRequest(req, res) {
  try {
    const {
      transaction_type,
      amount,
      latitude,
      longitude,
      locationLabel,
      remarks,
      timeWindowStart,
      timeWindowEnd,
    } = req.body ?? {};

    if (transaction_type !== 'NEED_CASH' && transaction_type !== 'HAVE_CASH') {
      return res.status(400).json({ error: 'Invalid transaction_type.' });
    }

    const parsedAmount = Math.round(Number(amount));
    if (!Number.isFinite(parsedAmount) || parsedAmount < 100 || parsedAmount > 5000) {
      return res.status(400).json({ error: 'Amount must be between ₹100 and ₹5,000.' });
    }

    const lat = Number(latitude);
    const lng = Number(longitude);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return res.status(400).json({ error: 'Valid GPS latitude and longitude are required.' });
    }

    const start = timeWindowStart ? new Date(timeWindowStart) : new Date();
    const end = timeWindowEnd
      ? new Date(timeWindowEnd)
      : new Date(start.getTime() + 30 * 60_000);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      return res.status(400).json({ error: 'Invalid availability time window.' });
    }

    const created = await withTransaction(async (client) => {
      await expireStaleRequests(client);
      await expireStaleTransactions(client);

      // Duplicate active request check
      const existingReq = await client.query(
        `SELECT id FROM cash_requests
         WHERE user_id = $1 AND status = 'PENDING' AND expires_at > NOW()
         LIMIT 1
         FOR UPDATE`,
        [req.user.id]
      );
      if (existingReq.rows.length > 0) {
        return {
          status: 409,
          error: 'You already have an active pending request. Cancel it before creating another.',
        };
      }

      // Duplicate active transaction check
      const existingTx = await client.query(
        `SELECT id FROM transactions
         WHERE (need_cash_user_id = $1 OR have_cash_user_id = $1)
           AND status IN ('MATCHED', 'ACCEPTED', 'UPI_SENT', 'CASH_HANDED_OVER', 'DISPUTED', 'ACTIVE')
         LIMIT 1`,
        [req.user.id]
      );
      if (existingTx.rows.length > 0) {
        return {
          status: 409,
          error: 'You already have an active exchange in progress. Complete or cancel it first.',
        };
      }

      const requestId = crypto.randomUUID();
      const insertRes = await client.query(
        `INSERT INTO cash_requests (
           id, user_id, request_type, amount, latitude, longitude,
           location_label, remarks, status, created_at, updated_at,
           expires_at, time_window_start, time_window_end
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'PENDING', NOW(), NOW(), $9, $10, $11)
         RETURNING *`,
        [
          requestId,
          req.user.id,
          transaction_type,
          parsedAmount,
          lat,
          lng,
          String(locationLabel || req.user.campus || 'Main Campus').slice(0, 140),
          String(remarks || '').slice(0, 280),
          end,
          start,
          end,
        ]
      );

      const newRow = insertRes.rows[0];
      const suggestions = await findMatchSuggestionsForRequest(client, newRow);

      return {
        status: 201,
        request: mapRequestRow(newRow),
        suggestions,
      };
    });

    if (created.error) {
      return res.status(created.status).json({ error: created.error });
    }

    void evaluateAndRecordUserMisuse(req.user.id).catch(() => {});

    return res.status(201).json({
      request: created.request,
      suggestions: created.suggestions,
      matches: created.suggestions,
      transaction: null,
      message:
        created.suggestions.length > 0
          ? `Request posted! Found ${created.suggestions.length} compatible nearby match${
              created.suggestions.length === 1 ? '' : 'es'
            }.`
          : 'Request posted! Waiting for compatible nearby students.',
    });
  } catch (err) {
    console.error('[ONPay Requests] createRequest error:', err);
    return res.status(500).json({ error: 'Failed to submit transaction request.' });
  }
}

export async function cancelRequest(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'requestId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const requestId = idCheck.value;
    const result = await query(
      `UPDATE cash_requests
       SET status = 'CANCELLED', cancelled_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND status = 'PENDING'
       RETURNING *`,
      [requestId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'Pending request not found or you do not have permission to cancel it.',
      });
    }

    void evaluateAndRecordUserMisuse(req.user.id).catch(() => {});

    return res.json({ request: mapRequestRow(result.rows[0]) });
  } catch (err) {
    console.error('[ONPay Requests] cancelRequest error:', err);
    return res.status(500).json({ error: 'Failed to cancel request.' });
  }
}

export async function getMatchSuggestions(req, res) {
  try {
    await expireStaleRequests({ query });
    const myRes = await query(
      `SELECT * FROM cash_requests
       WHERE user_id = $1 AND status = 'PENDING' AND expires_at > NOW()
       ORDER BY created_at DESC
       LIMIT 1`,
      [req.user.id]
    );

    if (myRes.rows.length === 0) {
      return res.json({ suggestions: [] });
    }

    const suggestions = await findMatchSuggestionsForRequest({ query }, myRes.rows[0]);
    return res.json({ suggestions });
  } catch (err) {
    console.error('[ONPay Matching] getMatchSuggestions error:', err);
    return res.status(500).json({ error: 'Failed to load match suggestions.' });
  }
}

export async function acceptMatch(req, res) {
  try {
    const idCheck = validateUuid(req.body?.targetRequestId, 'targetRequestId');
    const termsAcknowledged = Boolean(req.body?.termsAcknowledged);

    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const targetRequestId = idCheck.value;
    if (!termsAcknowledged) {
      return res.status(400).json({ error: 'You must acknowledge the Exchange Terms first.' });
    }

    const outcome = await withTransaction(async (client) => {
      await expireStaleRequests(client);
      await expireStaleTransactions(client);

      const myReqRes = await client.query(
        `SELECT * FROM cash_requests
         WHERE user_id = $1 AND status = 'PENDING' AND expires_at > NOW()
         ORDER BY created_at DESC
         LIMIT 1
         FOR UPDATE`,
        [req.user.id]
      );
      const myReq = myReqRes.rows[0];
      if (!myReq) {
        return {
          status: 400,
          error: 'You do not have an active pending request to match with.',
        };
      }

      const targetRes = await client.query(
        `SELECT * FROM cash_requests
         WHERE id = $1
         FOR UPDATE`,
        [targetRequestId]
      );
      const targetReq = targetRes.rows[0];
      if (!targetReq || targetReq.status !== 'PENDING' || new Date(targetReq.expires_at) <= new Date()) {
        return {
          status: 409,
          error: 'This match request is no longer available.',
        };
      }

      if (targetReq.user_id === req.user.id) {
        return { status: 400, error: 'Cannot match with your own request.' };
      }

      if (targetReq.request_type === myReq.request_type) {
        return {
          status: 400,
          error: 'Cannot match two requests of the same type.',
        };
      }

      // Prevent duplicate active transactions for either participant
      const activeCheck = await client.query(
        `SELECT id FROM transactions
         WHERE (need_cash_user_id IN ($1, $2) OR have_cash_user_id IN ($1, $2))
           AND status IN ('MATCHED', 'ACCEPTED', 'UPI_SENT', 'CASH_HANDED_OVER', 'DISPUTED', 'ACTIVE')
         LIMIT 1`,
        [myReq.user_id, targetReq.user_id]
      );
      if (activeCheck.rows.length > 0) {
        return {
          status: 409,
          error: 'One of the participants already has an active exchange.',
        };
      }

      const needReq = myReq.request_type === 'NEED_CASH' ? myReq : targetReq;
      const haveReq = myReq.request_type === 'HAVE_CASH' ? myReq : targetReq;

      const distanceMeters = calculateDistanceMeters(
        { lat: Number(needReq.latitude), lng: Number(needReq.longitude) },
        { lat: Number(haveReq.latitude), lng: Number(haveReq.longitude) }
      );

      const agreedAmount = Math.min(Number(needReq.amount), Number(haveReq.amount));
      const txId = crypto.randomUUID();
      const txExpiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2 hours

      await client.query(
        `UPDATE cash_requests SET status = 'MATCHED', updated_at = NOW() WHERE id IN ($1, $2)`,
        [needReq.id, haveReq.id]
      );

      const txRes = await client.query(
        `INSERT INTO transactions (
           id, need_cash_request_id, have_cash_request_id,
           need_cash_user_id, have_cash_user_id,
           amount, distance_meters, status,
           created_at, updated_at, matched_at, expires_at,
           handover_code_used, terms_version
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'MATCHED', NOW(), NOW(), NOW(), $8, FALSE, 'v1')
         RETURNING *`,
        [
          txId,
          needReq.id,
          haveReq.id,
          needReq.user_id,
          haveReq.user_id,
          agreedAmount,
          distanceMeters,
          txExpiresAt,
        ]
      );

      // Create confirmation rows for both participants
      await client.query(
        `INSERT INTO transaction_confirmations (
           id, transaction_id, user_id,
           cash_handover_confirmed, upi_payment_confirmed,
           cross_verified, updated_at, terms_version, terms_acknowledged_at
         )
         VALUES
           ($1, $2, $3, FALSE, FALSE, FALSE, NOW(), $4, $5),
           ($6, $2, $7, FALSE, FALSE, FALSE, NOW(), $8, $9)`,
        [
          crypto.randomUUID(),
          txId,
          req.user.id,
          'v1',
          new Date(),
          crypto.randomUUID(),
          targetReq.user_id,
          null,
          null,
        ]
      );

      const otpResult = await issueExchangeOtp(client, txId, req.user.id, req.user.id);
      const hydrated = await hydrateTransactionRecord(client, txRes.rows[0], req.user.id);

      return {
        status: 201,
        transaction: hydrated,
        myOtp: otpResult.myOtp,
        otherUserId: targetReq.user_id,
      };
    });

    if (outcome.error) {
      return res.status(outcome.status).json({ error: outcome.error });
    }

    void evaluateAndRecordUserMisuse(req.user.id).catch(() => {});
    if (outcome.otherUserId) {
      void evaluateAndRecordUserMisuse(outcome.otherUserId).catch(() => {});
    }

    return res.status(201).json({
      transaction: outcome.transaction,
      myOtp: outcome.myOtp,
      message: 'Match accepted! Both participants must accept Exchange Terms to proceed.',
    });
  } catch (err) {
    console.error('[ONPay Matching] acceptMatch error:', err);
    return res.status(500).json({ error: 'Failed to accept match.' });
  }
}
