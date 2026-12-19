import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import { SpeakButton } from '../../components/SpeakButton';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  KeyRound,
  Loader2,
  MapPin,
  ReceiptText,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  acceptMatch,
  acceptTransaction,
  cancelTransaction,
  cancelTransactionRequest,
  changeAdminUserRole,
  confirmTransactionCompletion,
  fetchAdminAuditLogs,
  fetchAdminUsers,
  fetchModeratorOverview,
  generateMyExchangeOtp,
  markCashHandedOver,
  markUpiSent,
  raiseDispute,
  resolveDispute,
  reviewModeratorMisuseFlag,
  runModeratorMisuseScan,
  submitExchangeRating,
} from '../services/onpayApi';
import type {
  AdminUserRecord,
  AuditLogRecord,
  MatchSuggestion,
  ModeratorOverviewResponse,
  TransactionRecord,
  TransactionRequestRecord,
  UserRole,
} from '../types/onpay';
import { formatDistance, formatInr } from '../utils/geo';
import { SupportSection } from './SupportSection';
import { UserAvatar } from './UserAvatar';

interface TransactionsViewProps {
  transactions: TransactionRecord[];
  requests: TransactionRequestRecord[];
  suggestions: MatchSuggestion[];
  loading: boolean;
  error: string | null;
  onRefresh: () => Promise<void> | void;
  onNavigateToAddUpi: (exchangeId: string) => void;
  onBackHome: () => void;
}

const LIFECYCLE_STEPS = [
  'MATCHED',
  'ACCEPTED',
  'UPI_SENT',
  'CASH_HANDED_OVER',
  'COMPLETED',
] as const;

