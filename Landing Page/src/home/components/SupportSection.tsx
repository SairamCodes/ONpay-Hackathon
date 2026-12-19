import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, LifeBuoy, Loader2, Send } from 'lucide-react';
import {
  addSupportTicketFollowup,
  createSupportTicket,
  fetchMySupportTickets,
} from '../services/onpayApi';
import type {
  SupportTicketCategory,
  SupportTicketRecord,
  TransactionRecord,
} from '../types/onpay';
import { formatInr } from '../utils/geo';

const CATEGORY_KEYS: SupportTicketCategory[] = [
  'CASH_HANDOVER',
  'UPI_COORDINATION',
  'USER_MISCONDUCT',
  'SUSPICIOUS_ACTIVITY',
  'INCORRECT_LISTING',
  'ACCOUNT_ISSUE',
  'OTHER',
];

export const SupportSection: React.FC<{ transactions: TransactionRecord[] }> = ({
  transactions,
}) => {
  const { t } = useTranslation();
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<SupportTicketCategory>('CASH_HANDOVER');
  const [transactionId, setTransactionId] = useState('');
  const [description, setDescription] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [followups, setFollowups] = useState<Record<string, string>>({});

  const loadTickets = useCallback(async () => {
    try {
      const list = await fetchMySupportTickets();
      setTickets(list);
    } catch {
      // keep existing
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (description.trim().length < 10) {
      setError('Please describe the issue in at least 10 characters.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const created = await createSupportTicket({
        category,
        transactionId: transactionId || undefined,
        description: description.trim(),
        evidenceNote: evidenceNote.trim() || undefined,
      });
      setDescription('');
      setEvidenceNote('');
      setTransactionId('');
      setSuccess(`Support ticket ${created.ticketCode} submitted.`);
      await loadTickets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit issue.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFollowup = async (ticketId: string) => {
    const text = (followups[ticketId] ?? '').trim();
    if (text.length < 3) return;
    setError(null);
    try {
      await addSupportTicketFollowup(ticketId, text);
      setFollowups((prev) => ({ ...prev, [ticketId]: '' }));
      await loadTickets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send follow-up.');
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <LifeBuoy className="w-4 h-4 text-[#2563EB]" />
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
          {t('support.title')}
        </h2>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] p-4 sm:p-5 space-y-3 text-xs shadow-xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-[#475569] dark:text-slate-300 mb-1">
              {t('support.category')}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
              className="w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 py-2 text-xs"
            >
              {CATEGORY_KEYS.map((cat) => (
                <option key={cat} value={cat}>
                  {t(`support.categories.${cat}`)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[#475569] dark:text-slate-300 mb-1">
              {t('support.relatedExchange')}
            </label>
            <select
              value={transactionId}
              onChange={(e) => setTransactionId(e.target.value)}
              className="w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 py-2 text-xs"
            >
              <option value="">{t('support.noneGeneral')}</option>
              {transactions.map((tx) => (
                <option key={tx.id} value={tx.id}>
                  {tx.otherParticipant.fullName} &bull; {formatInr(tx.amountInr)} ({tx.status})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block font-semibold text-[#475569] dark:text-slate-300 mb-1">
            {t('support.description')}
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('support.descriptionPlaceholder')}
            className="w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 py-2 text-xs"
          />
        </div>

        <div>
          <label className="block font-semibold text-[#475569] dark:text-slate-300 mb-1">
            {t('support.evidence')}
          </label>
          <input
            type="text"
            value={evidenceNote}
            onChange={(e) => setEvidenceNote(e.target.value)}
            placeholder={t('support.evidencePlaceholder')}
            className="w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 py-2 text-xs"
          />
        </div>

        {error && <p className="text-rose-600 dark:text-rose-400 font-medium">{error}</p>}
        {success && (
          <p className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
            <CheckCircle2 className="w-4 h-4" />
            {success}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white font-bold disabled:opacity-60 cursor-pointer"
        >
          {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          {t('support.submitReport')}
        </button>
      </form>

      {/* My Issues / My Disputes */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
          {t('support.myIssues')} ({tickets.length})
        </h3>
        {loading ? (
          <div className="rounded-2xl bg-white dark:bg-[#12203B] p-4 text-xs text-[#718096]">
            {t('common.loading')}
          </div>
        ) : tickets.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 text-xs text-[#718096]">
            {t('support.noTickets')}
          </div>
        ) : (
          tickets.map((ticket) => (
            <div
              key={ticket.id}
              className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#172B4D] dark:text-white">
                  {ticket.ticketCode} &bull; {t(`support.categories.${ticket.category}`, ticket.category.replaceAll('_', ' '))}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EAF2FF] text-[#2563EB] dark:bg-[#182B4D] dark:text-[#60A5FA]">
                  {ticket.status}
                </span>
              </div>
              <p className="text-[#475569] dark:text-slate-300">{ticket.description}</p>
              {ticket.adminResponse && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 p-2.5 text-emerald-800 dark:text-emerald-200">
                  <span className="font-bold">{t('support.adminResponse')}:</span> {ticket.adminResponse}
                </div>
              )}
              {(ticket.status === 'OPEN' || ticket.status === 'UNDER_REVIEW') && (
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={followups[ticket.id] ?? ''}
                    onChange={(e) =>
                      setFollowups((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                    }
                    placeholder={t('support.addFollowup')}
                    className="flex-1 rounded-lg border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleFollowup(ticket.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white font-semibold cursor-pointer"
                  >
                    {t('support.send')}
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
};
