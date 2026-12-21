import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

// Load .env.local first, then .env as fallback (do not override already-set env vars)
dotenv.config({ path: path.join(rootDir, '.env.local') });
dotenv.config({ path: path.join(rootDir, '.env') });

export const DEV_TEST_ACCOUNTS = Object.freeze([
  {
    email: 'student@onpay.test',
    firstName: 'ONPay',
    lastName: 'Test Student',
    fullName: 'ONPay Test Student',
    role: 'STUDENT',
  },
  {
    email: 'moderator@onpay.test',
    firstName: 'ONPay',
    lastName: 'Test Moderator',
    fullName: 'ONPay Test Moderator',
    role: 'CAMPUS_MODERATOR',
  },
  {
    email: 'admin@onpay.test',
    firstName: 'ONPay',
    lastName: 'Test Admin',
    fullName: 'ONPay Test Admin',
    role: 'ADMIN',
  },
]);

export const DEV_TEST_EMAILS = new Set(DEV_TEST_ACCOUNTS.map((a) => a.email));

const nodeEnv = process.env.NODE_ENV ?? 'development';
const enableTestOtp = process.env.ENABLE_TEST_OTP === 'true';

const rawFrontendOrigin = (process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173').trim();
const frontendOrigins = rawFrontendOrigin
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const rawOtpSecret = (process.env.OTP_SECRET ?? process.env.SESSION_SECRET ?? '').trim();
if (nodeEnv === 'production' && !rawOtpSecret) {
  console.warn(
    '[ONPay Security] OTP_SECRET is not set in production. Configure a strong random OTP_SECRET environment variable.'
  );
}

export const config = {
  port: Number(process.env.PORT ?? 3001),
  nodeEnv,
  isProd: nodeEnv === 'production',
  enableTestOtp,
  isTestOtpEnabled: nodeEnv === 'development' && enableTestOtp,
  testOtpCode: '123456',
  databaseUrl: (process.env.DATABASE_URL ?? '').trim(),
  mailjetApiKey: (process.env.MAILJET_API_KEY ?? '').trim(),
  mailjetSecretKey: (process.env.MAILJET_SECRET_KEY ?? '').trim(),
  mailjetSenderEmail: (process.env.MAILJET_SENDER_EMAIL ?? '').trim(),
  mailjetSenderName: (process.env.MAILJET_SENDER_NAME ?? 'ONPay Campus Exchange').trim(),
  otpSecret: rawOtpSecret || 'onpay-dev-otp-secret',
  sessionCookieName: 'onpay_session',
  sessionTtlMs: 7 * 24 * 60 * 60 * 1000, // 7 days
  otpTtlSeconds: 600, // 10 minutes
  otpCooldownSeconds: 30,
  otpMaxAttempts: 5,
  frontendOrigin: frontendOrigins[0] ?? 'http://localhost:5173',
  frontendOrigins,
  allowedCollegeDomains: (
    process.env.ALLOWED_COLLEGE_EMAIL_DOMAINS ?? 'campus.edu,university.edu,edu.in,ac.in'
  )
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean),
  rateLimits: {
    otpRequestMax: Number(process.env.RL_OTP_REQUEST_MAX ?? 5),
    otpRequestWindowMs: Number(process.env.RL_OTP_REQUEST_WINDOW_MS ?? 15 * 60 * 1000),
    otpVerifyMax: Number(process.env.RL_OTP_VERIFY_MAX ?? 10),
    otpVerifyWindowMs: Number(process.env.RL_OTP_VERIFY_WINDOW_MS ?? 15 * 60 * 1000),
    requestCreateMax: Number(process.env.RL_REQUEST_CREATE_MAX ?? 10),
    requestCreateWindowMs: Number(process.env.RL_REQUEST_CREATE_WINDOW_MS ?? 15 * 60 * 1000),
    matchAcceptMax: Number(process.env.RL_MATCH_ACCEPT_MAX ?? 15),
    matchAcceptWindowMs: Number(process.env.RL_MATCH_ACCEPT_WINDOW_MS ?? 15 * 60 * 1000),
    disputeCreateMax: Number(process.env.RL_DISPUTE_CREATE_MAX ?? 5),
    disputeCreateWindowMs: Number(process.env.RL_DISPUTE_CREATE_WINDOW_MS ?? 15 * 60 * 1000),
    moderatorActionMax: Number(process.env.RL_MODERATOR_ACTION_MAX ?? 30),
    moderatorActionWindowMs: Number(process.env.RL_MODERATOR_ACTION_WINDOW_MS ?? 5 * 60 * 1000),
    chatPeerOpenMax: Number(process.env.RL_CHAT_OPEN_MAX ?? 20),
    chatPeerOpenWindowMs: Number(process.env.RL_CHAT_OPEN_WINDOW_MS ?? 15 * 60 * 1000),
    chatMessageMax: Number(process.env.RL_CHAT_MESSAGE_MAX ?? 60),
    chatMessageWindowMs: Number(process.env.RL_CHAT_MESSAGE_WINDOW_MS ?? 5 * 60 * 1000),
  },
};
