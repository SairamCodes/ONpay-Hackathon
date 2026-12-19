const ACTIVE_CONTACT_STATUSES = new Set([
  'ACCEPTED',
  'UPI_SENT',
  'CASH_HANDED_OVER',
  'ACTIVE',
]);

export function canRevealCounterpartyContact(txStatus) {
  return ACTIVE_CONTACT_STATUSES.has(String(txStatus || '').toUpperCase());
}

export function maskPhoneNumber(phone) {
  if (!phone || typeof phone !== 'string') return null;
  const clean = phone.trim();
  if (clean.length <= 4) return '****';
  const last4 = clean.slice(-4);
  const prefix = clean.startsWith('+') ? clean.slice(0, 3) : '';
  const maskedLen = Math.max(4, clean.length - prefix.length - 4);
  return `${prefix}${'*'.repeat(maskedLen)}${last4}`;
}

export function maskUpiId(upiId) {
  if (!upiId || typeof upiId !== 'string') return null;
  const clean = upiId.trim();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return '***';
  const handle = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx);
  const visible = handle.length <= 2 ? handle.slice(0, 1) : handle.slice(0, 2);
  return `${visible}***${domain}`;
}

const SENSITIVE_KEYS = new Set([
  'password',
  'otp',
  'myotp',
  'otp_hash',
  'otphash',
  'token',
  'session',
  'sessionid',
  'phone',
  'phonenumber',
  'phone_number',
  'upi',
  'upiid',
  'upi_id',
  'testupiid',
  'testupiuri',
  'upiuri',
]);

export function redactSensitive(input) {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) return input.map(redactSensitive);
  if (typeof input !== 'object') return input;

  const out = {};
  for (const [k, v] of Object.entries(input)) {
    const lower = k.toLowerCase();
    if (SENSITIVE_KEYS.has(lower)) {
      if (lower.includes('phone') && typeof v === 'string') {
        out[k] = maskPhoneNumber(v);
      } else if (lower.includes('upi') && typeof v === 'string') {
        out[k] = maskUpiId(v);
      } else {
        out[k] = '[REDACTED]';
      }
    } else if (v && typeof v === 'object') {
      out[k] = redactSensitive(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}