const EXCHANGE_TERMS_LIST = [
  '1. ONPay is a coordination platform, not a wallet, escrow or payment processor.',
  '2. Students exchange money directly using their own UPI applications.',
  "3. Verify the other participant's identity before proceeding.",
  '4. Verify the actual UPI payment in your own UPI application.',
  '5. Verify the physical cash before confirming your side of the exchange.',
  '6. NEVER SHARE YOUR OTP BEFORE COMPLETING AND VERIFYING YOUR SIDE OF THE PAYMENT EXCHANGE.',
  '7. Share your OTP directly with the other participant only after verifying your side of the exchange.',
  '8. Never share your OTP merely because the other participant requests it.',
  '9. Both participants must complete cross-verification before the exchange is marked completed.',
  '10. Either participant may raise a dispute if the exchange does not happen as agreed.',
  '11. Disputed exchanges require moderator review.',
  '12. ONPay does not guarantee recovery of physical cash or independently verify bank settlement.',
];

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  requests,
  suggestions,
  loading,
  error,
  onRefresh,
  onNavigateToAddUpi,
  onBackHome,
}) => {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [myOtps, setMyOtps] = useState<Record<string, { code: string; expiresAt: string }>>({});
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [termsAckMatch, setTermsAckMatch] = useState(false);
  const [termsAckTx, setTermsAckTx] = useState<Record<string, boolean>>({});
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [copiedTxId, setCopiedTxId] = useState<string | null>(null);
  const [disputeOpenFor, setDisputeOpenFor] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [modData, setModData] = useState<ModeratorOverviewResponse | null>(null);
  const [modNote, setModNote] = useState('');
  const [adminUsers, setAdminUsers] = useState<AdminUserRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [historyFilter, setHistoryFilter] = useState<string>('ALL');
  const [ratingDrafts, setRatingDrafts] = useState<Record<string, { rating: number; comment: string }>>({});

  const pendingRequest = requests.find((r) => r.status === 'PENDING') ?? null;
  const activeTransactions = transactions.filter((t) =>
    ['MATCHED', 'ACCEPTED', 'UPI_SENT', 'CASH_HANDED_OVER', 'DISPUTED', 'ACTIVE'].includes(
      t.status
    )
  );
  const closedTransactions = transactions.filter((t) =>
    ['CANCELLED', 'EXPIRED'].includes(t.status)
  );
  const pastRequests = requests.filter((r) => r.status === 'EXPIRED' || r.status === 'CANCELLED');

  useEffect(() => {
    if (!user?.isModerator) return;
    fetchModeratorOverview()
      .then(setModData)
      .catch(() => {});
  }, [user?.isModerator, transactions]);

  useEffect(() => {
    if (!user?.isAdmin) return;
    Promise.all([fetchAdminUsers(), fetchAdminAuditLogs(1)])
      .then(([usersList, auditRes]) => {
        setAdminUsers(usersList);
        setAuditLogs(auditRes.logs);
      })
      .catch(() => {});
  }, [user?.isAdmin, transactions]);

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyId(key);
    setActionError(null);
    setActionStatus(null);
    try {
      await fn();
      await onRefresh();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyUpi = (txId: string, upiId: string) => {
    navigator.clipboard?.writeText(upiId).then(() => {
      setCopiedTxId(txId);
      window.setTimeout(() => setCopiedTxId(null), 2000);
    });
  };

  return (
    <div className="max-w-4xl mx-auto py-4 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#172B4D] dark:text-white">
            {t('transactions.title')}
          </h1>
          <p className="text-xs text-[#718096] dark:text-slate-400">
            {t('transactions.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] text-xs font-semibold text-[#172B4D] dark:text-slate-200 hover:bg-[#EAF2FF] dark:hover:bg-[#182B4D] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {t('common.backToHome')}
        </button>
      </div>

      {(error || actionError) && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError || error}</span>
        </div>
      )}

      {actionStatus && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 dark:border-emerald-700/40 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionStatus}</span>
          </span>
          <SpeakButton text={actionStatus} />
        </div>
      )}

      {loading && transactions.length === 0 && requests.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-8 flex items-center justify-center gap-2 text-sm text-[#718096] dark:text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
          <span>Loading your exchanges...</span>
        </div>
      ) : (
        <>
          {/* Pending Request + Top-3 Suggestions */}
          {pendingRequest && (
            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
                {t('transactions.activePendingTitle')}
              </h2>
              <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EAF2FF] text-[#2563EB] dark:bg-[#182B4D] dark:text-[#60A5FA]">
                      {pendingRequest.transaction_type === 'NEED_CASH' ? t('actions.needCash') : t('actions.haveCash')}
                    </span>
                    <span className="text-base font-bold text-[#172B4D] dark:text-white">
                      {formatInr(pendingRequest.amount)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                      REQUESTED (PENDING)
                    </span>
                  </div>
                  <p className="text-xs text-[#718096] dark:text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Expires at{' '}
                    {new Date(pendingRequest.expires_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busyId === `${pendingRequest.id}:cancel`}
                  onClick={() =>
                    runAction(`${pendingRequest.id}:cancel`, () =>
                      cancelTransactionRequest(pendingRequest.id).then(() => {})
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 disabled:opacity-60 cursor-pointer"
                >
                  {busyId === `${pendingRequest.id}:cancel` ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5" />
                  )}
                  {t('transactions.cancelRequest')}
                </button>
              </div>

              {/* Top-3 Match Suggestions */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#172B4D] dark:text-white">
                    <Sparkles className="w-4 h-4 text-[#2563EB]" />
                    <span>{t('transactions.topSuggestions')} ({suggestions.length}/3)</span>
                  </div>
                  {suggestions.length > 0 && (
                    <label className="inline-flex items-center gap-2 text-xs text-[#475569] dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={termsAckMatch}
                        onChange={(e) => setTermsAckMatch(e.target.checked)}
                        className="rounded border-[#DCEBFF]"
                      />
                      <span>
                        {t('transactions.agreeTerms')}{' '}
                        <button
                          type="button"
                          onClick={() => setShowTermsModal(true)}
                          className="text-[#2563EB] dark:text-[#60A5FA] font-semibold underline cursor-pointer"
                        >
                          ({t('transactions.acceptTermsBtn')})
                        </button>
                      </span>
                    </label>
                  )}
                </div>

                {suggestions.length === 0 ? (
                  <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 text-xs text-[#718096] dark:text-slate-400">
                    No compatible opposite-type requests within 2 km and overlapping time window yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {suggestions.map((s) => (
                      <div
                        key={s.requestId}
                        className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] p-4 space-y-3 shadow-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <UserAvatar preference={s.avatarPreference} size="sm" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#172B4D] dark:text-white truncate">
                                {s.displayName}
                              </div>
                              <div className="text-[11px] text-[#718096] dark:text-slate-400">
                                {formatDistance(s.distanceMeters)}
                              </div>
                            </div>
                          </div>
                          <span className="text-sm font-extrabold text-[#2563EB] dark:text-[#60A5FA]">
                            {formatInr(s.amountInr)}
                          </span>
                        </div>

                        <div className="rounded-xl bg-[#F4F8FF] dark:bg-[#0F1B33] p-2.5 text-[11px] space-y-1 text-[#475569] dark:text-slate-300">
                          <div className="flex justify-between font-bold text-[#172B4D] dark:text-white">
                            <span>Match Score</span>
                            <span>{s.scoreBreakdown.totalScore}/100</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Distance</span>
                            <span>{s.scoreBreakdown.distanceScore}%</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Amount</span>
                            <span>{s.scoreBreakdown.amountScore}%</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Time Overlap</span>
                            <span>{s.scoreBreakdown.overlapMinutes}m</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!termsAckMatch || busyId === `accept:${s.requestId}`}
                          onClick={() =>
                            runAction(`accept:${s.requestId}`, async () => {
                              const res = await acceptMatch(s.requestId, true);
                              setMyOtps((prev) => ({
                                ...prev,
                                [res.transaction.id]: {
                                  code: res.myOtp,
                                  expiresAt: res.transaction.myOtpStatus?.expiresAt ?? '',
                                },
                              }));
                              setActionStatus(res.message);
                            })
                          }
                          className="w-full py-2 rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {busyId === `accept:${s.requestId}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          {t('transactions.acceptMatch')}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Active Exchanges */}
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
              {t('transactions.activeExchanges')} ({activeTransactions.length})
            </h2>

            {activeTransactions.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-6 text-center">
                <ReceiptText className="w-7 h-7 text-[#2563EB] dark:text-[#60A5FA] mx-auto mb-2 opacity-80" />
                <p className="text-sm font-bold text-[#172B4D] dark:text-white">
                  {t('transactions.noActiveExchanges')}
                </p>
                <p className="text-xs text-[#718096] dark:text-slate-400 mt-1">
                  {t('transactions.noActiveHint')}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {activeTransactions.map((tx) => {
                  const stepIdx = LIFECYCLE_STEPS.indexOf(
                    tx.status as (typeof LIFECYCLE_STEPS)[number]
                  );
                  const isDisputed = tx.status === 'DISPUTED';
                  const myOtp = myOtps[tx.id];
                  const enteredOtp = otpInputs[tx.id] ?? '';
                  const otherName = tx.otherParticipant.firstName;
                  const iConfirmed = Boolean(tx.myConfirmation.crossVerified);
                  const otherConfirmed = Boolean(tx.otherConfirmation.crossVerified);

                  return (
                    <div
                      key={tx.id}
                      className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] p-5 space-y-4 shadow-sm"
                    >
                      {/* Header */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            preference={tx.otherParticipant.avatarPreference}
                            size="md"
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm sm:text-base font-bold text-[#172B4D] dark:text-white">
                                {tx.otherParticipant.fullName}
                              </h3>
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EAF2FF] text-[#2563EB] dark:bg-[#182B4D] dark:text-[#60A5FA]">
                                {tx.myRole === 'NEED_CASH' ? 'You Need Cash' : 'You Have Cash'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-[#718096] dark:text-slate-400 mt-0.5">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-[#2563EB]" />
                                {formatDistance(tx.distanceMeters)}
                              </span>
                              <span>&bull;</span>
                              <span>
                                Matched{' '}
                                {new Date(tx.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-lg font-bold text-[#172B4D] dark:text-white">
                            {formatInr(tx.amountInr)}
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                              isDisputed ? 'text-rose-600 dark:text-rose-400' : 'text-[#16A36A]'
                            }`}
                          >
                            {tx.status.replaceAll('_', ' ')}
                          </span>
                        </div>
                      </div>

                      {/* 5-step progress */}
                      <div className="grid grid-cols-5 gap-1.5">
                        {LIFECYCLE_STEPS.map((st, idx) => (
                          <div key={st} className="space-y-1">
                            <div
                              className={`h-1.5 rounded-full ${
                                isDisputed
                                  ? 'bg-rose-400/50'
                                  : stepIdx >= idx
                                  ? 'bg-[#2563EB]'
                                  : 'bg-[#E5EDF8] dark:bg-[#182B4D]'
                              }`}
                            />
                            <div className="text-[9px] font-semibold text-center text-[#718096] dark:text-slate-400 truncate">
                              {st.replaceAll('_', ' ')}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Private OTP Panel (only this participant's own OTP) */}
                      {!isDisputed && (
                        <div className="rounded-xl bg-[#F4F8FF] dark:bg-[#0F1B33] border border-[#DCEBFF] dark:border-[#1E355E] p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs font-bold text-[#172B4D] dark:text-white">
                              <KeyRound className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
                              <span>
                                Your private OTP &mdash; share with {otherName} only after verifying your exchange.
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={tx.myOtpStatus?.used || busyId === `${tx.id}:myotp`}
                              onClick={() =>
                                runAction(`${tx.id}:myotp`, async () => {
                                  const res = await generateMyExchangeOtp(tx.id);
                                  setMyOtps((prev) => ({
                                    ...prev,
                                    [tx.id]: { code: res.myOtp, expiresAt: res.expiresAt },
                                  }));
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#EAF2FF] disabled:opacity-50 cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              {myOtp || tx.myOtpStatus?.generated ? 'Regenerate My OTP' : 'Generate My OTP'}
                            </button>
                          </div>

                          {myOtp ? (
                            <div className="text-xl font-extrabold tracking-[0.35em] text-[#2563EB] dark:text-[#60A5FA] tabular-nums">
                              {myOtp.code}
                            </div>
                          ) : (
                            <p className="text-[11px] text-[#718096] dark:text-slate-400">
                              {tx.myOtpStatus?.used
                                ? 'Your private OTP has been verified by the other participant.'
                                : 'Click "Generate My OTP" to reveal your private 6-digit code.'}
                            </p>
                          )}

                          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/40 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                            <span>{t('transactions.otpWarning')}</span>
                            <SpeakButton text={t('transactions.otpWarning')} />
                          </div>
                        </div>
                      )}

                      {isDisputed && tx.dispute ? (
                        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-300 space-y-1">
                          <div className="font-bold flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4" />
                            Exchange Frozen &mdash; Dispute Open
                          </div>
                          <p>Reason: {tx.dispute.reason}</p>
                        </div>
                      ) : (
                        <div className="rounded-xl bg-[#F4F8FF] dark:bg-[#0F1B33] border border-[#E5EDF8] dark:border-[#1E355E] p-3.5 space-y-3">
                          {tx.status === 'MATCHED' && (
                            <div className="space-y-2.5">
                              <label className="inline-flex items-center gap-2 text-xs text-[#475569] dark:text-slate-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(termsAckTx[tx.id])}
                                  onChange={(e) =>
                                    setTermsAckTx((prev) => ({
                                      ...prev,
                                      [tx.id]: e.target.checked,
                                    }))
                                  }
                                />
                                <span>
                                  I acknowledge the{' '}
                                  <button
                                    type="button"
                                    onClick={() => setShowTermsModal(true)}
                                    className="text-[#2563EB] dark:text-[#60A5FA] font-semibold underline cursor-pointer"
                                  >
                                    Exchange Terms
                                  </button>
                                </span>
                              </label>
                              <button
                                type="button"
                                disabled={!termsAckTx[tx.id] || busyId === `${tx.id}:accept`}
                                onClick={() =>
                                  runAction(`${tx.id}:accept`, () =>
                                    acceptTransaction(tx.id, true).then(() => {})
                                  )
                                }
                                className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                Accept Exchange Terms
                              </button>
                            </div>
                          )}

                          {tx.status === 'ACCEPTED' && (
                            <div className="space-y-3">
                              {!tx.cashProviderHasUpi ? (
                                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/40 p-3.5 space-y-2.5">
                                  <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-200">
                                    <Wallet className="w-4 h-4 shrink-0" />
                                    <span>
                                      UPI ID not added. Complete your profile to continue with this exchange.
                                    </span>
                                  </div>
                                  {tx.myRole === 'HAVE_CASH' ? (
                                    <button
                                      type="button"
                                      onClick={() => onNavigateToAddUpi(tx.id)}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold cursor-pointer"
                                    >
                                      Complete Profile &mdash; Add UPI ID
                                    </button>
                                  ) : (
                                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                                      Waiting for {otherName} (cash provider) to add their UPI ID to their profile.
                                    </p>
                                  )}
                                </div>
                              ) : tx.myRole === 'NEED_CASH' && tx.testUpiUri && tx.testUpiId ? (
                                <>
                                  <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-[#12203B] p-3.5 rounded-xl border border-[#DCEBFF] dark:border-[#1E355E]">
                                    <div className="p-2 bg-white rounded-lg border border-slate-200">
                                      <QRCodeSVG value={tx.testUpiUri} size={92} />
                                    </div>
                                    <div className="flex-1 min-w-[180px] space-y-1.5 text-xs">
                                      <div className="font-bold text-[#172B4D] dark:text-white">
                                        Pay {formatInr(tx.amountInr)} to {otherName}
                                      </div>
                                      <div className="text-[11px] text-[#718096] dark:text-slate-400">
                                        Payee UPI ID:{' '}
                                        <span className="font-mono font-semibold text-[#172B4D] dark:text-white">
                                          {tx.testUpiId}
                                        </span>
                                      </div>
                                      <p className="text-[10px] text-[#718096] dark:text-slate-400">
                                        Direct UPI payment between students. ONPay does not process or hold money.
                                      </p>
                                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                                        <button
                                          type="button"
                                          onClick={() => handleCopyUpi(tx.id, tx.testUpiId!)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA] text-[11px] font-semibold cursor-pointer"
                                        >
                                          <Copy className="w-3 h-3" />
                                          {copiedTxId === tx.id ? 'Copied' : 'Copy UPI ID'}
                                        </button>
                                        <a
                                          href={tx.testUpiUri}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2563EB] text-white text-[11px] font-semibold"
                                        >
                                          Open UPI App <ExternalLink className="w-3 h-3" />
                                        </a>
                                      </div>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={busyId === `${tx.id}:upi`}
                                    onClick={() =>
                                      runAction(`${tx.id}:upi`, () =>
                                        markUpiSent(tx.id).then(() => {})
                                      )
                                    }
                                    className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                  >
                                    {t('transactions.markUpiSent')}
                                  </button>
                                </>
                              ) : (
                                <p className="text-xs text-[#718096] dark:text-slate-300">
                                  Your UPI ID ({tx.testUpiId}) is ready. Waiting for {otherName} to send UPI payment.
                                </p>
                              )}
                            </div>
                          )}

                          {tx.status === 'UPI_SENT' && (
                            <div>
                              {tx.myRole === 'HAVE_CASH' ? (
                                <button
                                  type="button"
                                  disabled={busyId === `${tx.id}:cash`}
                                  onClick={() =>
                                    runAction(`${tx.id}:cash`, () =>
                                      markCashHandedOver(tx.id).then(() => {})
                                    )
                                  }
                                  className="w-full py-2.5 rounded-xl bg-[#16A36A] hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                >
                                  {t('transactions.markCashHanded')}
                                </button>
                              ) : (
                                <p className="text-xs text-[#718096] dark:text-slate-300">
                                  UPI marked sent. Waiting for {otherName} to hand over physical cash.
                                </p>
                              )}
                            </div>
                          )}

                          {(tx.status === 'CASH_HANDED_OVER' || tx.status === 'ACTIVE') && (
                            <div className="space-y-2.5">
                              <div className="flex items-center gap-2 text-xs font-semibold text-[#172B4D] dark:text-slate-200">
                                <ShieldCheck className="w-4 h-4 text-[#16A36A]" />
                                <span>
                                  Enter {otherName}&apos;s OTP to verify the other participant.
                                </span>
                              </div>

                              {iConfirmed ? (
                                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-700/40 px-3 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                                  Your confirmation has been recorded. Waiting for the other participant to complete verification.
                                </div>
                              ) : (
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    value={enteredOtp}
                                    onChange={(e) =>
                                      setOtpInputs((prev) => ({
                                        ...prev,
                                        [tx.id]: e.target.value.replace(/\D/g, '').slice(0, 6),
                                      }))
                                    }
                                    placeholder={`Enter ${otherName}'s 6-digit OTP`}
                                    className="flex-1 rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#12203B] px-3 py-2 text-xs font-bold tracking-widest text-[#172B4D] dark:text-white"
                                  />
                                  <button
                                    type="button"
                                    disabled={enteredOtp.length !== 6 || busyId === `${tx.id}:confirm`}
                                    onClick={() =>
                                      runAction(`${tx.id}:confirm`, async () => {
                                        const res = await confirmTransactionCompletion(
                                          tx.id,
                                          enteredOtp
                                        );
                                        setActionStatus(res.message);
                                      })
                                    }
                                    className="px-4 py-2 rounded-xl bg-[#16A36A] hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                                  >
                                    Verify &amp; Confirm
                                  </button>
                                </div>
                              )}

                              <div className="text-[11px] text-[#718096] dark:text-slate-400">
                                Your verification:{' '}
                                {iConfirmed
                                  ? `Verified ✓ (${tx.myConfirmation.crossVerifiedAt ? new Date(tx.myConfirmation.crossVerifiedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''})`
                                  : 'Pending'}{' '}
                                &bull; {otherName}:{' '}
                                {otherConfirmed ? 'Verified ✓' : 'Pending confirmation.'}
                              </div>
                            </div>
                          )}

                          {/* Secondary footer: Exchange Terms + Dispute + Cancel */}
                          <div className="pt-2 border-t border-[#E5EDF8] dark:border-[#1E355E] flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => setShowTermsModal(true)}
                                className="inline-flex items-center gap-1 text-[#475569] dark:text-slate-300 font-semibold hover:underline cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                Exchange Terms
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDisputeOpenFor((v) => (v === tx.id ? null : tx.id))
                                }
                                className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
                              >
                                <ShieldAlert className="w-3.5 h-3.5" />
                                {t('transactions.raiseDispute')}
                              </button>
                            </div>

                            {['MATCHED', 'ACCEPTED', 'UPI_SENT', 'ACTIVE'].includes(tx.status) && (
                              <button
                                type="button"
                                disabled={busyId === `${tx.id}:cancel`}
                                onClick={() =>
                                  runAction(`${tx.id}:cancel`, () =>
                                    cancelTransaction(tx.id).then(() => {})
                                  )
                                }
                                className="text-rose-600 dark:text-rose-400 font-semibold hover:underline disabled:opacity-50 cursor-pointer"
                              >
                                {t('transactions.cancelExchange')}
                              </button>
                            )}
                          </div>

                          {disputeOpenFor === tx.id && (
                            <div className="pt-2 space-y-2">
                              <input
                                type="text"
                                value={disputeReason}
                                onChange={(e) => setDisputeReason(e.target.value)}
                                placeholder="Describe the issue (min 5 characters)..."
                                className="w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#12203B] px-3 py-2 text-xs text-[#172B4D] dark:text-white"
                              />
                              <button
                                type="button"
                                disabled={
                                  disputeReason.trim().length < 5 || busyId === `${tx.id}:dispute`
                                }
                                onClick={() =>
                                  runAction(`${tx.id}:dispute`, async () => {
                                    await raiseDispute(tx.id, disputeReason.trim());
                                    setDisputeReason('');
                                    setDisputeOpenFor(null);
                                  })
                                }
                                className="px-4 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                              >
                                Submit Dispute &amp; Freeze Exchange
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Moderator Panel */}
          {user?.isModerator && modData && (
            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
                Moderator Review ({modData.disputes.filter((d) => d.status === 'OPEN').length} Open Disputes)
              </h2>
              <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-3">
                {modData.disputes.filter((d) => d.status === 'OPEN').length === 0 ? (
                  <p className="text-xs text-[#718096] dark:text-slate-400">No open disputes.</p>
                ) : (
                  modData.disputes
                    .filter((d) => d.status === 'OPEN')
                    .map((d) => (
                      <div
                        key={d.id}
                        className="p-3 rounded-xl bg-[#F4F8FF] dark:bg-[#0F1B33] space-y-2 text-xs"
                      >
                        <div className="font-bold text-[#172B4D] dark:text-white">
                          Dispute by {d.raised_by_name} &bull; {formatInr(d.amount)}
                        </div>
                        <p className="text-[#475569] dark:text-slate-300">{d.reason}</p>
                        <input
                          type="text"
                          value={modNote}
                          onChange={(e) => setModNote(e.target.value)}
                          placeholder="Resolution note..."
                          className="w-full rounded-lg border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#12203B] px-2.5 py-1.5 text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(`mod:${d.id}:comp`, () =>
                                resolveDispute(d.id, 'COMPLETED', modNote || 'Moderator completed')
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#16A36A] text-white font-semibold cursor-pointer"
                          >
                            Resolve Completed
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(`mod:${d.id}:canc`, () =>
                                resolveDispute(d.id, 'CANCELLED', modNote || 'Moderator cancelled')
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                          >
                            Resolve Cancelled
                          </button>
                        </div>
                      </div>
                    ))
                )}
              </div>

              {/* Misuse Detection Flags */}
              <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#172B4D] dark:text-white">
                    Flagged Users &amp; Misuse Alerts (
                    {modData.misuseFlags.filter((f) => f.review_status === 'OPEN').length} Open)
                  </div>
                  <button
                    type="button"
                    disabled={busyId === 'mod:scan'}
                    onClick={() =>
                      runAction('mod:scan', async () => {
                        const res = await runModeratorMisuseScan();
                        setActionStatus(
                          `Misuse scan complete: evaluated ${res.evaluatedUsers} active users, flagged ${res.flaggedUsers}.`
                        );
                        const updated = await fetchModeratorOverview();
                        setModData(updated);
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-[11px] font-semibold hover:bg-[#173B72] disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Run 24h Detection Scan
                  </button>
                </div>

                {modData.misuseFlags.length === 0 ? (
                  <p className="text-xs text-[#718096] dark:text-slate-400">
                    No misuse flags recorded.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {modData.misuseFlags.map((flag) => (
                      <div
                        key={flag.id}
                        className="p-3 rounded-xl bg-[#F4F8FF] dark:bg-[#0F1B33] space-y-1.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-bold text-[#172B4D] dark:text-white">
                            {flag.user_name} ({flag.user_email || flag.user_id}) &bull;{' '}
                            <span className="text-[#2563EB] dark:text-[#60A5FA]">
                              {flag.rule_code}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                flag.severity === 'HIGH'
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {flag.severity}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/70 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {flag.review_status}
                            </span>
                          </div>
                        </div>
                        <p className="text-[#475569] dark:text-slate-300">{flag.reason}</p>
                        {flag.evidence?.timestamps && flag.evidence.timestamps.length > 0 && (
                          <p className="text-[11px] text-[#718096] dark:text-slate-400">
                            Events: {flag.evidence.count ?? flag.evidence.timestamps.length} &bull; Latest:{' '}
                            {new Date(
                              flag.evidence.timestamps[flag.evidence.timestamps.length - 1]
                            ).toLocaleString()}
                          </p>
                        )}
                        {flag.review_status === 'OPEN' && (
                          <div className="flex gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                runAction(`flag:${flag.id}:rev`, async () => {
                                  await reviewModeratorMisuseFlag(flag.id, 'REVIEWED');
                                  const updated = await fetchModeratorOverview();
                                  setModData(updated);
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-[#16A36A] text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Mark Reviewed
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                runAction(`flag:${flag.id}:dis`, async () => {
                                  await reviewModeratorMisuseFlag(flag.id, 'DISMISSED');
                                  const updated = await fetchModeratorOverview();
                                  setModData(updated);
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-slate-600 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Admin-Only Security & Audit Logs */}
          {user?.isAdmin && (
            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
                Admin Security &amp; Audit Logs
              </h2>

              <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-3">
                <div className="text-xs font-bold text-[#172B4D] dark:text-white">
                  User Role Management ({adminUsers.length} Users)
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {adminUsers.map((u) => (
                    <div
                      key={u.id}
                      className="p-2.5 rounded-xl bg-[#F4F8FF] dark:bg-[#0F1B33] flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-bold text-[#172B4D] dark:text-white">
                          {u.fullName} ({u.email})
                        </div>
                        <div className="text-[11px] text-[#718096] dark:text-slate-400">
                          Role: {u.role} {u.isBlocked ? '• BLOCKED' : ''}
                          {u.maskedPhone ? ` • ${u.maskedPhone}` : ''}
                        </div>
                      </div>
                      <select
                        aria-label={`Role for ${u.email}`}
                        value={u.role}
                        onChange={(e) => {
                          const nextRole = e.target.value as UserRole;
                          runAction(`admin:role:${u.id}`, async () => {
                            await changeAdminUserRole(u.id, nextRole);
                            const [usersList, auditRes] = await Promise.all([
                              fetchAdminUsers(),
                              fetchAdminAuditLogs(1),
                            ]);
                            setAdminUsers(usersList);
                            setAuditLogs(auditRes.logs);
                          });
                        }}
                        className="rounded-lg border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#12203B] px-2 py-1 text-xs font-semibold"
                      >
                        <option value="STUDENT">STUDENT</option>
                        <option value="CAMPUS_MODERATOR">CAMPUS_MODERATOR</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-3">
                <div className="text-xs font-bold text-[#172B4D] dark:text-white">
                  Recent Audit Trail ({auditLogs.length})
                </div>
                {auditLogs.length === 0 ? (
                  <p className="text-xs text-[#718096] dark:text-slate-400">
                    No audit entries recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="p-2.5 rounded-xl bg-[#F4F8FF] dark:bg-[#0F1B33] text-xs space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[#172B4D] dark:text-white">
                            {log.action} &bull; {log.targetType}:{log.targetId}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              log.outcome === 'SUCCESS'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            }`}
                          >
                            {log.outcome}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#718096] dark:text-slate-400">
                          Actor: {log.actorUserId} ({log.actorRole}) &bull;{' '}
                          {new Date(log.createdAt).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Completed Transactions & Two-Way Ratings */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
                {t('transactions.historyTitle')} ({transactions.length})
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {([
                  { key: 'ALL', label: t('transactions.filterAll') },
                  { key: 'IN_PROGRESS', label: t('transactions.filterInProgress') },
                  { key: 'COMPLETED', label: t('transactions.filterCompleted') },
                  { key: 'CANCELLED', label: t('transactions.filterCancelled') },
                  { key: 'DISPUTED', label: t('transactions.filterDisputed') },
                ] as const).map((flt) => (
                  <button
                    key={flt.key}
                    type="button"
                    onClick={() => setHistoryFilter(flt.key)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                      historyFilter === flt.key
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] text-[#475569] dark:text-slate-300'
                    }`}
                  >
                    {flt.label}
                  </button>
                ))}
              </div>
            </div>

            {transactions.filter((tx) => {
              if (historyFilter === 'ALL') return true;
              if (historyFilter === 'IN_PROGRESS') {
                return ['MATCHED', 'ACCEPTED', 'UPI_SENT', 'CASH_HANDED_OVER', 'ACTIVE'].includes(tx.status);
              }
              return tx.status === historyFilter;
            }).length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-5 text-center text-xs text-[#718096] dark:text-slate-400">
                {t('transactions.noHistoryFilter')}
              </div>
            ) : (
              <div className="space-y-3">
                {transactions
                  .filter((tx) => {
                    if (historyFilter === 'ALL') return true;
                    if (historyFilter === 'IN_PROGRESS') {
                      return ['MATCHED', 'ACCEPTED', 'UPI_SENT', 'CASH_HANDED_OVER', 'ACTIVE'].includes(tx.status);
                    }
                    return tx.status === historyFilter;
                  })
                  .map((tx) => {
                    const draft = ratingDrafts[tx.id] ?? { rating: 5, comment: '' };
                    return (
                      <div
                        key={tx.id}
                        className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <UserAvatar preference={tx.otherParticipant.avatarPreference} size="sm" />
                            <div>
                              <div className="text-sm font-bold text-[#172B4D] dark:text-white">
                                {tx.otherParticipant.fullName} &bull; {formatInr(tx.amountInr)}
                              </div>
                              <div className="text-[11px] text-[#718096] dark:text-slate-400">
                                {tx.myRole === 'NEED_CASH' ? 'Received Cash' : 'Provided Cash'} &bull; Trust{' '}
                                {tx.otherParticipant.trustScore ?? 75}/100 &bull;{' '}
                                {new Date(tx.createdAt).toLocaleDateString()}
                              </div>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            {tx.status}
                          </span>
                        </div>

                        {tx.status === 'COMPLETED' && (
                          <div className="rounded-xl bg-[#F4F8FF] dark:bg-[#0F1B33] border border-[#DCEBFF] dark:border-[#1E355E] p-3 space-y-2 text-xs">
                            {tx.myRating ? (
                              <div className="flex items-center justify-between gap-2 text-emerald-700 dark:text-emerald-300 font-semibold">
                                <span>
                                  Your Rating: {'★'.repeat(tx.myRating.rating)} ({tx.myRating.rating}/5)
                                  {tx.myRating.comment ? ` — "${tx.myRating.comment}"` : ''}
                                </span>
                              </div>
                            ) : (
                              <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-[#172B4D] dark:text-white">
                                    Rate {tx.otherParticipant.firstName}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    {[1, 2, 3, 4, 5].map((star) => (
                                      <button
                                        key={star}
                                        type="button"
                                        onClick={() =>
                                          setRatingDrafts((p) => ({
                                            ...p,
                                            [tx.id]: { ...draft, rating: star },
                                          }))
                                        }
                                        aria-label={`Rate ${star} stars`}
                                        className="cursor-pointer"
                                      >
                                        <Star
                                          className={`w-4 h-4 ${
                                            star <= draft.rating
                                              ? 'fill-amber-400 text-amber-400'
                                              : 'text-slate-300 dark:text-slate-600'
                                          }`}
                                        />
                                      </button>
                                    ))}
                                  </div>
                                </div>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    value={draft.comment}
                                    onChange={(e) =>
                                      setRatingDrafts((p) => ({
                                        ...p,
                                        [tx.id]: { ...draft, comment: e.target.value },
                                      }))
                                    }
                                    placeholder="Optional feedback..."
                                    className="flex-1 rounded-lg border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#12203B] px-2.5 py-1.5 text-xs"
                                  />
                                  <button
                                    type="button"
                                    disabled={busyId === `rate:${tx.id}`}
                                    onClick={() =>
                                      runAction(`rate:${tx.id}`, async () => {
                                        await submitExchangeRating(
                                          tx.id,
                                          draft.rating,
                                          draft.comment.trim() || undefined
                                        );
                                        setActionStatus(t('transactions.ratingRecorded'));
                                      })
                                    }
                                    className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white font-bold cursor-pointer"
                                  >
                                    {t('transactions.submitRating')}
                                  </button>
                                </div>
                              </div>
                            )}

                            {tx.otherRating && (
                              <div className="pt-1 border-t border-[#DCEBFF] dark:border-[#1E355E] text-[11px] text-[#475569] dark:text-slate-300">
                                Rating received from {tx.otherParticipant.firstName}:{' '}
                                <span className="font-bold text-amber-600 dark:text-amber-400">
                                  {'★'.repeat(tx.otherRating.rating)} ({tx.otherRating.rating}/5)
                                </span>
                                {tx.otherRating.comment ? ` — "${tx.otherRating.comment}"` : ''}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </section>

          {/* Cancelled / Expired History */}
          {(closedTransactions.length > 0 || pastRequests.length > 0) && (
            <section className="space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
                Cancelled &amp; Expired History
              </h2>
              <div className="space-y-2">
                {closedTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="rounded-2xl bg-white/80 dark:bg-[#12203B]/70 border border-[#E5EDF8] dark:border-[#1E355E] px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-[#172B4D] dark:text-slate-200 font-medium">
                      Exchange with {tx.otherParticipant.fullName} ({formatInr(tx.amountInr)})
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {tx.status}
                    </span>
                  </div>
                ))}
                {pastRequests.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl bg-white/80 dark:bg-[#12203B]/70 border border-[#E5EDF8] dark:border-[#1E355E] px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-[#172B4D] dark:text-slate-200 font-medium">
                      {r.transaction_type === 'NEED_CASH' ? 'Need Cash' : 'Have Cash'} request (
                      {formatInr(r.amount)})
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {r.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
          {/* Help & Support / Report an Issue */}
          <SupportSection transactions={transactions} />
        </>
      )}

      {/* Exchange Terms Modal */}
      {showTermsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#172B4D]/45 backdrop-blur-xs p-4"
          onClick={() => setShowTermsModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#172B4D] dark:text-white">
                ONPay Exchange Terms
              </h3>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                aria-label="Close terms"
                className="p-1.5 rounded-lg text-[#718096] hover:bg-[#EAF2FF] dark:hover:bg-[#182B4D] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/40 p-3 text-xs font-bold text-amber-800 dark:text-amber-200">
              NEVER SHARE YOUR OTP BEFORE COMPLETING AND VERIFYING YOUR SIDE OF THE PAYMENT EXCHANGE.
            </div>

            <ul className="space-y-1.5 max-h-72 overflow-y-auto pr-1 text-xs text-[#475569] dark:text-slate-300">
              {EXCHANGE_TERMS_LIST.map((term) => (
                <li key={term} className="leading-relaxed">
                  {term}
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={() => setShowTermsModal(false)}
              className="w-full py-2.5 rounded-xl bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
