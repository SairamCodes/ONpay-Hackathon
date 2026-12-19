# ONPay Rule-Based Misuse Detection Rules

All rules operate over a **rolling 24-hour window** (`[referenceTime - 24h, referenceTime]`), deduplicate events by `eventId`, and flag users for **moderator review** without automatically banning accounts or blocking funds.

## Rules & Configurable Defaults

| Rule Code | Name | Default Threshold | Window | Severity |
| --- | --- | --- | --- | --- |
| `EXCESSIVE_CANCELLATIONS` | Rule A – Excessive cancellations | `> 3` unique cancellation events (`>= 4`) | 24h | `MEDIUM` (or `HIGH` if multi-rule) |
| `EXCESSIVE_DISPUTES` | Rule B – Excessive disputes | `> 3` unique dispute events (`>= 4`) | 24h | `HIGH` |
| `REPEATED_SAME_PAIR` | Rule C – Repeated same-pair exchanges | `>= 4` unique exchanges with same `counterpartyId` | 24h | `HIGH` |
| `NEAR_LIMIT_MANIPULATION` | Rule D – Near-limit request manipulation | `>= 5` unique requests at `90%–99.99%` of `applicableLimit` | 24h | `MEDIUM` (or `HIGH` if multi-rule) |

## Structured Output Shape

```json
{
  "userId": "usr_123",
  "suspicious": true,
  "triggeredRules": ["EXCESSIVE_CANCELLATIONS"],
  "triggeringEventCount": 4,
  "relevantTimestamps": ["2026-12-19T10:00:00.000Z"],
  "riskLevel": "MEDIUM",
  "explanation": "4 cancellations within 24h (limit: 3).",
  "ruleDetails": [...]
}
```
