import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { revealOwnUpiId, updateStudentProfile } from '../services/onpayApi';
import { UserAvatar } from './UserAvatar';

interface ProfileViewProps {
  highlightUpiField?: boolean;
  returnExchangeId?: string | null;
  onReplayTutorial?: () => void;
  onReturnToExchange?: () => void;
  onBackHome: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  highlightUpiField = false,
  returnExchangeId = null,
  onReplayTutorial,
  onReturnToExchange,
  onBackHome,
}) => {
  const { user, setUser } = useAuth();
  const { t } = useTranslation();

  const [isEditing, setIsEditing] = useState(highlightUpiField);
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [upiId, setUpiId] = useState(user?.upiId ?? '');
  const [revealedUpi, setRevealedUpi] = useState<string | null>(null);
  const [revealingUpi, setRevealingUpi] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleToggleRevealUpi = async () => {
    if (revealedUpi !== null) {
      setRevealedUpi(null);
      return;
    }
    setRevealingUpi(true);
    setError(null);
    try {
      const actual = await revealOwnUpiId();
      setRevealedUpi(actual || t('profile.notSet'));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('profile.upiSaveFailed'));
    } finally {
      setRevealingUpi(false);
    }
  };

  const handleStartEdit = () => {
    setFullName(user?.fullName ?? '');
    setUsername(user?.username ?? '');
    setUpiId(user?.upiId ?? '');
    setError(null);
    setSavedMsg(null);
    setIsEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim().replace(/\s+/g, ' ');
    if (cleanName.length < 2 || cleanName.length > 80) {
      setError(t('profile.invalidName'));
      return;
    }

    const cleanUsername = username.trim().replace(/^@+/, '');
    if (cleanUsername && !/^[a-zA-Z0-9_]{3,24}$/.test(cleanUsername)) {
      setError(t('profile.invalidUsername'));
      return;
    }

    const cleanUpi = upiId.trim();
    if (cleanUpi && !/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(cleanUpi)) {
      setError(t('profile.invalidUpi'));
      return;
    }

    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const updated = await updateStudentProfile({
        fullName: cleanName,
        username: cleanUsername,
        upiId: cleanUpi || undefined,
      });
      setUser(updated);
      setRevealedUpi(null);
      setSavedMsg(t('profile.savedSuccess'));
      setIsEditing(false);
      if (returnExchangeId && onReturnToExchange) {
        onReturnToExchange();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('profile.upiSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const trustScore = Math.max(0, Math.min(100, Number(user?.trustScore ?? 75)));
  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : '—';

  return (
    <div className="max-w-xl mx-auto py-4 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#172B4D] dark:text-white">
            {t('profile.title')}
          </h1>
          <p className="text-xs text-[#718096] dark:text-slate-400">
            {t('profile.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={returnExchangeId && onReturnToExchange ? onReturnToExchange : onBackHome}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] text-xs font-semibold text-[#172B4D] dark:text-slate-200 hover:bg-[#EAF2FF] dark:hover:bg-[#182B4D] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {returnExchangeId ? t('common.back') : t('common.backToHome')}
        </button>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-5 space-y-5 shadow-xs">
        {/* Identity Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <UserAvatar preference={user?.avatarPreference ?? 'male'} size="lg" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-[#172B4D] dark:text-white truncate">
                  {user?.fullName ?? t('welcome.studentFallback')}
                </h2>
                {user?.verifiedStudent && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <ShieldCheck className="w-3 h-3" />
                    {t('profile.verifiedBadge')}
                  </span>
                )}
              </div>
              <p className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                {user?.username ? `@${user.username}` : t('profile.noUsername')}
              </p>
            </div>
          </div>

          {!isEditing && (
            <button
              type="button"
              onClick={handleStartEdit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#EAF2FF] dark:hover:bg-[#182B4D] cursor-pointer shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5" />
              {t('profile.editProfile')}
            </button>
          )}
        </div>

        {/* Core Account Details */}
        <dl className="divide-y divide-[#E5EDF8] dark:divide-[#1E355E] rounded-2xl border border-[#E5EDF8] dark:border-[#1E355E] bg-[#F8FBFF] dark:bg-[#0F1B33] text-xs">
          <div className="px-4 py-2.5 flex items-center justify-between gap-3">
            <dt className="text-[#718096] dark:text-slate-400 font-medium">
              {t('profile.verifiedEmail')}
            </dt>
            <dd className="font-semibold text-[#172B4D] dark:text-white truncate">
              {user?.email}
            </dd>
          </div>

          <div className="px-4 py-2.5 flex items-center justify-between gap-3">
            <dt className="text-[#718096] dark:text-slate-400 font-medium">
              {t('profile.upiTitle')}
            </dt>
            <dd className="flex items-center gap-2 font-semibold text-[#172B4D] dark:text-white">
              <span>
                {revealedUpi !== null
                  ? revealedUpi
                  : user?.maskedUpiId || t('profile.notSet')}
              </span>
              {(user?.maskedUpiId || user?.upiId) && (
                <button
                  type="button"
                  onClick={handleToggleRevealUpi}
                  disabled={revealingUpi}
                  aria-label={
                    revealedUpi !== null ? t('profile.hideUpi') : t('profile.revealUpi')
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA] text-[10px] font-bold cursor-pointer"
                >
                  {revealedUpi !== null ? (
                    <>
                      <EyeOff className="w-3 h-3" />
                      {t('profile.hideUpi')}
                    </>
                  ) : (
                    <>
                      <Eye className="w-3 h-3" />
                      {t('profile.revealUpi')}
                    </>
                  )}
                </button>
              )}
            </dd>
          </div>

          <div className="px-4 py-2.5 flex items-center justify-between gap-3">
            <dt className="text-[#718096] dark:text-slate-400 font-medium">
              {t('profile.accountType')}
            </dt>
            <dd className="font-bold text-[#172B4D] dark:text-white">
              {user?.role ?? 'STUDENT'}
            </dd>
          </div>

          <div className="px-4 py-2.5 flex items-center justify-between gap-3">
            <dt className="text-[#718096] dark:text-slate-400 font-medium">
              {t('profile.memberSince')}
            </dt>
            <dd className="font-semibold text-[#172B4D] dark:text-white">
              {memberSince}
            </dd>
          </div>
        </dl>

        {/* Trust Score Card */}
        <div className="rounded-2xl bg-[#F4F8FF] dark:bg-[#0F1B33] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-[#172B4D] dark:text-white">
                {t('profile.trustScore')}{' '}
                {user?.trustProvisional !== false && (
                  <span className="text-[10px] font-semibold text-[#718096] dark:text-slate-400">
                    {t('profile.provisional')}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#718096] dark:text-slate-400 mt-0.5">
                {t('profile.trustExplanation')}
              </p>
            </div>
            <div className="text-xl font-extrabold text-[#2563EB] dark:text-[#60A5FA] shrink-0">
              {trustScore}/100
            </div>
          </div>

          <div className="w-full h-2 rounded-full bg-[#DCEBFF] dark:bg-[#1E355E] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#2563EB] transition-all"
              style={{ width: `${trustScore}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#718096] dark:text-slate-400 pt-0.5">
            <span>
              {user?.averageRating !== null && user?.averageRating !== undefined
                ? `${user.averageRating.toFixed(1)} ★ (${user?.ratingCount ?? 0} ${t('profile.ratings')})`
                : t('profile.noRatings')}
            </span>
            <span>
              {user?.completedExchanges ?? 0} {t('profile.completedSwaps')}
            </span>
          </div>
        </div>

        {/* Status Feedback */}
        {error && (
          <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}
        {savedMsg && (
          <p role="status" className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            {savedMsg}
          </p>
        )}

        {/* Edit Profile Form */}
        {isEditing && (
          <form
            onSubmit={handleSave}
            className={`rounded-2xl p-4 border space-y-3 transition ${
              highlightUpiField
                ? 'bg-[#EAF2FF]/80 dark:bg-[#182B4D] border-[#2563EB] ring-2 ring-[#2563EB]/25'
                : 'bg-[#F4F8FF] dark:bg-[#0F1B33] border-[#E5EDF8] dark:border-[#1E355E]'
            }`}
          >
            <div>
              <label className="block text-xs font-bold text-[#172B4D] dark:text-white mb-1">
                {t('profile.fullNameLabel')}
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={80}
                className="w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#12203B] px-3.5 py-2 text-xs text-[#172B4D] dark:text-white focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#172B4D] dark:text-white mb-1">
                {t('profile.usernameLabel')}
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={t('profile.usernamePlaceholder')}
                maxLength={24}
                className="w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#12203B] px-3.5 py-2 text-xs text-[#172B4D] dark:text-white focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-[#172B4D] dark:text-white mb-1">
                <Wallet className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                <span>{t('profile.upiLabel')}</span>
              </label>
              <input
                type="text"
                autoFocus={highlightUpiField}
                value={upiId}
                onChange={(e) => {
                  setUpiId(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={t('profile.upiPlaceholder')}
                className="w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#12203B] px-3.5 py-2 text-xs text-[#172B4D] dark:text-white placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {t('profile.saveProfile')}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setError(null);
                }}
                className="px-4 py-2 rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] text-xs font-semibold text-[#172B4D] dark:text-slate-200 hover:bg-white dark:hover:bg-[#12203B] cursor-pointer"
              >
                {t('common.cancel')}
              </button>
            </div>
          </form>
        )}

        {onReplayTutorial && (
          <div className="pt-2 border-t border-[#E5EDF8] dark:border-[#1E355E] flex items-center justify-between gap-3">
            <span className="text-xs text-[#718096] dark:text-slate-400">
              {t('common.howItWorks')}
            </span>
            <button
              type="button"
              onClick={onReplayTutorial}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA] text-xs font-semibold hover:bg-[#DCEBFF] cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              {t('profile.replayTutorial')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
