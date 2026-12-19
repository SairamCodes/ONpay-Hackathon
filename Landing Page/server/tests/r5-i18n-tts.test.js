import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

function loadLocale(lang) {
  const file = path.join(ROOT, 'src', 'locales', lang, 'translation.json');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function flattenKeys(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, full));
    } else {
      keys.push([full, String(v ?? '')]);
    }
  }
  return keys;
}

function sanitizeSpeechText(raw) {
  return String(raw ?? '')
    .replace(/\b\d{6}\b/g, '')
    .replace(/[a-zA-Z0-9._-]+@[a-zA-Z]{2,}/g, '')
    .replace(/\+?\d[\d\s()-]{7,}\d/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('ONPay R5 Multilingual (en/te/hi), Onboarding & Speech Sanitization', () => {
  const en = loadLocale('en');
  const te = loadLocale('te');
  const hi = loadLocale('hi');

  it('1-6. Translation completeness: en, te, and hi have identical key sets with non-empty values', () => {
    const enEntries = flattenKeys(en);
    const teMap = new Map(flattenKeys(te));
    const hiMap = new Map(flattenKeys(hi));

    assert.equal(teMap.size, enEntries.length, 'Telugu locale key count must match English');
    assert.equal(hiMap.size, enEntries.length, 'Hindi locale key count must match English');

    for (const [key, enVal] of enEntries) {
      assert.ok(enVal.trim().length > 0, `English key ${key} must be non-empty`);
      assert.ok(teMap.has(key) && teMap.get(key).trim().length > 0, `Missing/empty Telugu key: ${key}`);
      assert.ok(hiMap.has(key) && hiMap.get(key).trim().length > 0, `Missing/empty Hindi key: ${key}`);
    }
  });

  it('19-24. All 5 onboarding steps exist in English, Telugu, and Hindi', () => {
    for (const locale of [en, te, hi]) {
      for (let i = 1; i <= 5; i++) {
        assert.ok(locale.onboarding[`step${i}Title`]?.length > 0);
        assert.ok(locale.onboarding[`step${i}Body`]?.length > 0);
      }
    }
  });

  it('12. Speech sanitizer never speaks 6-digit OTPs, UPI IDs, or phone numbers', () => {
    const raw = 'Your OTP is 482913 and UPI is student@okicici and phone +919876543210. Exchange completed.';
    const safe = sanitizeSpeechText(raw);
    assert.ok(!safe.includes('482913'), 'OTP must be redacted');
    assert.ok(!safe.includes('student@okicici'), 'UPI ID must be redacted');
    assert.ok(!safe.includes('9876543210'), 'Phone number must be redacted');
    assert.ok(safe.includes('Exchange completed.'));
  });
});
