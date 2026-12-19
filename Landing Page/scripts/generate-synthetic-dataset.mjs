import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const EVIDENCE_DIR = path.join(ROOT, 'misuse_detection_evidence');
const OUTPUT_CSV = path.join(EVIDENCE_DIR, 'synthetic_activity_logs.csv');

const BASE_TIME_MS = Date.parse('2026-12-19T12:00:00.000Z');
const minsAgo = (m) => new Date(BASE_TIME_MS - m * 60_000).toISOString();

function csvEscape(val) {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function makeCase({
  caseId,
  userId,
  events,
  expectedLabel,
  expectedReason,
  counterpartySummary = '',
  amountSummary = '',
  applicableLimit = 5000,
}) {
  return {
    case_id: caseId,
    user_id: userId,
    activity_events: JSON.stringify(events),
    event_timestamps: events.map((e) => e.timestamp).join(';'),
    counterparty_id: counterpartySummary,
    transaction_amount: amountSummary,
    applicable_limit: String(applicableLimit),
    expected_label: expectedLabel,
    expected_reason: expectedReason,
  };
}

const cases = [];

// =====================================================================
// 25 SUSPICIOUS CASES (distributed across Rules A, B, C, D & multi-rule)
// =====================================================================

// Cases 1-6: Rule A (Excessive cancellations: > 3 in 24h)
for (let i = 1; i <= 6; i++) {
  const count = 3 + ((i % 3) + 1); // 4, 5, 6 cancellations
  const userId = `syn_user_susp_${String(i).padStart(2, '0')}`;
  const events = Array.from({ length: count }, (_, idx) => ({
    eventId: `${userId}_cancel_${idx + 1}`,
    eventType: idx % 2 === 0 ? 'REQUEST_CANCELLED' : 'TRANSACTION_CANCELLED',
    timestamp: minsAgo(30 + idx * 45),
    amount: 400 + idx * 50,
    applicableLimit: 5000,
  }));
  cases.push(
    makeCase({
      caseId: `CASE-${String(i).padStart(3, '0')}`,
      userId,
      events,
      expectedLabel: 'SUSPICIOUS',
      expectedReason: `Rule A: ${count} cancellations within 24h (> 3)`,
      amountSummary: events.map((e) => e.amount).join(';'),
      applicableLimit: 5000,
    })
  );
}

// Cases 7-12: Rule B (Excessive disputes: > 3 in 24h)
for (let i = 7; i <= 12; i++) {
  const count = 4 + (i % 3); // 4, 5, 6 disputes
  const userId = `syn_user_susp_${String(i).padStart(2, '0')}`;
  const events = Array.from({ length: count }, (_, idx) => ({
    eventId: `${userId}_dispute_${idx + 1}`,
    eventType: 'DISPUTE_RAISED',
    timestamp: minsAgo(20 + idx * 60),
    counterpartyId: `syn_peer_${idx + 1}`,
    amount: 500,
    applicableLimit: 5000,
  }));
  cases.push(
    makeCase({
      caseId: `CASE-${String(i).padStart(3, '0')}`,
      userId,
      events,
      expectedLabel: 'SUSPICIOUS',
      expectedReason: `Rule B: ${count} disputes raised within 24h (> 3)`,
      counterpartySummary: events.map((e) => e.counterpartyId).join(';'),
      amountSummary: '500',
      applicableLimit: 5000,
    })
  );
}

// Cases 13-18: Rule C (Repeated same-pair exchanges: >= 4 with same counterparty in 24h)
for (let i = 13; i <= 18; i++) {
  const count = 4 + (i % 3); // 4, 5, 6 exchanges
  const userId = `syn_user_susp_${String(i).padStart(2, '0')}`;
  const peerId = `syn_colluder_${i}`;
  const events = Array.from({ length: count }, (_, idx) => ({
    eventId: `${userId}_ex_${idx + 1}`,
    eventType: idx % 2 === 0 ? 'TRANSACTION_COMPLETED' : 'TRANSACTION_MATCHED',
    timestamp: minsAgo(15 + idx * 50),
    counterpartyId: peerId,
    amount: 1000 + idx * 100,
    applicableLimit: 5000,
  }));
  cases.push(
    makeCase({
      caseId: `CASE-${String(i).padStart(3, '0')}`,
      userId,
      events,
      expectedLabel: 'SUSPICIOUS',
      expectedReason: `Rule C: ${count} exchanges with same counterparty ${peerId} within 24h (>= 4)`,
      counterpartySummary: peerId,
      amountSummary: events.map((e) => e.amount).join(';'),
      applicableLimit: 5000,
    })
  );
}

// Cases 19-23: Rule D (Near-limit request manipulation: >= 5 requests at 90%-99.99% of limit)
const customLimits = [5000, 2000, 10000, 3000, 5000];
for (let idx = 0; idx < 5; idx++) {
  const i = 19 + idx;
  const limit = customLimits[idx];
  const count = 5 + (idx % 2); // 5 or 6 near-limit requests
  const userId = `syn_user_susp_${String(i).padStart(2, '0')}`;
  const events = Array.from({ length: count }, (_, j) => ({
    eventId: `${userId}_req_${j + 1}`,
    eventType: 'REQUEST_CREATED',
    timestamp: minsAgo(10 + j * 30),
    amount: Math.round(limit * (0.91 + j * 0.015)), // 91% - 98.5% of applicable limit
    applicableLimit: limit,
  }));
  cases.push(
    makeCase({
      caseId: `CASE-${String(i).padStart(3, '0')}`,
      userId,
      events,
      expectedLabel: 'SUSPICIOUS',
      expectedReason: `Rule D: ${count} near-limit requests (90%-99.99% of ${limit}) within 24h`,
      amountSummary: events.map((e) => e.amount).join(';'),
      applicableLimit: limit,
    })
  );
}

// Cases 24-25: Multi-rule suspicious activity
cases.push(
  makeCase({
    caseId: 'CASE-024',
    userId: 'syn_user_susp_24',
    events: [
      ...Array.from({ length: 4 }, (_, j) => ({
        eventId: `u24_can_${j}`,
        eventType: 'REQUEST_CANCELLED',
        timestamp: minsAgo(20 + j * 40),
        amount: 600,
        applicableLimit: 5000,
      })),
      ...Array.from({ length: 4 }, (_, j) => ({
        eventId: `u24_disp_${j}`,
        eventType: 'DISPUTE_RAISED',
        timestamp: minsAgo(35 + j * 50),
        counterpartyId: `syn_peer_24_${j}`,
      })),
    ],
    expectedLabel: 'SUSPICIOUS',
    expectedReason: 'Multi-rule: 4 cancellations (Rule A) + 4 disputes (Rule B) in 24h',
    applicableLimit: 5000,
  }),
  makeCase({
    caseId: 'CASE-025',
    userId: 'syn_user_susp_25',
    events: [
      ...Array.from({ length: 4 }, (_, j) => ({
        eventId: `u25_pair_${j}`,
        eventType: 'TRANSACTION_COMPLETED',
        timestamp: minsAgo(15 + j * 40),
        counterpartyId: 'syn_colluder_25',
        amount: 4750,
        applicableLimit: 5000,
      })),
      ...Array.from({ length: 5 }, (_, j) => ({
        eventId: `u25_req_${j}`,
        eventType: 'REQUEST_CREATED',
        timestamp: minsAgo(25 + j * 35),
        amount: 4800 + j * 20,
        applicableLimit: 5000,
      })),
    ],
    expectedLabel: 'SUSPICIOUS',
    expectedReason: 'Multi-rule: 4 same-pair exchanges (Rule C) + 5 near-limit requests (Rule D)',
    counterpartySummary: 'syn_colluder_25',
    applicableLimit: 5000,
  })
);

// =====================================================================
// 25 NORMAL CASES (edge cases, boundary values <= 3, diverse peers, etc.)
// =====================================================================

// Cases 26-30: 1-3 cancellations (boundary: 3 must NOT be flagged)
for (let idx = 0; idx < 5; idx++) {
  const i = 26 + idx;
  const count = (idx % 3) + 1; // 1, 2, 3 cancellations
  const userId = `syn_user_norm_${String(i).padStart(2, '0')}`;
  const events = Array.from({ length: count }, (_, j) => ({
    eventId: `${userId}_can_${j + 1}`,
    eventType: 'REQUEST_CANCELLED',
    timestamp: minsAgo(30 + j * 90),
    amount: 500,
    applicableLimit: 5000,
  }));
  cases.push(
    makeCase({
      caseId: `CASE-${String(i).padStart(3, '0')}`,
      userId,
      events,
      expectedLabel: 'NORMAL',
      expectedReason: `Normal: ${count} cancellation(s) in 24h (<= 3 threshold)`,
      amountSummary: '500',
      applicableLimit: 5000,
    })
  );
}

// Cases 31-35: 1-3 disputes (boundary: 3 must NOT be flagged)
for (let idx = 0; idx < 5; idx++) {
  const i = 31 + idx;
  const count = (idx % 3) + 1; // 1, 2, 3 disputes
  const userId = `syn_user_norm_${String(i).padStart(2, '0')}`;
  const events = Array.from({ length: count }, (_, j) => ({
    eventId: `${userId}_disp_${j + 1}`,
    eventType: 'DISPUTE_RAISED',
    timestamp: minsAgo(40 + j * 80),
    counterpartyId: `syn_norm_peer_${i}_${j}`,
  }));
  cases.push(
    makeCase({
      caseId: `CASE-${String(i).padStart(3, '0')}`,
      userId,
      events,
      expectedLabel: 'NORMAL',
      expectedReason: `Normal: ${count} dispute(s) in 24h (<= 3 threshold)`,
      counterpartySummary: events.map((e) => e.counterpartyId).join(';'),
      applicableLimit: 5000,
    })
  );
}

// Cases 36-40: 4-6 exchanges with DIFFERENT counterparties (must NOT trigger Rule C)
for (let idx = 0; idx < 5; idx++) {
  const i = 36 + idx;
  const count = 4 + (idx % 3);
  const userId = `syn_user_norm_${String(i).padStart(2, '0')}`;
  const events = Array.from({ length: count }, (_, j) => ({
    eventId: `${userId}_ex_${j + 1}`,
    eventType: 'TRANSACTION_COMPLETED',
    timestamp: minsAgo(20 + j * 70),
    counterpartyId: `syn_distinct_peer_${i}_${j}`,
    amount: 800,
    applicableLimit: 5000,
  }));
  cases.push(
    makeCase({
      caseId: `CASE-${String(i).padStart(3, '0')}`,
      userId,
      events,
      expectedLabel: 'NORMAL',
      expectedReason: `Normal: ${count} exchanges with distinct counterparties`,
      counterpartySummary: events.map((e) => e.counterpartyId).join(';'),
      amountSummary: '800',
      applicableLimit: 5000,
    })
  );
}

// Cases 41-45: Occasional legitimate near-limit requests (1-4 requests, < 5)
for (let idx = 0; idx < 5; idx++) {
  const i = 41 + idx;
  const count = (idx % 4) + 1; // 1..4 near-limit requests
  const userId = `syn_user_norm_${String(i).padStart(2, '0')}`;
  const events = Array.from({ length: count }, (_, j) => ({
    eventId: `${userId}_req_${j + 1}`,
    eventType: 'REQUEST_CREATED',
    timestamp: minsAgo(25 + j * 120),
    amount: 4600 + j * 50,
    applicableLimit: 5000,
  }));
  cases.push(
    makeCase({
      caseId: `CASE-${String(i).padStart(3, '0')}`,
      userId,
      events,
      expectedLabel: 'NORMAL',
      expectedReason: `Normal: ${count} legitimate near-limit request(s) (< 5 threshold)`,
      amountSummary: events.map((e) => e.amount).join(';'),
      applicableLimit: 5000,
    })
  );
}

// Cases 46-50: Mixed normal activity, out-of-window events (>24h old), and duplicate event IDs
cases.push(
  makeCase({
    caseId: 'CASE-046',
    userId: 'syn_user_norm_46',
    events: [
      { eventId: 'u46_1', eventType: 'REQUEST_CREATED', timestamp: minsAgo(10), amount: 500, applicableLimit: 5000 },
      { eventId: 'u46_2', eventType: 'TRANSACTION_COMPLETED', timestamp: minsAgo(25), counterpartyId: 'peer_a', amount: 500, applicableLimit: 5000 },
      { eventId: 'u46_3', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(180), amount: 300, applicableLimit: 5000 },
    ],
    expectedLabel: 'NORMAL',
    expectedReason: 'Normal mixed campus activity',
    counterpartySummary: 'peer_a',
    amountSummary: '500;300',
    applicableLimit: 5000,
  }),
  makeCase({
    caseId: 'CASE-047',
    userId: 'syn_user_norm_47',
    events: [
      // 3 in window + 3 outside 24h window -> only 3 in window -> NORMAL
      { eventId: 'u47_in_1', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(30), amount: 400, applicableLimit: 5000 },
      { eventId: 'u47_in_2', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(60), amount: 400, applicableLimit: 5000 },
      { eventId: 'u47_in_3', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(90), amount: 400, applicableLimit: 5000 },
      { eventId: 'u47_out_1', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(25 * 60), amount: 400, applicableLimit: 5000 },
      { eventId: 'u47_out_2', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(28 * 60), amount: 400, applicableLimit: 5000 },
    ],
    expectedLabel: 'NORMAL',
    expectedReason: 'Normal: only 3 cancellations within 24h; older events outside rolling window',
    amountSummary: '400',
    applicableLimit: 5000,
  }),
  makeCase({
    caseId: 'CASE-048',
    userId: 'syn_user_norm_48',
    events: [
      // Duplicate eventIds should be deduplicated to 2 cancellations -> NORMAL
      { eventId: 'u48_dup_1', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(15), amount: 500, applicableLimit: 5000 },
      { eventId: 'u48_dup_1', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(15), amount: 500, applicableLimit: 5000 },
      { eventId: 'u48_dup_1', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(15), amount: 500, applicableLimit: 5000 },
      { eventId: 'u48_dup_2', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(45), amount: 500, applicableLimit: 5000 },
    ],
    expectedLabel: 'NORMAL',
    expectedReason: 'Normal: duplicate event IDs deduplicated to 2 unique cancellations',
    amountSummary: '500',
    applicableLimit: 5000,
  }),
  makeCase({
    caseId: 'CASE-049',
    userId: 'syn_user_norm_49',
    events: [
      // 3 same-pair exchanges (below 4 threshold)
      { eventId: 'u49_1', eventType: 'TRANSACTION_COMPLETED', timestamp: minsAgo(30), counterpartyId: 'peer_b', amount: 1000, applicableLimit: 5000 },
      { eventId: 'u49_2', eventType: 'TRANSACTION_COMPLETED', timestamp: minsAgo(90), counterpartyId: 'peer_b', amount: 1000, applicableLimit: 5000 },
      { eventId: 'u49_3', eventType: 'TRANSACTION_COMPLETED', timestamp: minsAgo(150), counterpartyId: 'peer_b', amount: 1000, applicableLimit: 5000 },
    ],
    expectedLabel: 'NORMAL',
    expectedReason: 'Normal: 3 same-pair exchanges (< 4 threshold)',
    counterpartySummary: 'peer_b',
    amountSummary: '1000',
    applicableLimit: 5000,
  }),
  makeCase({
    caseId: 'CASE-050',
    userId: 'syn_user_norm_50',
    events: [
      // 6 requests at 50% of limit (not near-limit)
      ...Array.from({ length: 6 }, (_, j) => ({
        eventId: `u50_${j}`,
        eventType: 'REQUEST_CREATED',
        timestamp: minsAgo(20 + j * 40),
        amount: 2500,
        applicableLimit: 5000,
      })),
    ],
    expectedLabel: 'NORMAL',
    expectedReason: 'Normal: 6 requests at 50% of limit (not near-limit)',
    amountSummary: '2500',
    applicableLimit: 5000,
  })
);

fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
const headers = [
  'case_id',
  'user_id',
  'activity_events',
  'event_timestamps',
  'counterparty_id',
  'transaction_amount',
  'applicable_limit',
  'expected_label',
  'expected_reason',
];
const rows = [
  headers.join(','),
  ...cases.map((c) => headers.map((h) => csvEscape(c[h])).join(',')),
];
fs.writeFileSync(OUTPUT_CSV, rows.join('\n') + '\n', 'utf8');
console.log(`Generated ${cases.length} synthetic cases at ${OUTPUT_CSV}`);
