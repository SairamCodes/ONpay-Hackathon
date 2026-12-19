import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

// Load .env.local first, then .env as fallback (do not override already-set env vars)
dotenv.config({ path: path.join(rootDir, '.env.local') });
dotenv.config({ path: path.join(rootDir, '.env') });

export const config = {
  port: Number(process.env.PORT ?? 3001),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProd: process.env.NODE_ENV === 'production',
  databaseUrl: (process.env.DATABASE_URL ?? '').trim(),
  mailjetApiKey: (process.env.MAILJET_API_KEY ?? '').trim(),
  mailjetSecretKey: (process.env.MAILJET_SECRET_KEY ?? '').trim(),
  mailjetSenderEmail: (process.env.MAILJET_SENDER_EMAIL ?? '').trim(),
  mailjetSenderName: (process.env.MAILJET_SENDER_NAME ?? 'ONPay Campus Exchange').trim(),
  otpSecret: (process.env.OTP_SECRET ?? process.env.SESSION_SECRET ?? 'onpay-dev-otp-secret').trim(),
  sessionCookieName: 'onpay_session',
  sessionTtlMs: 7 * 24 * 60 * 60 * 1000, // 7 days
  otpTtlSeconds: 600, // 10 minutes
  otpCooldownSeconds: 30,
  otpMaxAttempts: 5,
  frontendOrigin: (process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173').trim(),
};
