# ONPay Misuse Detection Evidence & Reproduction Guide

## Contents
- `synthetic_activity_logs.csv`: 50 deterministic labelled synthetic activity cases (25 `SUSPICIOUS`, 25 `NORMAL`).
- `evaluation_report.json`: Full per-case evaluation output, confusion matrix, and metrics.
- `confusion_matrix.json`: TP, FP, TN, FN, Recall, Precision, Specificity, and False Positive Rate.
- `test_results.txt`: Actual automated unit and integration test output.
- `detection_rules.md`: Rule specifications and default thresholds.

## How to Reproduce

1. Regenerate the 50-case synthetic dataset (optional, deterministic):
   ```bash
   node scripts/generate-synthetic-dataset.mjs
   ```
2. Run the 50-case evaluation (strips labels before calling `evaluateUserActivity` and enforces Recall >= 80%):
   ```bash
   npm run evaluate:misuse
   ```
3. Run all automated unit and API integration tests:
   ```bash
   npm test
   ```

## Moderator API Endpoints (Requires Moderator Auth)
- `GET /api/moderator/misuse-flags` — Lists all flagged users, triggered rules, and supporting evidence.
- `POST /api/moderator/misuse-flags/evaluate` — Runs a live 24h scan across active users, or evaluates `{ userId, events, thresholds?, referenceTime? }` in synthetic mode.
- `POST /api/moderator/misuse-flags/:id/review` — Marks a flag as `REVIEWED` or `DISMISSED`.
