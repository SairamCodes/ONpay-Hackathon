import React, { useState } from 'react';
import { ArrowLeft, KeyRound, Loader2, Lock, Mail } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from '../components/BrandLogo';
import type { AppRoute } from '../components/Navbar';
import { useAuth } from '../home/contexts/AuthContext';
import { loginAdmin } from '../home/services/onpayApi';

export function AdminLoginPage({ onNavigate }: { onNavigate: (r: AppRoute) => void }) {
  const { setUser } = useAuth();
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid administrator email address.');
      return;
    }
    if (password.length < 6) {
      setError('Please enter your administrator password.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const adminUser = await loginAdmin(cleanEmail, password);
      setUser(adminUser);
      onNavigate('/admin/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="hero-grid-bg relative flex min-h-screen items-center justify-center bg-gradient-to-b from-[#F4F8FF] via-[#EAF2FF] to-[#FFFFFF] dark:from-[#02040A] dark:via-[#071336] dark:to-[#03091B] px-5 pt-20 pb-10 text-[#172B4D] dark:text-white transition-colors duration-300">
      <div className="relative z-10 w-full max-w-md rounded-3xl border border-[#DCEBFF] dark:border-[#60A5FA]/25 bg-white/95 dark:bg-[#0A1A44]/90 p-7 sm:p-9 shadow-[0_20px_50px_-12px_rgba(23,43,77,0.14)] backdrop-blur-xl">
        <div className="flex flex-col items-center gap-3">
          <BrandLogo size={34} />
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 text-white dark:bg-slate-800 text-[11px] font-bold">
            <Lock className="w-3.5 h-3.5" />
            ONPay Administrator Portal
          </span>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <div className="text-center">
            <h1 className="font-display text-2xl font-extrabold tracking-tight">
              {t('admin.loginTitle')}
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-[#475569] dark:text-slate-300">
              {t('admin.loginSubtitle')}
            </p>
          </div>

          <div>
            <label
              htmlFor="admin-email"
              className="block text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-300 mb-1.5"
            >
              Admin Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#718096]" />
              <input
                id="admin-email"
                type="email"
                autoComplete="email"
                autoFocus
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="admin@onpay.test"
                className="w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#071336] pl-10 pr-4 py-3 text-sm text-[#172B4D] dark:text-white focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="block text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-300 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#718096]" />
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Enter administrator password"
                className="w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#071336] pl-10 pr-4 py-3 text-sm text-[#172B4D] dark:text-white focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-full border border-white/15 bg-gradient-to-b from-[#1E293B] to-[#0F172A] px-6 text-sm font-semibold text-white shadow-lg transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Authenticating...</span>
              </>
            ) : (
              <span>Sign In to Admin Portal</span>
            )}
          </button>

          <div className="pt-2 text-center">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-slate-300 hover:text-[#2563EB] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to ONPay
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
