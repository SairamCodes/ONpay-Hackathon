import { config } from '../config/env.js';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^(?:\+?[1-9]\d{7,14}|[6-9]\d{9})$/;
export const UPI_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const USER_ID_RE = /^[a-zA-Z0-9_-]{3,80}$/;
export const VALID_ROLES = new Set(['STUDENT', 'ADMIN']);

export function validateEmail(raw) {
  const email = String(raw ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  return { valid: true, value: email };
}

export function isAllowedCollegeEmail(email, allowlist = config.allowedCollegeDomains) {
  const normalized = String(email ?? '').trim().toLowerCase();
  const domain = normalized.split('@')[1] ?? '';
  if (!domain) return false;
  if (
    !config.isProd &&
    (config.isTestOtpEnabled || config.nodeEnv === 'test') &&
    domain === 'onpay.test'
  ) {
    return true;
  }
  return allowlist.some((allowed) => domain === allowed || domain.endsWith(`.${allowed}`));
}

export function validatePhoneNumber(raw) {
  const phone = String(raw ?? '').replace(/[\s()-]/g, '').trim();
  if (!PHONE_RE.test(phone)) {
    return {
      valid: false,
      error: 'Please enter a valid 10-digit mobile number or E.164 phone number.',
    };
  }
  return { valid: true, value: phone };
}

export function validateUpiId(raw) {
  const upi = String(raw ?? '').trim();
  if (!UPI_RE.test(upi)) {
    return {
      valid: false,
      error: 'Please enter a valid UPI ID (for example: name@okicici or student@upi).',
    };
  }
  return { valid: true, value: upi };
}

export function validateUuid(raw, fieldName = 'id') {
  const val = String(raw ?? '').trim();
  if (!UUID_RE.test(val)) {
    return { valid: false, error: `Invalid ${fieldName} format.` };
  }
  return { valid: true, value: val };
}

export function validateUserId(raw) {
  const val = String(raw ?? '').trim();
  if (!USER_ID_RE.test(val)) {
    return { valid: false, error: 'Invalid user ID format.' };
  }
  return { valid: true, value: val };
}

export function validateAmount(raw, min = 100, max = 5000) {
  const num = Math.round(Number(raw));
  if (!Number.isFinite(num) || num < min || num > max) {
    return { valid: false, error: `Amount must be between ₹${min} and ₹${max}.` };
  }
  return { valid: true, value: num };
}

export function validateDisputeReason(raw) {
  const reason = String(raw ?? '').trim();
  if (reason.length < 5 || reason.length > 500) {
    return { valid: false, error: 'Dispute reason must be between 5 and 500 characters.' };
  }
  return { valid: true, value: reason };
}

export function validateRole(raw) {
  const role = String(raw ?? '').trim().toUpperCase();
  if (!VALID_ROLES.has(role)) {
    return { valid: false, error: 'Role must be STUDENT or ADMIN.' };
  }
  return { valid: true, value: role };
}

export function pickAllowedFields(body, allowedKeys) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
  const result = {};
  for (const key of allowedKeys) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      result[key] = body[key];
    }
  }
  return result;
}
