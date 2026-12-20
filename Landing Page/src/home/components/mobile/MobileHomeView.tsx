import React from 'react';
import {
  ArrowRight,
  Bell,
  Clock,
  Loader2,
  ShieldCheck,
  Sparkles,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import type { GeolocationStatus } from '../../hooks/useGeolocation';
import type {
  Coordinates,
  ExchangeType,
  MatchSuggestion,
  NotificationItem,
  SubmitTransactionRequestResponse,
  TransactionRecord,
  TransactionRequestRecord,
  TransactionRequestType,
} from '../../types/onpay';
import { formatInr } from '../../utils/geo';
import { ActionButtons } from '../ActionButtons';
import type { NavTab } from '../BottomNav';
import { UserAvatar } from '../UserAvatar';

interface MobileHomeViewProps {
  userLocation: Coordinates | null;
  accuracyMeters: number | null;
  geoStatus: GeolocationStatus;
  isLiveGps: boolean;
  onRetryLocation: () => void;
  intentFilter: ExchangeType | null;
  onRequestSubmitted: (
    type: TransactionRequestType,
    response: SubmitTransactionRequestResponse
  ) => void;
  pendingRequest: TransactionRequestRecord | null;
  activeTransaction: TransactionRecord | null;
  suggestions: MatchSuggestion[];
  notifications: NotificationItem[];
  cancellingPending: boolean;
  onCancelPending: () => void;
  onChangeTab: (tab: NavTab) => void;
}

export const MobileHomeView: React.FC<MobileHomeViewProps> = ({
  userLocation,
  accuracyMeters,
  geoStatus,
  isLiveGps,
  onRetryLocation,
  intentFilter,
  onRequestSubmitted,
  pendingRequest,
  activeTransaction,
  suggestions,
  notifications,
  cancellingPending,
  onCancelPending,
  onChangeTab,
}) => {
  const { user } = useAuth();
  const { t } = useTranslation();

  const trustScore = Math.max(0, Math.min(100, Number(user?.trustScore ?? 75)));
  const unreadNotifications = notifications.filter((n) => n.unread);
  const visibleNotifications =
    unreadNotifications.length > 0 ? unreadNotifications.slice(0, 3) : notifications.slice(0, 2);

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Welcome & Account Summary Card */}
      <section
        aria-label={t('welcome.greeting')}
        className="rounded-3xl bg-gradient-to-br from-[#2563EB] via-[#1D4ED8] to-[#173B72] text-white p-4 shadow-[0_14px_32px_-12px_rgba(37,99,235,0.45)] relative overflow-hidden"
      >
        <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/10 blur-xl pointer-events-none" />
        <div className="flex items-center justify-between gap-3 relative z-10">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar preference={user?.avatarPreference ?? 'male'} size="md" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#DBEAFE] leading-none">
                {t('welcome.greeting')}
              </p>
              <h1 className="text-lg font-bold tracking-tight text-white truncate mt-1">
                {user?.fullName || user?.firstName || t('welcome.studentFallback')}
              </h1>
              <p className="text-[11px] text-[#DBEAFE]/90 truncate">
                {user?.campus || 'ONPay Campus'} &bull;{' '}
                {user?.username ? `@${user.username}` : user?.email}
              </p>
            </div>
          </div>

          {user?.verifiedStudent && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 border border-white/20 text-[10px] font-bold text-white shrink-0">
              <ShieldCheck className="w-3 h-3 text-emerald-300" />
              Verified
            </span>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-white/15 grid grid-cols-3 gap-2 relative z-10">
          <div className="rounded-2xl bg-white/10 px-2.5 py-2">
            <div className="text-[10px] text-[#DBEAFE] font-medium">Trust Score</div>
            <div className="text-sm font-extrabold text-white tabular-nums mt-0.5">
              {trustScore}/100
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 px-2.5 py-2">
            <div className="text-[10px] text-[#DBEAFE] font-medium">Swaps</div>
            <div className="text-sm font-extrabold text-white tabular-nums mt-0.5">
              {user?.completedExchanges ?? 0}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onChangeTab('profile')}
            className="rounded-2xl bg-white/10 hover:bg-white/15 px-2.5 py-2 text-left transition-colors cursor-pointer min-w-0"
          >
            <div className="text-[10px] text-[#DBEAFE] font-medium flex items-center gap-1">
              <Wallet className="w-3 h-3 shrink-0" />
              <span>UPI</span>
            </div>
            <div className="text-[11px] font-bold text-white truncate mt-0.5">
              {user?.maskedUpiId ? 'Linked' : 'Add UPI'}
            </div>
          </button>
        </div>
      </section>

      {/* Quick Actions: Need Cash / Have Cash */}
      <section aria-label="Quick Actions" className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
            Quick Exchange
          </h2>
        </div>

        <ActionButtons
          activeIntent={intentFilter}
          userLocation={userLocation}
          accuracyMeters={accuracyMeters}
          geoStatus={geoStatus}
          isLiveGps={isLiveGps}
          onRetryLocation={onRetryLocation}
          onRequestSubmitted={onRequestSubmitted}
        />
      </section>

      {/* Active Exchange Summary */}
      {(pendingRequest || activeTransaction) && (
        <section aria-label="Active Exchange Summary" className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400 px-0.5">
            Active Exchange
          </h2>

          {pendingRequest && (
            <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] p-3.5 space-y-3 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#172B4D] dark:text-white">
                      {t('actions.activePending', {
                        type:
                          pendingRequest.transaction_type === 'NEED_CASH'
                            ? t('actions.needCash')
                            : t('actions.haveCash'),
                        amount: formatInr(pendingRequest.amount),
                      })}
                    </div>
                    <p className="text-[11px] text-[#718096] dark:text-slate-400 mt-0.5">
                      {suggestions.length > 0
                        ? t('actions.matchesReady', { count: suggestions.length })
                        : t('actions.waitingRadar')}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {suggestions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onChangeTab('transactions')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#2563EB] text-white text-xs font-bold hover:bg-[#173B72] cursor-pointer min-h-[42px]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{t('actions.viewMatches')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={cancellingPending}
                  onClick={onCancelPending}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer min-h-[42px]"
                >
                  {cancellingPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5" />
                  )}
                  <span>{t('common.cancel')}</span>
                </button>
              </div>
            </div>
          )}

          {activeTransaction && (
            <div className="rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/40 p-3.5 space-y-3">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-[#16A36A] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#172B4D] dark:text-white">
                    {activeTransaction.status.replaceAll('_', ' ')} &bull;{' '}
                    {formatInr(activeTransaction.amountInr)}
                  </div>
                  <p className="text-[11px] text-[#475569] dark:text-slate-300 truncate mt-0.5">
                    With {activeTransaction.otherParticipant.fullName} &bull;{' '}
                    {t('actions.openExchangeHint')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onChangeTab('transactions')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#16A36A] text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer min-h-[42px]"
              >
                <span>{t('actions.openExchange')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* Important Notifications */}
      <section aria-label={t('nav.notifications')} className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
            Important Updates
          </h2>
          {unreadNotifications.length > 0 && (
            <span className="text-[11px] font-bold text-[#2563EB] dark:text-[#60A5FA]">
              {unreadNotifications.length} unread
            </span>
          )}
        </div>

        {visibleNotifications.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 flex items-center gap-3 text-xs text-[#718096] dark:text-slate-400">
            <Bell className="w-4 h-4 text-[#2563EB] shrink-0" />
            <span>You&apos;re all caught up. No new alerts.</span>
          </div>
        ) : (
          <div className="space-y-2">
            {visibleNotifications.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl border p-3 text-xs ${
                  item.unread
                    ? 'bg-[#EAF2FF]/80 dark:bg-[#182B4D] border-[#BFDBFE] dark:border-[#2563EB]/40'
                    : 'bg-white dark:bg-[#12203B] border-[#E5EDF8] dark:border-[#1E355E]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#172B4D] dark:text-white truncate">
                    {item.title}
                  </span>
                  <span className="text-[10px] text-[#718096] dark:text-slate-400 shrink-0">
                    {item.timeAgo}
                  </span>
                </div>
                <p className="text-[#475569] dark:text-slate-300 mt-1 leading-snug">
                  {item.message}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
