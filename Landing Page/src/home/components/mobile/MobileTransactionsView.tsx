import React, { useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  ReceiptText,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  acceptMatch,
  acceptTransaction,
  cancelTransaction,
  cancelTransactionRequest,
  confirmTransactionCompletion,
  generateMyExchangeOtp,
  markCashHandedOver,
  markUpiSent,
  raiseDispute,
  submitExchangeRating,
} from '../../services/onpayApi';
import type {
  MatchSuggestion,
  TransactionRecord,
  TransactionRequestRecord,
} from '../../types/onpay';
import { formatDistance, formatInr } from '../../utils/geo';
import { UserAvatar } from '../UserAvatar';

interface MobileTransactionsViewProps {
  transactions: TransactionRecord[];
  requests: TransactionRequestRecord[];
  suggestions: MatchSuggestion[];
  loading: boolean;
  error: string | null;
  onRefresh: () => Promise<void> | void;
  onNavigateToAddUpi: (exchangeId: string) => void;
}

type MobileTxFilter = 'ALL' | 'PENDING' | 'COMPLETED' | 'CANCELLED' | 'FAILED';

const IN_PROGRESS_STATUSES = [
  'MATCHED',
  'ACCEPTED',
  'UPI_SENT',
  'CASH_HANDED_OVER',
  'ACTIVE',
];

function formatTxDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function getStatusBadge(status: string): { label: string; classes: string } {
  if (status === 'COMPLETED') {
    return {
      label: 'Completed',
      classes: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    };
  }
  if (status === 'CANCELLED') {
    return {
      label: 'Cancelled',
      classes: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    };
  }
  if (status === 'DISPUTED') {
    return {
      label: 'Disputed',
      classes: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    };
  }
  if (status === 'EXPIRED') {
    return {
      label: 'Expired / Failed',
      classes: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    };
  }
  return {
    label: status.replaceAll('_', ' '),
    classes: 'bg-[#EAF2FF] text-[#2563EB] dark:bg-[#182B4D] dark:text-[#60A5FA]',
  };
}

