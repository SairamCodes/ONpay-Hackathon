import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Loader2, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from '../components/BrandLogo';
import type { AppRoute } from '../components/Navbar';
import { useAuth } from '../home/contexts/AuthContext';
import { requestEmailOtp, verifyEmailOtp } from '../home/services/onpayApi';

type LoginStep = 'email' | 'otp';

export function LoginPage({ onNavigate }: { onNavigate: (r: AppRoute) => void }) {
  const { setUser } = useAuth();
  const { t } = useTranslation();

  const [step, setStep] = useState<LoginStep>('email');
  const [email, setEmail] = useState('');
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const res = await requestEmailOtp(trimmed);
      setSubmittedEmail(trimmed);
      setOtp('');
      setStep('otp');
      setCooldown(res.cooldownSeconds ?? 30);
      setSuccessMessage(res.message || 'Verification code sent to your email.');
    } catch (err: unknown) {
      const eWithRetry = err as Error & { retryAfterSeconds?: number };
      if (typeof eWithRetry.retryAfterSeconds === 'number') {
        setCooldown(eWithRetry.retryAfterSeconds);
      }
      setError(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0 || loading || !submittedEmail) return;
    setLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const res = await requestEmailOtp(submittedEmail);
      setCooldown(res.cooldownSeconds ?? 30);
      setSuccessMessage('A new verification code has been sent.');
    } catch (err: unknown) {
      const eWithRetry = err as Error & { retryAfterSeconds?: number };
      if (typeof eWithRetry.retryAfterSeconds === 'number') {
        setCooldown(eWithRetry.retryAfterSeconds);
      }
      setError(err instanceof Error ? err.message : 'Failed to resend verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = otp.replace(/\D/g, '').slice(0, 6);
    if (cleanOtp.length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const authenticatedUser = await verifyEmailOtp(submittedEmail, cleanOtp);
      setUser(authenticatedUser);
      onNavigate('/home');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleChangeEmail = () => {
    setStep('email');
    setOtp('');
    setError(null);
    setSuccessMessage(null);
  };

  return (
    <section className="hero-grid-bg relative flex min-h-screen items-center justify-center bg-gradient-to-b from-[#F4F8FF] via-[#EAF2FF] to-[#FFFFFF] dark:from-[#02040A] dark:via-[#071336] dark:to-[#03091B] px-5 pt-20 pb-10 text-[#172B4D] dark:text-white transition-colors duration-300">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_40%,rgba(37,99,235,0.12),transparent_70%)]"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-[#DCEBFF] dark:border-[#60A5FA]/25 bg-white/95 dark:bg-[#0A1A44]/85 p-7 sm:p-9 shadow-[0_20px_50px_-12px_rgba(23,43,77,0.14)] dark:shadow-[0_0_60px_rgba(37,99,235,0.22)] backdrop-blur-xl">
        <div className="flex justify-center">
          <BrandLogo size={36} />
        </div>

        {step === 'email' ? (
          <form onSubmit={handleRequestOtp} className="mt-6" noValidate>
            <h1 className="font-display text-center text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172B4D] dark:text-white">
              {t('auth.welcomeTitle')}
            </h1>
            <p className="mt-2 text-center text-sm text-[#475569] dark:text-slate-300">
              {t('auth.welcomeSubtitle')}
            </p>

            <div className="mt-6">
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-300 mb-2"
              >
                {t('auth.emailLabel')}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#718096] dark:text-slate-400" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  autoFocus
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="you@campus.edu"
                  className="w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#071336] pl-10 pr-4 py-3 text-sm text-[#172B4D] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-slate-500 focus:border-[#2563EB] dark:focus:border-[#60A5FA] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 transition"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-6 inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-full border border-white/15 bg-gradient-to-b from-[#3B82F6] to-[#2563EB] px-6 text-sm font-semibold text-white shadow-[0_4px_16px_rgba(37,99,235,0.35)] transition hover:from-[#60A5FA] hover:to-[#2563EB] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{t('auth.sendingOtp')}</span>
                </>
              ) : (
                <span>{t('auth.sendOtp')}</span>
              )}
            </button>

            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-slate-300 hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t('common.backToHome')}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="mt-6" noValidate>
            <h1 className="font-display text-center text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172B4D] dark:text-white">
              {t('auth.verifyTitle')}
            </h1>
            <p className="mt-2 text-center text-sm text-[#475569] dark:text-slate-300">
              {t('auth.verifySubtitle')}{' '}
              <span className="font-semibold text-[#172B4D] dark:text-white break-all">
                {submittedEmail}
              </span>
            </p>

            {successMessage && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{successMessage}</span>
              </div>
            )}

            <div className="mt-5">
              <label
                htmlFor="login-otp"
                className="block text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-300 mb-2"
              >
                6-digit verification code
              </label>
              <div className="relative">
                <ShieldCheck className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#718096] dark:text-slate-400" />
                <input
                  id="login-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  value={otp}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setOtp(digits);
                    if (error) setError(null);
                  }}
                  placeholder="000000"
                  className="tabular-nums w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#071336] pl-10 pr-4 py-3 text-center text-lg font-bold tracking-[0.45em] text-[#172B4D] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-slate-500 placeholder:tracking-[0.45em] focus:border-[#2563EB] dark:focus:border-[#60A5FA] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 transition"
                />
              </div>
              <p className="mt-2 text-xs text-[#64748B] dark:text-slate-400">
                Didn&apos;t receive the OTP? Check your Spam or Junk folder.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || otp.length !== 6}
              className="mt-6 inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-full border border-white/15 bg-gradient-to-b from-[#3B82F6] to-[#2563EB] px-6 text-sm font-semibold text-white shadow-[0_4px_16px_rgba(37,99,235,0.35)] transition hover:from-[#60A5FA] hover:to-[#2563EB] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{t('auth.verifying')}</span>
                </>
              ) : (
                <span>{t('auth.verifyContinue')}</span>
              )}
            </button>

            <div className="mt-5 flex items-center justify-between gap-3 text-xs">
              <button
                type="button"
                onClick={handleChangeEmail}
                disabled={loading}
                className="inline-flex items-center gap-1.5 font-semibold text-[#475569] dark:text-slate-300 hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition disabled:opacity-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t('auth.changeEmail')}
              </button>

              <button
                type="button"
                onClick={handleResendOtp}
                disabled={cooldown > 0 || loading}
                className="inline-flex items-center gap-1.5 font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline disabled:text-[#94A3B8] dark:disabled:text-slate-500 disabled:no-underline disabled:cursor-not-allowed transition"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {cooldown > 0 ? t('auth.resendIn', { seconds: cooldown }) : t('auth.resendOtp')}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
