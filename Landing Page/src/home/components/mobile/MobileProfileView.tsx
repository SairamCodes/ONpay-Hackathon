import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Edit3,
  Eye,
  EyeOff,
  HelpCircle,
  LifeBuoy,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  Wallet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LanguageSelector } from '../../../components/LanguageSelector';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useViewport } from '../../contexts/ViewportContext';
import { revealOwnUpiId, updateStudentProfile } from '../../services/onpayApi';
import type { TransactionRecord } from '../../types/onpay';
import { UserAvatar } from '../UserAvatar';
import { MobileHelpSupportView } from './MobileHelpSupportView';

interface MobileProfileViewProps {
  highlightUpiField?: boolean;
  returnExchangeId?: string | null;
  transactions?: TransactionRecord[];
  onReplayTutorial?: () => void;
  onReturnToExchange?: () => void;
  onLogout: () => void;
}

export const MobileProfileView: React.FC<MobileProfileViewProps> = ({
  highlightUpiField = false,
  returnExchangeId = null,
  transactions = [],
  onReplayTutorial,
  onReturnToExchange,
  onLogout,
}) => {
  const { user, setUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { isMobilePreview, setMobilePreview } = useViewport();
  const { t } = useTranslation();

  const [showHelpSupport, setShowHelpSupport] = useState(false);

  const [isEditing, setIsEditing] = useState(highlightUpiField);
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [upiId, setUpiId] = useState(user?.upiId ?? '');
  const [revealedUpi, setRevealedUpi] = useState<string | null>(null);
  const [revealingUpi, setRevealingUpi] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const trustScore = Math.max(0, Math.min(100, Number(user?.trustScore ?? 75)));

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

  const handleLogout = async () => {
    await logout();
    onLogout();
  };

  if (showHelpSupport) {
    return (
      <MobileHelpSupportView
        transactions={transactions}
        initialTransactionId={returnExchangeId}
        onBack={() => setShowHelpSupport(false)}
      />
    );
  }

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Identity Card */}
      <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-4 shadow-xs">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar preference={user?.avatarPreference ?? 'male'} size="lg" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="text-base font-bold text-[#172B4D] dark:text-white truncate">
                  {user?.fullName ?? t('welcome.studentFallback')}
                </h1>
                {user?.verifiedStudent && (
                  <ShieldCheck className="w-4 h-4 text-[#16A36A] shrink-0" />
                )}
              </div>
              <p className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] truncate">
                {user?.username ? `@${user.username}` : t('profile.noUsername')}
              </p>
            </div>
          </div>

          {!isEditing && (
            <button
              type="button"
              onClick={handleStartEdit}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] text-xs font-bold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#EAF2FF] dark:hover:bg-[#182B4D] cursor-pointer shrink-0 min-h-[38px]"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{t('profile.editProfile')}</span>
            </button>
          )}
        </div>

        {/* Core Account Details */}
        <dl className="divide-y divide-[#E5EDF8] dark:divide-[#1E355E] rounded-2xl border border-[#E5EDF8] dark:border-[#1E355E] bg-[#F8FBFF] dark:bg-[#0F1B33] text-xs">
          <div className="px-3.5 py-3 flex items-center justify-between gap-3">
            <dt className="text-[#718096] dark:text-slate-400 font-medium shrink-0">
              {t('profile.verifiedEmail')}
            </dt>
            <dd className="font-semibold text-[#172B4D] dark:text-white truncate">
              {user?.email}
            </dd>
          </div>

          <div className="px-3.5 py-3 flex items-center justify-between gap-3">
            <dt className="text-[#718096] dark:text-slate-400 font-medium shrink-0">
              {t('profile.upiTitle')}
            </dt>
            <dd className="flex items-center gap-2 font-semibold text-[#172B4D] dark:text-white min-w-0">
              <span className="truncate">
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
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA] text-[10px] font-bold cursor-pointer shrink-0"
                >
                  {revealedUpi !== null ? (
                    <>
                      <EyeOff className="w-3 h-3" />
                      <span>{t('profile.hideUpi')}</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3 h-3" />
                      <span>{t('profile.revealUpi')}</span>
                    </>
                  )}
                </button>
              )}
            </dd>
          </div>
        </dl>

        {/* Trust Points Card */}
        <div className="rounded-2xl bg-[#F4F8FF] dark:bg-[#0F1B33] border border-[#E5EDF8] dark:border-[#1E355E] p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#172B4D] dark:text-white">
              {t('profile.trustScore')}
            </span>
            <span className="text-base font-extrabold text-[#2563EB] dark:text-[#60A5FA] tabular-nums">
              {trustScore}/100
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#DCEBFF] dark:bg-[#1E355E] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#2563EB] transition-all"
              style={{ width: `${trustScore}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#718096] dark:text-slate-400">
            <span>
              {user?.averageRating !== null && user?.averageRating !== undefined
                ? `${user.averageRating.toFixed(1)} ★ (${user?.ratingCount ?? 0})`
                : t('profile.noRatings')}
            </span>
            <span>
              {user?.completedExchanges ?? 0} {t('profile.completedSwaps')}
            </span>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}
        {savedMsg && (
          <p
            role="status"
            className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedMsg}</span>
          </p>
        )}

        {/* Edit Profile Form */}
        {isEditing && (
          <form
            onSubmit={handleSave}
            className={`rounded-2xl p-3.5 border space-y-3 ${
              highlightUpiField
                ? 'bg-[#EAF2FF]/80 dark:bg-[#182B4D] border-[#2563EB]'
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
                className="w-full min-h-[42px] rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#12203B] px-3 text-sm text-[#172B4D] dark:text-white focus:border-[#2563EB] focus:outline-none"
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
                className="w-full min-h-[42px] rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#12203B] px-3 text-sm text-[#172B4D] dark:text-white focus:border-[#2563EB] focus:outline-none"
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
                className="w-full min-h-[42px] rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#12203B] px-3 text-sm text-[#172B4D] dark:text-white placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{t('profile.saveProfile')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setError(null);
                }}
                className="min-h-[44px] px-4 rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] text-xs font-semibold text-[#172B4D] dark:text-slate-200 cursor-pointer"
              >
                {t('common.cancel')}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Help & Support Centre Entry */}
      <button
        type="button"
        onClick={() => setShowHelpSupport(true)}
        className="w-full rounded-3xl bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] p-4 flex items-center justify-between gap-3 text-left hover:border-[#2563EB] hover:bg-[#F8FBFF] dark:hover:bg-[#152544] cursor-pointer shadow-xs transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
            <LifeBuoy className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#172B4D] dark:text-white">
              Help &amp; Support
            </p>
            <p className="text-[11px] text-[#718096] dark:text-slate-400 truncate">
              FAQs, troubleshooting, contact support &amp; requests
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
      </button>

      {/* Account Settings */}
      <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] divide-y divide-[#E5EDF8] dark:divide-[#1E355E] overflow-hidden shadow-xs">
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <span className="text-xs font-bold text-[#172B4D] dark:text-white">
            Appearance
          </span>
          <div className="inline-flex items-center p-0.5 rounded-full bg-[#EAF2FF] dark:bg-[#182B4D] border border-[#DCEBFF] dark:border-[#1E355E]">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                theme === 'light'
                  ? 'bg-white text-[#2563EB] shadow-xs'
                  : 'text-[#718096]'
              }`}
            >
              <Sun className="w-3 h-3" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                theme === 'dark'
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'text-[#718096]'
              }`}
            >
              <Moon className="w-3 h-3" />
              <span>Dark</span>
            </button>
          </div>
        </div>

        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <span className="text-xs font-bold text-[#172B4D] dark:text-white">
            Language
          </span>
          <LanguageSelector compact />
        </div>

        {onReplayTutorial && (
          <button
            type="button"
            onClick={onReplayTutorial}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F4F8FF] dark:hover:bg-[#152544] cursor-pointer"
          >
            <span className="text-xs font-bold text-[#172B4D] dark:text-white">
              {t('common.howItWorks')}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
              <HelpCircle className="w-4 h-4" />
              <span>{t('profile.replayTutorial')}</span>
            </span>
          </button>
        )}

        {isMobilePreview && (
          <button
            type="button"
            onClick={() => setMobilePreview(false)}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F4F8FF] dark:hover:bg-[#152544] cursor-pointer"
          >
            <span className="text-xs font-bold text-[#172B4D] dark:text-white">
              {t('common.desktopView')}
            </span>
            <Monitor className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
          </button>
        )}
      </div>

      {/* Logout Button */}
      <button
        type="button"
        onClick={handleLogout}
        className="w-full min-h-[48px] rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/40 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-center gap-2 hover:bg-rose-100 dark:hover:bg-rose-950/60 cursor-pointer transition-colors"
      >
        <LogOut className="w-4 h-4" />
        <span>Logout</span>
      </button>
    </div>
  );
};
