import crypto from 'node:crypto';
import { config } from '../config/env.js';

export function generateSixDigitOtp() {
  const num = crypto.randomInt(0, 1_000_000);
  return String(num).padStart(6, '0');
}

export function hashOtp(scope, otp) {
  return crypto
    .createHmac('sha256', config.otpSecret)
    .update(`${scope}:${otp}`)
    .digest('hex');
}

export function verifyOtpHash(scope, otp, expectedHash) {
  if (!expectedHash || typeof otp !== 'string') return false;
  const candidate = hashOtp(scope, otp);
  const a = Buffer.from(candidate, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}