export const MobileTransactionsView: React.FC<MobileTransactionsViewProps> = ({
  transactions,
  requests,
  suggestions,
  loading,
  error,
  onRefresh,
  onNavigateToAddUpi,
}) => {
  const { t } = useTranslation();

  const [filter, setFilter] = useState<MobileTxFilter>('ALL');
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [termsAckMatch, setTermsAckMatch] = useState(false);
  const [termsAckTx, setTermsAckTx] = useState<Record<string, boolean>>({});
  const [myOtps, setMyOtps] = useState<Record<string, { code: string; expiresAt: string }>>({});
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [copiedTxId, setCopiedTxId] = useState<string | null>(null);
  const [disputeOpenFor, setDisputeOpenFor] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [ratingDrafts, setRatingDrafts] = useState<
    Record<string, { rating: number; comment: string }>
  >({});

  const pendingRequest = requests.find((r) => r.status === 'PENDING') ?? null;
  const pastRequests = requests.filter(
    (r) => r.status === 'CANCELLED' || r.status === 'EXPIRED'
  );

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (filter === 'ALL') return true;
      if (filter === 'PENDING') return IN_PROGRESS_STATUSES.includes(tx.status);
      if (filter === 'COMPLETED') return tx.status === 'COMPLETED';
      if (filter === 'CANCELLED') return tx.status === 'CANCELLED';
      if (filter === 'FAILED') {
        return tx.status === 'EXPIRED' || tx.status === 'DISPUTED';
      }
      return true;
    });
  }, [transactions, filter]);

  const filteredPastRequests = useMemo(() => {
    return pastRequests.filter((req) => {
      if (filter === 'ALL') return true;
      if (filter === 'CANCELLED') return req.status === 'CANCELLED';
      if (filter === 'FAILED') return req.status === 'EXPIRED';
      return false;
    });
  }, [pastRequests, filter]);

  const selectedTx = transactions.find((tx) => tx.id === selectedTxId) ?? null;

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

  // Detailed Transaction View (PhonePe-style detail screen)
  if (selectedTx) {
    const otherName = selectedTx.otherParticipant.fullName;
    const isCompleted = selectedTx.status === 'COMPLETED';
    const isCancelled = selectedTx.status === 'CANCELLED';
    const isExpired = selectedTx.status === 'EXPIRED';
    const isDisputed = selectedTx.status === 'DISPUTED';
    const isActive = IN_PROGRESS_STATUSES.includes(selectedTx.status);
    const badge = getStatusBadge(selectedTx.status);
    const myOtp = myOtps[selectedTx.id];
    const enteredOtp = otpInputs[selectedTx.id] ?? '';
    const iConfirmed = Boolean(selectedTx.myConfirmation.crossVerified);
    const otherConfirmed = Boolean(selectedTx.otherConfirmation.crossVerified);
    const ratingDraft = ratingDrafts[selectedTx.id] ?? { rating: 5, comment: '' };

    return (
      <div className="h-full flex flex-col overflow-hidden bg-[#F4F8FF] dark:bg-[#0B1426]">
        {/* Detail Top Bar */}
        <div className="shrink-0 px-3 py-2.5 bg-white dark:bg-[#12203B] border-b border-[#E5EDF8] dark:border-[#1E355E] flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSelectedTxId(null)}
            aria-label={t('common.back')}
            className="w-10 h-10 rounded-full hover:bg-[#EAF2FF] dark:hover:bg-[#182B4D] text-[#172B4D] dark:text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-sm font-bold text-[#172B4D] dark:text-white truncate">
              Transaction Details
            </h1>
            <p className="text-[11px] text-[#718096] dark:text-slate-400 truncate">
              ID: #{selectedTx.id.slice(0, 8)}
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${badge.classes}`}
          >
            {badge.label}
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4">
          {actionError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}

          {actionStatus && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-2xl border border-emerald-200 dark:border-emerald-700/40 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{actionStatus}</span>
            </div>
          )}

          {/* Amount & Participant Card */}
          <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-semibold text-[#718096] dark:text-slate-400">
                  {selectedTx.myRole === 'NEED_CASH'
                    ? 'You Need Cash (Pay UPI)'
                    : 'You Have Cash (Receive UPI)'}
                </span>
                <div className="text-2xl font-extrabold text-[#172B4D] dark:text-white tabular-nums mt-0.5">
                  {formatInr(selectedTx.amountInr)}
                </div>
              </div>
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                  isCompleted
                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-[#16A36A]'
                    : isDisputed || isExpired
                    ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-600'
                    : isCancelled
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                    : 'bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB]'
                }`}
              >
                {isCompleted ? (
                  <CheckCircle2 className="w-6 h-6" />
                ) : isDisputed || isExpired ? (
                  <AlertTriangle className="w-6 h-6" />
                ) : isCancelled ? (
                  <XCircle className="w-6 h-6" />
                ) : (
                  <Clock className="w-6 h-6" />
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-[#E5EDF8] dark:border-[#1E355E] flex items-center gap-3">
              <UserAvatar
                preference={selectedTx.otherParticipant.avatarPreference}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-[#172B4D] dark:text-white truncate">
                  {otherName}
                </div>
                <div className="text-[11px] text-[#718096] dark:text-slate-400 truncate">
                  {selectedTx.otherParticipant.campus} &bull;{' '}
                  {formatDistance(selectedTx.distanceMeters)}
                </div>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-2.5 pt-2 text-xs">
              <div className="rounded-xl bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 py-2">
                <dt className="text-[10px] text-[#718096] dark:text-slate-400">Created</dt>
                <dd className="font-semibold text-[#172B4D] dark:text-white mt-0.5">
                  {formatTxDate(selectedTx.createdAt)}
                </dd>
              </div>
              <div className="rounded-xl bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 py-2">
                <dt className="text-[10px] text-[#718096] dark:text-slate-400">
                  {isCompleted ? 'Completed' : 'Last Updated'}
                </dt>
                <dd className="font-semibold text-[#172B4D] dark:text-white mt-0.5">
                  {formatTxDate(selectedTx.completedAt || selectedTx.updatedAt)}
                </dd>
              </div>
            </dl>
          </div>

          {/* Active Exchange Workflow Controls */}
          {isActive && (
            <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-4 shadow-xs">
              {/* Private OTP Box */}
              <div className="rounded-2xl bg-[#F4F8FF] dark:bg-[#0F1B33] border border-[#DCEBFF] dark:border-[#1E355E] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#172B4D] dark:text-white">
                    <KeyRound className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
                    <span>Your Private OTP</span>
                  </div>
                  <button
                    type="button"
                    disabled={selectedTx.myOtpStatus?.used || busyId === `${selectedTx.id}:myotp`}
                    onClick={() =>
                      runAction(`${selectedTx.id}:myotp`, async () => {
                        const res = await generateMyExchangeOtp(selectedTx.id);
                        setMyOtps((prev) => ({
                          ...prev,
                          [selectedTx.id]: { code: res.myOtp, expiresAt: res.expiresAt },
                        }));
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] text-[11px] font-bold text-[#2563EB] dark:text-[#60A5FA] disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    {myOtp || selectedTx.myOtpStatus?.generated ? 'Regenerate' : 'Generate OTP'}
                  </button>
                </div>

                {myOtp ? (
                  <div className="text-2xl font-extrabold tracking-[0.35em] text-[#2563EB] dark:text-[#60A5FA] tabular-nums">
                    {myOtp.code}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#718096] dark:text-slate-400">
                    {selectedTx.myOtpStatus?.used
                      ? 'Your OTP has been verified by the other participant.'
                      : 'Tap Generate OTP when ready to verify.'}
                  </p>
                )}
              </div>

              {selectedTx.status === 'MATCHED' && (
                <div className="space-y-3">
                  <label className="flex items-start gap-2.5 text-xs text-[#475569] dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(termsAckTx[selectedTx.id])}
                      onChange={(e) =>
                        setTermsAckTx((prev) => ({
                          ...prev,
                          [selectedTx.id]: e.target.checked,
                        }))
                      }
                      className="mt-0.5 rounded border-[#DCEBFF]"
                    />
                    <span>I acknowledge the ONPay Exchange Terms and safety guidelines.</span>
                  </label>
                  <button
                    type="button"
                    disabled={!termsAckTx[selectedTx.id] || busyId === `${selectedTx.id}:accept`}
                    onClick={() =>
                      runAction(`${selectedTx.id}:accept`, () =>
                        acceptTransaction(selectedTx.id, true).then(() => {})
                      )
                    }
                    className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    Accept Exchange Terms
                  </button>
                </div>
              )}

              {selectedTx.status === 'ACCEPTED' && (
                <div className="space-y-3">
                  {!selectedTx.cashProviderHasUpi ? (
                    <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/40 p-3.5 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-200">
                        <Wallet className="w-4 h-4 shrink-0" />
                        <span>UPI ID required to continue</span>
                      </div>
                      {selectedTx.myRole === 'HAVE_CASH' ? (
                        <button
                          type="button"
                          onClick={() => onNavigateToAddUpi(selectedTx.id)}
                          className="w-full min-h-[42px] rounded-xl bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
                        >
                          Add UPI ID in Profile
                        </button>
                      ) : (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300">
                          Waiting for {otherName} to add their UPI ID.
                        </p>
                      )}
                    </div>
                  ) : selectedTx.myRole === 'NEED_CASH' &&
                    selectedTx.testUpiUri &&
                    selectedTx.testUpiId ? (
                    <div className="space-y-3">
                      <div className="flex flex-col items-center gap-3 bg-[#F4F8FF] dark:bg-[#0F1B33] p-4 rounded-2xl border border-[#DCEBFF] dark:border-[#1E355E]">
                        <div className="p-2.5 bg-white rounded-xl border border-slate-200">
                          <QRCodeSVG value={selectedTx.testUpiUri} size={120} />
                        </div>
                        <div className="text-center space-y-1">
                          <div className="text-xs font-bold text-[#172B4D] dark:text-white">
                            Pay {formatInr(selectedTx.amountInr)} to {otherName}
                          </div>
                          <div className="text-[11px] font-mono text-[#2563EB] dark:text-[#60A5FA]">
                            {selectedTx.testUpiId}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 w-full">
                          <button
                            type="button"
                            onClick={() => handleCopyUpi(selectedTx.id, selectedTx.testUpiId!)}
                            className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] text-[#2563EB] dark:text-[#60A5FA] text-xs font-bold cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            {copiedTxId === selectedTx.id ? 'Copied' : 'Copy UPI'}
                          </button>
                          <a
                            href={selectedTx.testUpiUri}
                            className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] text-white text-xs font-bold"
                          >
                            <span>Open UPI</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busyId === `${selectedTx.id}:upi`}
                        onClick={() =>
                          runAction(`${selectedTx.id}:upi`, () =>
                            markUpiSent(selectedTx.id).then(() => {})
                          )
                        }
                        className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        {t('transactions.markUpiSent')}
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-[#718096] dark:text-slate-300">
                      Your UPI ID ({selectedTx.testUpiId}) is ready. Waiting for {otherName} to
                      send UPI payment.
                    </p>
                  )}
                </div>
              )}

              {selectedTx.status === 'UPI_SENT' && (
                <div>
                  {selectedTx.myRole === 'HAVE_CASH' ? (
                    <button
                      type="button"
                      disabled={busyId === `${selectedTx.id}:cash`}
                      onClick={() =>
                        runAction(`${selectedTx.id}:cash`, () =>
                          markCashHandedOver(selectedTx.id).then(() => {})
                        )
                      }
                      className="w-full min-h-[44px] rounded-xl bg-[#16A36A] hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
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

              {(selectedTx.status === 'CASH_HANDED_OVER' || selectedTx.status === 'ACTIVE') && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#172B4D] dark:text-slate-200">
                    <ShieldCheck className="w-4 h-4 text-[#16A36A]" />
                    <span>Enter {otherName}&apos;s 6-digit OTP to confirm</span>
                  </div>

                  {iConfirmed ? (
                    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-700/40 px-3 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      Your confirmation is recorded. Waiting for {otherName}.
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
                            [selectedTx.id]: e.target.value.replace(/\D/g, '').slice(0, 6),
                          }))
                        }
                        placeholder="6-digit OTP"
                        className="flex-1 min-h-[44px] rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 text-sm font-bold tracking-widest text-[#172B4D] dark:text-white"
                      />
                      <button
                        type="button"
                        disabled={
                          enteredOtp.length !== 6 || busyId === `${selectedTx.id}:confirm`
                        }
                        onClick={() =>
                          runAction(`${selectedTx.id}:confirm`, async () => {
                            const res = await confirmTransactionCompletion(
                              selectedTx.id,
                              enteredOtp
                            );
                            setActionStatus(res.message);
                          })
                        }
                        className="px-4 min-h-[44px] rounded-xl bg-[#16A36A] hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                      >
                        Verify
                      </button>
                    </div>
                  )}

                  <div className="text-[11px] text-[#718096] dark:text-slate-400">
                    You: {iConfirmed ? 'Verified ✓' : 'Pending'} &bull; {otherName}:{' '}
                    {otherConfirmed ? 'Verified ✓' : 'Pending'}
                  </div>
                </div>
              )}

              {/* Dispute / Cancel */}
              <div className="pt-3 border-t border-[#E5EDF8] dark:border-[#1E355E] flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setDisputeOpenFor((v) => (v === selectedTx.id ? null : selectedTx.id))
                  }
                  className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>{t('transactions.raiseDispute')}</span>
                </button>

                {['MATCHED', 'ACCEPTED', 'UPI_SENT', 'ACTIVE'].includes(selectedTx.status) && (
                  <button
                    type="button"
                    disabled={busyId === `${selectedTx.id}:cancel`}
                    onClick={() =>
                      runAction(`${selectedTx.id}:cancel`, () =>
                        cancelTransaction(selectedTx.id).then(() => {})
                      )
                    }
                    className="text-rose-600 dark:text-rose-400 font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {t('transactions.cancelExchange')}
                  </button>
                )}
              </div>

              {disputeOpenFor === selectedTx.id && (
                <div className="space-y-2 pt-1">
                  <input
                    type="text"
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    placeholder="Describe the issue (min 5 chars)..."
                    className="w-full min-h-[42px] rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 text-xs text-[#172B4D] dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={
                      disputeReason.trim().length < 5 || busyId === `${selectedTx.id}:dispute`
                    }
                    onClick={() =>
                      runAction(`${selectedTx.id}:dispute`, async () => {
                        await raiseDispute(selectedTx.id, disputeReason.trim());
                        setDisputeReason('');
                        setDisputeOpenFor(null);
                      })
                    }
                    className="w-full min-h-[42px] rounded-xl bg-rose-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    Submit Dispute
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Dispute Info */}
          {isDisputed && selectedTx.dispute && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>Exchange Frozen — Dispute Open</span>
              </div>
              <p>Reason: {selectedTx.dispute.reason}</p>
            </div>
          )}

          {/* Rating for Completed Transaction */}
          {isCompleted && (
            <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-3">
              {selectedTx.myRating ? (
                <div className="text-xs text-[#475569] dark:text-slate-300">
                  <span className="font-bold text-[#172B4D] dark:text-white">
                    Your Rating: {selectedTx.myRating.rating}/5 ★
                  </span>
                  {selectedTx.myRating.comment && (
                    <p className="mt-1 italic">&ldquo;{selectedTx.myRating.comment}&rdquo;</p>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-[#172B4D] dark:text-white">
                    Rate {otherName}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() =>
                          setRatingDrafts((prev) => ({
                            ...prev,
                            [selectedTx.id]: { ...ratingDraft, rating: star },
                          }))
                        }
                        className="p-1.5 cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            star <= ratingDraft.rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300 dark:text-slate-600'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={ratingDraft.comment}
                    onChange={(e) =>
                      setRatingDrafts((prev) => ({
                        ...prev,
                        [selectedTx.id]: { ...ratingDraft, comment: e.target.value },
                      }))
                    }
                    placeholder="Optional feedback..."
                    className="w-full min-h-[42px] rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 text-xs text-[#172B4D] dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={busyId === `${selectedTx.id}:rate`}
                    onClick={() =>
                      runAction(`${selectedTx.id}:rate`, () =>
                        submitExchangeRating(
                          selectedTx.id,
                          ratingDraft.rating,
                          ratingDraft.comment.trim() || undefined
                        ).then(() => {})
                      )
                    }
                    className="w-full min-h-[42px] rounded-xl bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
                  >
                    Submit Rating
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // PhonePe-inspired Transaction History List
  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header + Filter Strip */}
      <div className="shrink-0 px-4 pt-3.5 pb-3 bg-white dark:bg-[#12203B] border-b border-[#E5EDF8] dark:border-[#1E355E] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-bold text-[#172B4D] dark:text-white">
              {t('transactions.title')}
            </h1>
            <p className="text-[11px] text-[#718096] dark:text-slate-400">
              {transactions.length} exchanges recorded
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRefresh()}
            aria-label="Refresh transactions"
            className="w-9 h-9 rounded-full bg-[#F4F8FF] dark:bg-[#182B4D] border border-[#E5EDF8] dark:border-[#1E355E] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { key: 'ALL', label: 'All' },
              { key: 'PENDING', label: 'Pending' },
              { key: 'COMPLETED', label: 'Completed' },
              { key: 'CANCELLED', label: 'Cancelled' },
              { key: 'FAILED', label: 'Failed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer min-h-[32px] ${
                filter === tab.key
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'bg-[#F4F8FF] dark:bg-[#0F1B33] border border-[#E5EDF8] dark:border-[#1E355E] text-[#475569] dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3">
        {(error || actionError) && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError || error}</span>
          </div>
        )}

        {/* Active Pending Request & Match Suggestions */}
        {pendingRequest && (filter === 'ALL' || filter === 'PENDING') && (
          <div className="space-y-2.5">
            <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] p-3.5 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EAF2FF] text-[#2563EB] dark:bg-[#182B4D] dark:text-[#60A5FA]">
                    {pendingRequest.transaction_type === 'NEED_CASH'
                      ? t('actions.needCash')
                      : t('actions.haveCash')}
                  </span>
                  <span className="text-sm font-extrabold text-[#172B4D] dark:text-white">
                    {formatInr(pendingRequest.amount)}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                  PENDING
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-[#718096] dark:text-slate-400">
                <span>Expires {formatTxDate(pendingRequest.expires_at)}</span>
                <button
                  type="button"
                  disabled={busyId === `${pendingRequest.id}:cancel`}
                  onClick={() =>
                    runAction(`${pendingRequest.id}:cancel`, () =>
                      cancelTransactionRequest(pendingRequest.id).then(() => {})
                    )
                  }
                  className="text-rose-600 dark:text-rose-400 font-bold cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>

            {suggestions.length > 0 && (
              <div className="rounded-2xl bg-[#EAF2FF]/70 dark:bg-[#182B4D]/70 border border-[#BFDBFE] dark:border-[#2563EB]/40 p-3 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#172B4D] dark:text-white">
                  <Sparkles className="w-4 h-4 text-[#2563EB]" />
                  <span>Top Match Suggestions ({suggestions.length})</span>
                </div>

                <label className="flex items-center gap-2 text-[11px] text-[#475569] dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={termsAckMatch}
                    onChange={(e) => setTermsAckMatch(e.target.checked)}
                    className="rounded border-[#DCEBFF]"
                  />
                  <span>I agree to the ONPay Exchange Terms</span>
                </label>

                <div className="space-y-2">
                  {suggestions.map((s) => (
                    <div
                      key={s.requestId}
                      className="rounded-xl bg-white dark:bg-[#12203B] p-2.5 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar preference={s.avatarPreference} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#172B4D] dark:text-white truncate">
                            {s.displayName}
                          </div>
                          <div className="text-[11px] text-[#718096] dark:text-slate-400 truncate">
                            {formatInr(s.amountInr)} &bull; {formatDistance(s.distanceMeters)}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!termsAckMatch || busyId === `${s.requestId}:match`}
                        onClick={() =>
                          runAction(`${s.requestId}:match`, () =>
                            acceptMatch(s.requestId, true).then(() => {})
                          )
                        }
                        className="px-3 py-2 rounded-xl bg-[#2563EB] text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        Accept
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {loading && transactions.length === 0 && requests.length === 0 ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#718096]">
            <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
            <span>Loading transactions...</span>
          </div>
        ) : filteredTransactions.length === 0 && filteredPastRequests.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-8 text-center space-y-2 mt-4">
            <ReceiptText className="w-8 h-8 text-[#2563EB] mx-auto opacity-75" />
            <p className="text-sm font-bold text-[#172B4D] dark:text-white">
              No transactions found
            </p>
            <p className="text-xs text-[#718096] dark:text-slate-400">
              {t('transactions.noHistoryFilter')}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredTransactions.map((tx) => {
              const badge = getStatusBadge(tx.status);
              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => setSelectedTxId(tx.id)}
                  className="w-full text-left rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-3.5 flex items-center gap-3 hover:border-[#2563EB]/40 active:scale-[0.99] transition-all cursor-pointer shadow-2xs"
                >
                  <UserAvatar
                    preference={tx.otherParticipant.avatarPreference}
                    size="md"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#172B4D] dark:text-white truncate">
                        {tx.otherParticipant.fullName}
                      </span>
                      <span className="text-sm font-extrabold text-[#172B4D] dark:text-white tabular-nums shrink-0">
                        {formatInr(tx.amountInr)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-1">
                      <span className="text-[11px] text-[#718096] dark:text-slate-400 truncate">
                        {formatTxDate(tx.completedAt || tx.createdAt)}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8]" />
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}

            {filteredPastRequests.map((req) => {
              const badge = getStatusBadge(req.status);
              return (
                <div
                  key={req.id}
                  className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-3.5 flex items-center justify-between gap-3 opacity-85"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#172B4D] dark:text-white">
                      {req.transaction_type === 'NEED_CASH'
                        ? t('actions.needCash')
                        : t('actions.haveCash')}{' '}
                      Request
                    </div>
                    <div className="text-[11px] text-[#718096] dark:text-slate-400 mt-0.5">
                      {formatTxDate(req.created_at)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold text-[#172B4D] dark:text-white tabular-nums">
                      {formatInr(req.amount)}
                    </div>
                    <span
                      className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
