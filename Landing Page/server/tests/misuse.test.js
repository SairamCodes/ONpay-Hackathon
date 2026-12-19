import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  evaluateUserActivity,
  RULE_CODES,
} from '../services/misuseDetectionService.js';

const REF_TIME = '2026-12-19T12:00:00.000Z';
const REF_MS = Date.parse(REF_TIME);
const minsAgo = (m) => new Date(REF_MS - m * 60_000).toISOString();

describe('ONPay Rule-Based Misuse Detection Engine', () => {
  it('1. Exactly 3 cancellations in 24h is NOT flagged', () => {
    const events = [1, 2, 3].map((i) => ({
      eventId: `can_${i}`,
      eventType: 'REQUEST_CANCELLED',
      timestamp: minsAgo(i * 30),
    }));
    const res = evaluateUserActivity('u_1', events, { referenceTime: REF_TIME });
    assert.equal(res.suspicious, false);
    assert.deepEqual(res.triggeredRules, []);
  });

  it('2. 4 cancellations in 24h IS flagged by EXCESSIVE_CANCELLATIONS', () => {
    const events = [1, 2, 3, 4].map((i) => ({
      eventId: `can_${i}`,
      eventType: 'TRANSACTION_CANCELLED',
      timestamp: minsAgo(i * 30),
    }));
    const res = evaluateUserActivity('u_2', events, { referenceTime: REF_TIME });
    assert.equal(res.suspicious, true);
    assert.ok(res.triggeredRules.includes(RULE_CODES.EXCESSIVE_CANCELLATIONS));
    assert.equal(res.triggeringEventCount, 4);
  });

  it('3. Exactly 3 disputes in 24h is NOT flagged', () => {
    const events = [1, 2, 3].map((i) => ({
      eventId: `disp_${i}`,
      eventType: 'DISPUTE_RAISED',
      timestamp: minsAgo(i * 40),
    }));
    const res = evaluateUserActivity('u_3', events, { referenceTime: REF_TIME });
    assert.equal(res.suspicious, false);
    assert.deepEqual(res.triggeredRules, []);
  });

  it('4. 4 disputes in 24h IS flagged by EXCESSIVE_DISPUTES', () => {
    const events = [1, 2, 3, 4].map((i) => ({
      eventId: `disp_${i}`,
      eventType: 'DISPUTE_RAISED',
      timestamp: minsAgo(i * 40),
    }));
    const res = evaluateUserActivity('u_4', events, { referenceTime: REF_TIME });
    assert.equal(res.suspicious, true);
    assert.ok(res.triggeredRules.includes(RULE_CODES.EXCESSIVE_DISPUTES));
    assert.equal(res.riskLevel, 'HIGH');
  });

  it('5. Repeated exchanges (>= 4) between the same pair IS flagged', () => {
    const events = [1, 2, 3, 4].map((i) => ({
      eventId: `ex_${i}`,
      eventType: 'TRANSACTION_COMPLETED',
      timestamp: minsAgo(i * 45),
      counterpartyId: 'peer_same',
      amount: 1000,
    }));
    const res = evaluateUserActivity('u_5', events, { referenceTime: REF_TIME });
    assert.equal(res.suspicious, true);
    assert.ok(res.triggeredRules.includes(RULE_CODES.REPEATED_SAME_PAIR));
    assert.equal(res.ruleDetails[0].counterparties[0].counterpartyId, 'peer_same');
  });

  it('6. Exchanges (>= 4) between DIFFERENT pairs is NOT flagged by same-pair rule', () => {
    const events = [1, 2, 3, 4, 5].map((i) => ({
      eventId: `ex_diff_${i}`,
      eventType: 'TRANSACTION_COMPLETED',
      timestamp: minsAgo(i * 45),
      counterpartyId: `peer_${i}`,
      amount: 1000,
    }));
    const res = evaluateUserActivity('u_6', events, { referenceTime: REF_TIME });
    assert.equal(res.suspicious, false);
    assert.ok(!res.triggeredRules.includes(RULE_CODES.REPEATED_SAME_PAIR));
  });

  it('7. Repeated near-limit requests (>= 5 at 90%-99.99% of applicable limit) IS flagged', () => {
    const events = [1, 2, 3, 4, 5].map((i) => ({
      eventId: `req_nl_${i}`,
      eventType: 'REQUEST_CREATED',
      timestamp: minsAgo(i * 20),
      amount: 1850, // 92.5% of custom limit 2000
      applicableLimit: 2000,
    }));
    const res = evaluateUserActivity('u_7', events, { referenceTime: REF_TIME });
    assert.equal(res.suspicious, true);
    assert.ok(res.triggeredRules.includes(RULE_CODES.NEAR_LIMIT_MANIPULATION));
  });

  it('8. Occasional legitimate near-limit requests (< 5) is NOT flagged', () => {
    const events = [1, 2, 3].map((i) => ({
      eventId: `req_ok_${i}`,
      eventType: 'REQUEST_CREATED',
      timestamp: minsAgo(i * 120),
      amount: 4700,
      applicableLimit: 5000,
    }));
    const res = evaluateUserActivity('u_8', events, { referenceTime: REF_TIME });
    assert.equal(res.suspicious, false);
  });

  it('9. Multiple triggered rules for one user are all captured with HIGH risk', () => {
    const events = [
      ...[1, 2, 3, 4].map((i) => ({
        eventId: `m_can_${i}`,
        eventType: 'REQUEST_CANCELLED',
        timestamp: minsAgo(i * 20),
      })),
      ...[1, 2, 3, 4].map((i) => ({
        eventId: `m_disp_${i}`,
        eventType: 'DISPUTE_RAISED',
        timestamp: minsAgo(i * 25),
      })),
    ];
    const res = evaluateUserActivity('u_9', events, { referenceTime: REF_TIME });
    assert.equal(res.suspicious, true);
    assert.equal(res.riskLevel, 'HIGH');
    assert.ok(res.triggeredRules.includes(RULE_CODES.EXCESSIVE_CANCELLATIONS));
    assert.ok(res.triggeredRules.includes(RULE_CODES.EXCESSIVE_DISPUTES));
  });

  it('10. Events outside the rolling 24-hour window are excluded', () => {
    const events = [
      { eventId: 'in_1', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(10) },
      { eventId: 'in_2', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(20) },
      { eventId: 'in_3', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(30) },
      { eventId: 'out_1', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(24 * 60 + 5) },
      { eventId: 'out_2', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(30 * 60) },
    ];
    const res = evaluateUserActivity('u_10', events, { referenceTime: REF_TIME });
    assert.equal(res.suspicious, false);
  });

  it('11. Duplicate event IDs are deduplicated and do not inflate counts', () => {
    const events = [
      { eventId: 'dup_1', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(10) },
      { eventId: 'dup_1', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(10) },
      { eventId: 'dup_1', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(10) },
      { eventId: 'dup_2', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(20) },
      { eventId: 'dup_3', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(30) },
    ];
    const res = evaluateUserActivity('u_11', events, { referenceTime: REF_TIME });
    assert.equal(res.suspicious, false);
  });

  it('12. Normal mixed activity is not flagged and deterministic for identical inputs', () => {
    const events = [
      { eventId: 'n_1', eventType: 'REQUEST_CREATED', timestamp: minsAgo(15), amount: 500, applicableLimit: 5000 },
      { eventId: 'n_2', eventType: 'TRANSACTION_COMPLETED', timestamp: minsAgo(30), counterpartyId: 'p_1', amount: 500 },
      { eventId: 'n_3', eventType: 'REQUEST_CANCELLED', timestamp: minsAgo(90), amount: 300 },
      { eventId: 'n_4', eventType: 'DISPUTE_RAISED', timestamp: minsAgo(120) },
    ];
    const resA = evaluateUserActivity('u_12', events, { referenceTime: REF_TIME });
    const resB = evaluateUserActivity('u_12', events, { referenceTime: REF_TIME });
    assert.equal(resA.suspicious, false);
    assert.equal(resA.riskLevel, 'NONE');
    assert.deepEqual(resA, resB);
  });
});
