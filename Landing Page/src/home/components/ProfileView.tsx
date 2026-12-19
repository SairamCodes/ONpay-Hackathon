import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, Loader2, ShieldCheck, Wallet } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { saveProfileUpiId } from '../services/onpayApi';
import { UserAvatar } from './UserAvatar';

interface ProfileViewProps {
  highlightUpiField?: boolean;
  returnExchangeId?: string | null;
  onReturnToExchange?: () => void;
  onBackHome: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  highlightUpiField = false,
  returnExchangeId = null,
  onReturnToExchange,
  onBackHome,
}) => {
  const { user, setUser } = useAuth();
  const [upiId, setUpiId] = useState(user?.upiId ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = upiId.trim();
    if (!/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(clean)) {
      setError('Please enter a valid UPI ID (for example: name@okicici or student@upi).');
      return;
    }

    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const updated = await saveProfileUpiId(clean);
      setUser(updated);
      setSavedMsg('UPI ID saved to your profile.');
      if (returnExchangeId && onReturnToExchange) {
        onReturnToExchange();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save UPI ID.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto py-4 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#172B4D] dark:text-white">
            Student Profile
          </h1>
          <p className="text-xs text-[#718096] dark:text-slate-400">
            Manage your campus identity and UPI receiving ID for cash-provider exchanges.
          </p>
        </div>
        <button
          type="button"
          onClick={returnExchangeId && onReturnToExchange ? onReturnToExchange : onBackHome}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] text-xs font-semibold text-[#172B4D] dark:text-slate-200 hover:bg-[#EAF2FF] dark:hover:bg-[#182B4D] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {returnExchangeId ? 'Return to Exchange' : 'Back to Home'}
        </button>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-5 space-y-5 shadow-xs">
        <div className="flex items-center gap-3.5">
          <UserAvatar preference={user?.avatarPreference ?? 'male'} size="lg" />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[#172B4D] dark:text-white">
                {user?.fullName ?? 'Student'}
              </h2>
              {user?.verifiedStudent && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <ShieldCheck className="w-3 h-3" />
                  Verified
                </span>
              )}
            </div>
            <p className="text-xs text-[#718096] dark:text-slate-400">{user?.email}</p>
            <p className="text-xs text-[#718096] dark:text-slate-400">{user?.campus}</p>
          </div>
        </div>

        <form
          onSubmit={handleSave}
          className={`rounded-2xl p-4 border space-y-3 transition ${
            highlightUpiField
              ? 'bg-[#EAF2FF]/80 dark:bg-[#182B4D] border-[#2563EB] ring-2 ring-[#2563EB]/25'
              : 'bg-[#F4F8FF] dark:bg-[#0F1B33] border-[#E5EDF8] dark:border-[#1E355E]'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-bold text-[#172B4D] dark:text-white">
            <Wallet className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
            <span>Registered UPI ID (used when you provide physical cash)</span>
          </div>

          <input
            type="text"
            autoFocus={highlightUpiField}
            value={upiId}
            onChange={(e) => {
              setUpiId(e.target.value);
              if (error) setError(null);
            }}
            placeholder="yourname@okicici"
            className="w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#12203B] px-3.5 py-2.5 text-sm text-[#172B4D] dark:text-white placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none"
          />

          {error && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
          )}
          {savedMsg && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              {savedMsg}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save UPI ID
            </button>

            {returnExchangeId && onReturnToExchange && (
              <button
                type="button"
                onClick={onReturnToExchange}
                className="px-4 py-2 rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] text-xs font-semibold text-[#172B4D] dark:text-slate-200 hover:bg-white dark:hover:bg-[#12203B] cursor-pointer"
              >
                Back to Exchange
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
