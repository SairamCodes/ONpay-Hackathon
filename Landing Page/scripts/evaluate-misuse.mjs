import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateUserActivity } from '../server/services/misuseDetectionService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const EVIDENCE_DIR = path.join(ROOT, 'misuse_detection_evidence');
const INPUT_CSV = path.join(EVIDENCE_DIR, 'synthetic_activity_logs.csv');
const REPORT_JSON = path.join(EVIDENCE_DIR, 'evaluation_report.json');
const MATRIX_JSON = path.join(EVIDENCE_DIR, 'confusion_matrix.json');

const REFERENCE_TIME = '2026-12-19T12:00:00.000Z';

function parseCsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

function loadDataset(csvPath) {
  const raw = fs.readFileSync(csvPath, 'utf8').trim();
  const lines = raw.split(/\r?\n/);
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx] ?? '';
    });
    return obj;
  });
}

const rows = loadDataset(INPUT_CSV);

let tp = 0;
let fp = 0;
let tn = 0;
let fn = 0;

const perCaseResults = [];
const ruleCoverage = {};

for (const row of rows) {
  // Strip expected_label and expected_reason before passing to the detection engine
  const unlabelledInput = {
    userId: row.user_id,
    events: JSON.parse(row.activity_events),
  };

  const result = evaluateUserActivity(unlabelledInput.userId, unlabelledInput.events, {
    referenceTime: REFERENCE_TIME,
  });

  const predicted = result.suspicious ? 'SUSPICIOUS' : 'NORMAL';
  const expected = row.expected_label;

  let outcome;
  if (expected === 'SUSPICIOUS' && predicted === 'SUSPICIOUS') {
    tp++;
    outcome = 'TP';
  } else if (expected === 'NORMAL' && predicted === 'SUSPICIOUS') {
    fp++;
    outcome = 'FP';
  } else if (expected === 'NORMAL' && predicted === 'NORMAL') {
    tn++;
    outcome = 'TN';
  } else {
    fn++;
    outcome = 'FN';
  }

  for (const r of result.triggeredRules) {
    ruleCoverage[r] = (ruleCoverage[r] ?? 0) + 1;
  }

  perCaseResults.push({
    caseId: row.case_id,
    userId: row.user_id,
    expectedLabel: expected,
    predictedLabel: predicted,
    outcome,
    triggeredRules: result.triggeredRules,
    triggeringEventCount: result.triggeringEventCount,
    riskLevel: result.riskLevel,
    explanation: result.explanation,
  });
}

const recall = tp + fn > 0 ? Number(((tp / (tp + fn)) * 100).toFixed(2)) : 0;
const precision = tp + fp > 0 ? Number(((tp / (tp + fp)) * 100).toFixed(2)) : 0;
const specificity = tn + fp > 0 ? Number(((tn / (tn + fp)) * 100).toFixed(2)) : 0;
const falsePositiveRate = fp + tn > 0 ? Number(((fp / (fp + tn)) * 100).toFixed(2)) : 0;

const confusionMatrix = {
  totalCases: rows.length,
  actualSuspicious: tp + fn,
  actualNormal: tn + fp,
  matrix: {
    truePositive: tp,
    falsePositive: fp,
    trueNegative: tn,
    falseNegative: fn,
  },
  metrics: {
    recallPercent: recall,
    precisionPercent: precision,
    specificityPercent: specificity,
    falsePositiveRatePercent: falsePositiveRate,
  },
  evaluatedAt: new Date().toISOString(),
};

const evaluationReport = {
  datasetPath: 'misuse_detection_evidence/synthetic_activity_logs.csv',
  referenceTime: REFERENCE_TIME,
  totalCases: rows.length,
  acceptanceThresholdRecallPercent: 80,
  meetsAcceptanceCriteria: rows.length === 50 && recall >= 80,
  confusionMatrix: confusionMatrix.matrix,
  metrics: confusionMatrix.metrics,
  ruleCoverage,
  cases: perCaseResults,
};

fs.writeFileSync(MATRIX_JSON, JSON.stringify(confusionMatrix, null, 2) + '\n', 'utf8');
fs.writeFileSync(REPORT_JSON, JSON.stringify(evaluationReport, null, 2) + '\n', 'utf8');

console.log('=== ONPay Rule-Based Misuse Detection Evaluation ===');
console.log(`Total Cases : ${rows.length}`);
console.log(`TP: ${tp} | FP: ${fp} | TN: ${tn} | FN: ${fn}`);
console.log(`Recall      : ${recall}% (Required >= 80%)`);
console.log(`Precision   : ${precision}%`);
console.log(`Specificity : ${specificity}%`);
console.log(`FPR         : ${falsePositiveRate}%`);
console.log('Rule Coverage:', ruleCoverage);

if (rows.length !== 50 || recall < 80) {
  console.error('FAILED acceptance criteria!');
  process.exit(1);
}
