export const DEFAULT_MISUSE_THRESHOLDS = Object.freeze({
  windowHours: 24,
  maxCancellationsAllowed: 3, // Flag when > 3 (i.e. >= 4)
  maxDisputesAllowed: 3, // Flag when > 3 (i.e. >= 4)
  samePairMinExchanges: 4, // Flag when >= 4
  nearLimitMinRatio: 0.9, // 90%
  nearLimitMaxRatio: 0.9999, // 99.99%
  nearLimitMinRequests: 5, // Flag when >= 5
  defaultTransactionLimit: 5000,
});

export const RULE_CODES = Object.freeze({
  EXCESSIVE_CANCELLATIONS: 'EXCESSIVE_CANCELLATIONS',
  EXCESSIVE_DISPUTES: 'EXCESSIVE_DISPUTES',
  REPEATED_SAME_PAIR: 'REPEATED_SAME_PAIR',
  NEAR_LIMIT_MANIPULATION: 'NEAR_LIMIT_MANIPULATION',
});

const CANCELLATION_TYPES = new Set([
  'CANCELLATION',
  'REQUEST_CANCELLED',
  'TRANSACTION_CANCELLED',
]);
const DISPUTE_TYPES = new Set(['DISPUTE', 'DISPUTE_RAISED']);
const EXCHANGE_TYPES = new Set([
  'EXCHANGE',
  'TRANSACTION_MATCHED',
  'TRANSACTION_COMPLETED',
]);
const REQUEST_TYPES = new Set(['REQUEST', 'REQUEST_CREATED', 'TRANSACTION_REQUEST']);

function toTimestampMs(ts) {
  const ms = ts instanceof Date ? ts.getTime() : Date.parse(String(ts));
  return Number.isFinite(ms) ? ms : null;
}

function deduplicateEvents(events) {
  const seen = new Set();
  const unique = [];
  for (const ev of events) {
    if (!ev || typeof ev !== 'object') continue;
    const type = String(ev.eventType ?? ev.type ?? '').trim().toUpperCase();
    const tsMs = toTimestampMs(ev.timestamp);
    if (!type || tsMs === null) continue;

    const dedupKey = ev.eventId
      ? `id:${String(ev.eventId)}`
      : `composite:${type}:${tsMs}:${ev.counterpartyId ?? ''}:${ev.amount ?? ''}`;

    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    unique.push({
      eventId: ev.eventId ? String(ev.eventId) : dedupKey,
      eventType: type,
      timestampMs: tsMs,
      timestampIso: new Date(tsMs).toISOString(),
      counterpartyId: ev.counterpartyId ? String(ev.counterpartyId) : null,
      amount:
        ev.amount !== undefined && ev.amount !== null && ev.amount !== ''
          ? Number(ev.amount)
          : null,
      applicableLimit:
        ev.applicableLimit !== undefined &&
        ev.applicableLimit !== null &&
        ev.applicableLimit !== ''
          ? Number(ev.applicableLimit)
          : null,
    });
  }
  unique.sort((a, b) => a.timestampMs - b.timestampMs);
  return unique;
}

function computeRiskLevel(triggeredRules) {
  if (triggeredRules.length === 0) return 'NONE';
  if (triggeredRules.length >= 2) return 'HIGH';
  const code = triggeredRules[0];
  if (code === RULE_CODES.EXCESSIVE_DISPUTES || code === RULE_CODES.REPEATED_SAME_PAIR) {
    return 'HIGH';
  }
  return 'MEDIUM';
}

export function severityForRiskLevel(riskLevel) {
  if (riskLevel === 'HIGH') return 'HIGH';
  if (riskLevel === 'MEDIUM') return 'MEDIUM';
  return 'LOW';
}

/**
 * Evaluates a single user's activity events over a rolling 24-hour window.
 * Pure & deterministic: identical inputs produce identical outputs.
 */
export function evaluateUserActivity(userId, rawEvents = [], options = {}) {
  const cfg = { ...DEFAULT_MISUSE_THRESHOLDS, ...(options.thresholds || {}) };
  const refMs =
    toTimestampMs(options.referenceTime) ??
    (() => {
      const timestamps = rawEvents
        .map((e) => toTimestampMs(e?.timestamp))
        .filter((ms) => ms !== null);
      return timestamps.length > 0 ? Math.max(...timestamps) : Date.now();
    })();

  const windowStartMs = refMs - cfg.windowHours * 60 * 60 * 1000;
  const deduped = deduplicateEvents(rawEvents);
  const windowEvents = deduped.filter(
    (ev) => ev.timestampMs >= windowStartMs && ev.timestampMs <= refMs
  );

  const cancellationEvents = windowEvents.filter((e) => CANCELLATION_TYPES.has(e.eventType));
  const disputeEvents = windowEvents.filter((e) => DISPUTE_TYPES.has(e.eventType));
  const exchangeEvents = windowEvents.filter(
    (e) => EXCHANGE_TYPES.has(e.eventType) && e.counterpartyId
  );
  const nearLimitEvents = windowEvents.filter((e) => {
    if (!REQUEST_TYPES.has(e.eventType)) return false;
    if (!Number.isFinite(e.amount) || e.amount <= 0) return false;
    const limit =
      Number.isFinite(e.applicableLimit) && e.applicableLimit > 0
        ? e.applicableLimit
        : cfg.defaultTransactionLimit;
    const ratio = e.amount / limit;
    return ratio >= cfg.nearLimitMinRatio && ratio <= cfg.nearLimitMaxRatio;
  });

  const triggeredRules = [];
  const ruleDetails = [];
  const triggeringEventIds = new Set();
  const relevantTimestampsSet = new Set();

  // Rule A: Excessive cancellations (> 3 in 24h)
  if (cancellationEvents.length > cfg.maxCancellationsAllowed) {
    triggeredRules.push(RULE_CODES.EXCESSIVE_CANCELLATIONS);
    for (const ev of cancellationEvents) {
      triggeringEventIds.add(ev.eventId);
      relevantTimestampsSet.add(ev.timestampIso);
    }
    ruleDetails.push({
      ruleCode: RULE_CODES.EXCESSIVE_CANCELLATIONS,
      count: cancellationEvents.length,
      threshold: cfg.maxCancellationsAllowed + 1,
      reason: `${cancellationEvents.length} cancellations within ${cfg.windowHours}h (limit: ${cfg.maxCancellationsAllowed}).`,
      timestamps: cancellationEvents.map((e) => e.timestampIso),
    });
  }

  // Rule B: Excessive disputes (> 3 in 24h)
  if (disputeEvents.length > cfg.maxDisputesAllowed) {
    triggeredRules.push(RULE_CODES.EXCESSIVE_DISPUTES);
    for (const ev of disputeEvents) {
      triggeringEventIds.add(ev.eventId);
      relevantTimestampsSet.add(ev.timestampIso);
    }
    ruleDetails.push({
      ruleCode: RULE_CODES.EXCESSIVE_DISPUTES,
      count: disputeEvents.length,
      threshold: cfg.maxDisputesAllowed + 1,
      reason: `${disputeEvents.length} disputes within ${cfg.windowHours}h (limit: ${cfg.maxDisputesAllowed}).`,
      timestamps: disputeEvents.map((e) => e.timestampIso),
    });
  }

  // Rule C: Repeated same-pair exchanges (>= 4 with same counterparty in 24h)
  const pairCounts = new Map();
  for (const ev of exchangeEvents) {
    if (ev.counterpartyId === userId) continue;
    const list = pairCounts.get(ev.counterpartyId) ?? [];
    list.push(ev);
    pairCounts.set(ev.counterpartyId, list);
  }
  const flaggedPairs = [];
  for (const [counterpartyId, list] of pairCounts.entries()) {
    if (list.length >= cfg.samePairMinExchanges) {
      flaggedPairs.push({
        counterpartyId,
        count: list.length,
        timestamps: list.map((e) => e.timestampIso),
      });
      for (const ev of list) {
        triggeringEventIds.add(ev.eventId);
        relevantTimestampsSet.add(ev.timestampIso);
      }
    }
  }
  if (flaggedPairs.length > 0) {
    triggeredRules.push(RULE_CODES.REPEATED_SAME_PAIR);
    const totalPairExchanges = flaggedPairs.reduce((acc, p) => acc + p.count, 0);
    ruleDetails.push({
      ruleCode: RULE_CODES.REPEATED_SAME_PAIR,
      count: totalPairExchanges,
      threshold: cfg.samePairMinExchanges,
      counterparties: flaggedPairs,
      reason: flaggedPairs
        .map(
          (p) =>
            `${p.count} exchanges with counterparty ${p.counterpartyId} within ${cfg.windowHours}h (threshold: ${cfg.samePairMinExchanges}).`
        )
        .join(' '),
      timestamps: flaggedPairs.flatMap((p) => p.timestamps),
    });
  }

  // Rule D: Near-limit request manipulation (>= 5 near-limit requests in 24h)
  if (nearLimitEvents.length >= cfg.nearLimitMinRequests) {
    triggeredRules.push(RULE_CODES.NEAR_LIMIT_MANIPULATION);
    for (const ev of nearLimitEvents) {
      triggeringEventIds.add(ev.eventId);
      relevantTimestampsSet.add(ev.timestampIso);
    }
    ruleDetails.push({
      ruleCode: RULE_CODES.NEAR_LIMIT_MANIPULATION,
      count: nearLimitEvents.length,
      threshold: cfg.nearLimitMinRequests,
      amounts: nearLimitEvents.map((e) => ({
        amount: e.amount,
        applicableLimit:
          Number.isFinite(e.applicableLimit) && e.applicableLimit > 0
            ? e.applicableLimit
            : cfg.defaultTransactionLimit,
        timestamp: e.timestampIso,
      })),
      reason: `${nearLimitEvents.length} requests between ${Math.round(
        cfg.nearLimitMinRatio * 100
      )}% and ${(cfg.nearLimitMaxRatio * 100).toFixed(2)}% of applicable limit within ${
        cfg.windowHours
      }h (threshold: ${cfg.nearLimitMinRequests}).`,
      timestamps: nearLimitEvents.map((e) => e.timestampIso),
    });
  }

  const suspicious = triggeredRules.length > 0;
  const riskLevel = computeRiskLevel(triggeredRules);
  const relevantTimestamps = Array.from(relevantTimestampsSet).sort();

  return {
    userId: String(userId),
    suspicious,
    triggeredRules,
    triggeringEventCount: triggeringEventIds.size,
    relevantTimestamps,
    riskLevel,
    explanation: suspicious
      ? ruleDetails.map((d) => d.reason).join(' ')
      : 'No misuse rules triggered within the rolling 24-hour window.',
    ruleDetails,
    evaluatedAt: new Date(refMs).toISOString(),
    windowStart: new Date(windowStartMs).toISOString(),
    windowEnd: new Date(refMs).toISOString(),
    thresholdsUsed: cfg,
  };
}
