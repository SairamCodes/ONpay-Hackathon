import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  HelpCircle,
  LifeBuoy,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  HELP_CATEGORIES,
  HELP_FAQS,
  SUPPORT_CATEGORY_OPTIONS,
  type HelpArticle,
  type HelpCategoryId,
} from '../../data/helpCentreData';
import {
  createSupportTicket,
  fetchMySupportTickets,
  fetchSupportTicketDetails,
  replyToSupportTicket,
} from '../../services/onpayApi';
import type {
  SupportTicketCategory,
  SupportTicketRecord,
  SupportTicketReply,
  SupportTicketStatus,
  TransactionRecord,
} from '../../types/onpay';
import { formatInr } from '../../utils/geo';

export type SupportCentreTab = 'browse' | 'contact' | 'requests';

interface MobileHelpSupportViewProps {
  transactions?: TransactionRecord[];
  initialTransactionId?: string | null;
  initialTab?: SupportCentreTab;
  onBack: () => void;
}

const CATEGORY_ICONS: Record<HelpCategoryId, React.FC<{ className?: string }>> = {
  authentication: Lock,
  location: MapPin,
  transactions: FileText,
  upi: CreditCard,
  account: UserCheck,
};

const TRANSACTION_RELATED_CATEGORIES = new Set<SupportTicketCategory>([
  'CASH_HANDOVER',
  'UPI_COORDINATION',
  'TRANSACTIONS',
  'SAFETY_DISPUTE',
]);

function formatStatusLabel(status: SupportTicketStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case 'OPEN':
      return {
        label: 'Open',
        classes:
          'bg-[#EAF2FF] text-[#2563EB] dark:bg-[#182B4D] dark:text-[#60A5FA]',
      };
    case 'UNDER_REVIEW':
      return {
        label: 'In Progress',
        classes:
          'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
      };
    case 'RESOLVED':
      return {
        label: 'Resolved',
        classes:
          'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
      };
    case 'REJECTED':
      return {
        label: 'Closed',
        classes:
          'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
      };
  }
}

function formatCategoryLabel(cat: SupportTicketCategory): string {
  const found = SUPPORT_CATEGORY_OPTIONS.find((opt) => opt.value === cat);
  if (found) return found.label;
  return cat.replaceAll('_', ' ');
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const MobileHelpSupportView: React.FC<MobileHelpSupportViewProps> = ({
  transactions = [],
  initialTransactionId = null,
  initialTab = 'browse',
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<SupportCentreTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<HelpCategoryId | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<HelpArticle | null>(null);
  const [openFaqId, setOpenFaqId] = useState<string | null>(HELP_FAQS[0]?.id ?? null);

  // Contact Support Form state
  const defaultTx = useMemo(() => {
    if (initialTransactionId) {
      return transactions.find((t) => t.id === initialTransactionId) ?? null;
    }
    return (
      transactions.find((t) =>
        ['MATCHED', 'ACCEPTED', 'UPI_SENT', 'CASH_HANDED_OVER', 'DISPUTED', 'ACTIVE'].includes(
          t.status
        )
      ) ?? null
    );
  }, [initialTransactionId, transactions]);

  const [category, setCategory] = useState<SupportTicketCategory>('CASH_HANDOVER');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [transactionId, setTransactionId] = useState<string>(defaultTx?.id ?? '');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedTicket, setSubmittedTicket] = useState<SupportTicketRecord | null>(null);

  // My Support Requests state
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [ticketsError, setTicketsError] = useState<string | null>(null);

  // Selected Ticket Detail state
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [activeTicket, setActiveTicket] = useState<SupportTicketRecord | null>(null);
  const [activeReplies, setActiveReplies] = useState<SupportTicketReply[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const selectedTransaction = useMemo(
    () => transactions.find((t) => t.id === transactionId) ?? null,
    [transactions, transactionId]
  );

  const loadTickets = useCallback(async () => {
    setLoadingTickets(true);
    setTicketsError(null);
    try {
      const list = await fetchMySupportTickets();
      setTickets(list);
    } catch (err: unknown) {
      setTicketsError(
        err instanceof Error ? err.message : 'Unable to load your support requests.'
      );
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const openTicketDetail = useCallback(async (ticketId: string) => {
    setActiveTicketId(ticketId);
    setLoadingDetail(true);
    setDetailError(null);
    try {
      const data = await fetchSupportTicketDetails(ticketId);
      setActiveTicket(data.ticket);
      setActiveReplies(data.replies);
    } catch (err: unknown) {
      setDetailError(
        err instanceof Error ? err.message : 'Unable to load ticket conversation.'
      );
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const handleOpenContact = useCallback(
    (opts?: {
      category?: SupportTicketCategory;
      subject?: string;
      urgent?: boolean;
    }) => {
      if (opts?.category) setCategory(opts.category);
      if (opts?.subject) setSubject(opts.subject);
      if (opts?.urgent !== undefined) setIsUrgent(opts.urgent);
      if (
        (opts?.urgent || (opts?.category && TRANSACTION_RELATED_CATEGORIES.has(opts.category))) &&
        !transactionId &&
        defaultTx
      ) {
        setTransactionId(defaultTx.id);
      }
      setSubmittedTicket(null);
      setFormError(null);
      setSelectedArticle(null);
      setActiveTab('contact');
    },
    [defaultTx, transactionId]
  );

  const handleCategoryChange = (nextCat: SupportTicketCategory) => {
    setCategory(nextCat);
    if (nextCat === 'SAFETY_DISPUTE') {
      setIsUrgent(true);
    }
    if (TRANSACTION_RELATED_CATEGORIES.has(nextCat) && !transactionId && defaultTx) {
      setTransactionId(defaultTx.id);
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSubject = subject.trim().replace(/\s+/g, ' ');
    const cleanDesc = description.trim();
    const cleanNote = evidenceNote.trim();

    if (cleanSubject.length < 3 || cleanSubject.length > 140) {
      setFormError('Please enter a subject between 3 and 140 characters.');
      return;
    }
    if (cleanDesc.length < 10 || cleanDesc.length > 2000) {
      setFormError('Please describe the issue in at least 10 characters.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setSubmittedTicket(null);
    try {
      const created = await createSupportTicket({
        category,
        subject: cleanSubject,
        transactionId: transactionId || undefined,
        description: cleanDesc,
        evidenceNote: cleanNote || undefined,
        isUrgent,
      });
      setSubmittedTicket(created);
      setSubject('');
      setDescription('');
      setEvidenceNote('');
      setIsUrgent(false);
      await loadTickets();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to submit your support request.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicketId) return;
    const clean = replyText.trim();
    if (clean.length < 2) {
      setDetailError('Please enter at least 2 characters.');
      return;
    }
    setSendingReply(true);
    setDetailError(null);
    try {
      const res = await replyToSupportTicket(activeTicketId, clean);
      setActiveReplies((prev) => [...prev, res.reply]);
      setActiveTicket(res.ticket);
      setReplyText('');
      await loadTickets();
    } catch (err: unknown) {
      setDetailError(err instanceof Error ? err.message : 'Failed to send reply.');
    } finally {
      setSendingReply(false);
    }
  };

  // Search filtering
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchingArticles = useMemo(() => {
    if (!normalizedQuery) return [];
    return HELP_CATEGORIES.flatMap((cat) =>
      cat.articles
        .filter(
          (art) =>
            art.title.toLowerCase().includes(normalizedQuery) ||
            art.problemDescription.toLowerCase().includes(normalizedQuery) ||
            art.possibleReasons.some((r) => r.toLowerCase().includes(normalizedQuery)) ||
            art.stepByStepSolution.some((s) => s.toLowerCase().includes(normalizedQuery))
        )
        .map((art) => ({ ...art, categoryTitle: cat.title }))
    );
  }, [normalizedQuery]);

  const matchingFaqs = useMemo(() => {
    if (!normalizedQuery) return HELP_FAQS;
    return HELP_FAQS.filter(
      (faq) =>
        faq.question.toLowerCase().includes(normalizedQuery) ||
        faq.answer.toLowerCase().includes(normalizedQuery) ||
        faq.tags.some((tag) => tag.toLowerCase().includes(normalizedQuery))
    );
  }, [normalizedQuery]);

  const activeHelpCategory = useMemo(
    () => HELP_CATEGORIES.find((c) => c.id === selectedCategoryId) ?? null,
    [selectedCategoryId]
  );

  // Article Detail View
  if (selectedArticle) {
    return (
      <div className="px-4 py-4 space-y-4">
        <button
          type="button"
          onClick={() => setSelectedArticle(null)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] dark:text-[#60A5FA] min-h-[36px] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Help &amp; Support</span>
        </button>

        <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-4 shadow-xs">
          <div className="space-y-1">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#EAF2FF] dark:bg-[#182B4D] text-[10px] font-bold text-[#2563EB] dark:text-[#60A5FA]">
              {HELP_CATEGORIES.find((c) => c.id === selectedArticle.categoryId)?.title}
            </span>
            <h1 className="text-base font-bold text-[#172B4D] dark:text-white">
              {selectedArticle.title}
            </h1>
          </div>

          <section className="space-y-1.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
              Problem description
            </h2>
            <p className="text-xs leading-relaxed text-[#475569] dark:text-slate-300">
              {selectedArticle.problemDescription}
            </p>
          </section>

          <section className="space-y-1.5 rounded-2xl bg-[#F4F8FF] dark:bg-[#0F1B33] border border-[#E5EDF8] dark:border-[#1E355E] p-3.5">
            <h2 className="text-xs font-bold text-[#172B4D] dark:text-white">
              Possible reasons
            </h2>
            <ul className="list-disc pl-4 space-y-1 text-xs text-[#475569] dark:text-slate-300">
              {selectedArticle.possibleReasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-xs font-bold text-[#172B4D] dark:text-white">
              Step-by-step solution
            </h2>
            <ol className="space-y-2">
              {selectedArticle.stepByStepSolution.map((step, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-xs text-[#475569] dark:text-slate-300"
                >
                  <span className="w-5 h-5 rounded-full bg-[#2563EB] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 p-3.5 space-y-1">
            <h2 className="text-xs font-bold text-amber-900 dark:text-amber-200">
              If the issue continues
            </h2>
            <p className="text-xs leading-relaxed text-amber-800 dark:text-amber-300">
              {selectedArticle.ifIssueContinues}
            </p>
          </section>

          <button
            type="button"
            onClick={() =>
              handleOpenContact({
                category: selectedArticle.suggestedTicketCategory,
                subject: selectedArticle.title,
                urgent: selectedArticle.suggestedTicketCategory === 'SAFETY_DISPUTE',
              })
            }
            className="w-full min-h-[44px] rounded-2xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <LifeBuoy className="w-4 h-4" />
            <span>Contact Support About This</span>
          </button>
        </div>
      </div>
    );
  }

  // Ticket Conversation Detail View
  if (activeTab === 'requests' && activeTicketId) {
    const statusBadge = activeTicket ? formatStatusLabel(activeTicket.status) : null;
    const canReply =
      activeTicket &&
      (activeTicket.status === 'OPEN' || activeTicket.status === 'UNDER_REVIEW');

    return (
      <div className="px-4 py-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTicketId(null);
              setActiveTicket(null);
              setActiveReplies([]);
              setDetailError(null);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] dark:text-[#60A5FA] min-h-[36px] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>All Support Requests</span>
          </button>

          <button
            type="button"
            onClick={() => openTicketDetail(activeTicketId)}
            disabled={loadingDetail}
            aria-label="Refresh ticket conversation"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] text-[11px] font-semibold text-[#172B4D] dark:text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDetail ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {loadingDetail && !activeTicket ? (
          <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-6 flex items-center justify-center gap-2 text-xs text-[#718096]">
            <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
            <span>Loading conversation...</span>
          </div>
        ) : activeTicket ? (
          <div className="space-y-3">
            <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-3 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-extrabold text-[#2563EB] dark:text-[#60A5FA]">
                      {activeTicket.ticketCode}
                    </span>
                    {activeTicket.isUrgent && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                        URGENT
                      </span>
                    )}
                  </div>
                  <h2 className="text-sm font-bold text-[#172B4D] dark:text-white mt-0.5">
                    {activeTicket.subject || formatCategoryLabel(activeTicket.category)}
                  </h2>
                  <p className="text-[11px] text-[#718096] dark:text-slate-400">
                    {formatCategoryLabel(activeTicket.category)} &bull;{' '}
                    {formatDateTime(activeTicket.createdAt)}
                  </p>
                </div>
                {statusBadge && (
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${statusBadge.classes}`}
                  >
                    {statusBadge.label}
                  </span>
                )}
              </div>

              {activeTicket.transactionId && (
                <div className="rounded-2xl bg-[#F4F8FF] dark:bg-[#0F1B33] border border-[#DCEBFF] dark:border-[#1E355E] px-3 py-2 text-[11px] flex items-center justify-between gap-2">
                  <span className="text-[#475569] dark:text-slate-300 truncate">
                    Exchange ID: <strong className="font-mono">{activeTicket.transactionId.slice(0, 8)}...</strong>
                  </span>
                  {activeTicket.transactionStatusSnapshot && (
                    <span className="px-2 py-0.5 rounded-full bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA] text-[10px] font-bold shrink-0">
                      {activeTicket.transactionStatusSnapshot}
                    </span>
                  )}
                </div>
              )}

              <div className="rounded-2xl bg-[#F8FBFF] dark:bg-[#0F1B33] border border-[#E5EDF8] dark:border-[#1E355E] p-3 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
                  Initial Report
                </span>
                <p className="text-xs text-[#172B4D] dark:text-slate-200 whitespace-pre-wrap">
                  {activeTicket.description}
                </p>
                {activeTicket.evidenceNote && (
                  <p className="text-[11px] text-[#718096] dark:text-slate-400 pt-1">
                    Reference: {activeTicket.evidenceNote}
                  </p>
                )}
              </div>
            </div>

            {/* Replies Thread */}
            <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-3 shadow-xs">
              <h3 className="text-xs font-bold text-[#172B4D] dark:text-white">
                Conversation ({activeReplies.length})
              </h3>

              {activeReplies.length === 0 ? (
                <p className="text-xs text-[#718096] dark:text-slate-400 py-2">
                  No replies yet. Our support team will respond here, or you can add more details below.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {activeReplies.map((reply) => {
                    const isSupport = reply.senderRole === 'ADMIN';
                    return (
                      <div
                        key={reply.id}
                        className={`rounded-2xl p-3 text-xs space-y-1 ${
                          isSupport
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40'
                            : 'bg-[#EAF2FF]/70 dark:bg-[#182B4D] border border-[#DCEBFF] dark:border-[#1E355E]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[11px] font-bold ${
                              isSupport
                                ? 'text-emerald-800 dark:text-emerald-300'
                                : 'text-[#2563EB] dark:text-[#60A5FA]'
                            }`}
                          >
                            {isSupport ? 'ONPay Support' : 'You'}
                          </span>
                          <span className="text-[10px] text-[#718096] dark:text-slate-400">
                            {formatDateTime(reply.createdAt)}
                          </span>
                        </div>
                        <p className="text-[#172B4D] dark:text-slate-100 whitespace-pre-wrap">
                          {reply.message}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {detailError && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {detailError}
                </p>
              )}

              {canReply ? (
                <form onSubmit={handleSendReply} className="space-y-2 pt-1">
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a reply (never include UPI PIN, OTP, or passwords)..."
                    maxLength={2000}
                    className="w-full rounded-2xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 py-2.5 text-xs text-[#172B4D] dark:text-white placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply}
                    className="w-full min-h-[42px] rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    {sendingReply ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>Send Reply</span>
                  </button>
                </form>
              ) : (
                <p className="text-[11px] text-[#718096] dark:text-slate-400 pt-1">
                  This ticket is {statusBadge?.label.toLowerCase()}. Open a new support request if you still need assistance.
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 text-xs text-rose-600 dark:text-rose-400">
            {detailError || 'Support ticket could not be loaded.'}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] dark:text-[#60A5FA] min-h-[36px] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Profile</span>
        </button>

        <button
          type="button"
          onClick={() =>
            handleOpenContact({
              category: 'SAFETY_DISPUTE',
              subject: 'Urgent Safety / Dispute Report',
              urgent: true,
            })
          }
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/40 text-[11px] font-bold text-rose-600 dark:text-rose-400 cursor-pointer"
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Urgent Dispute</span>
        </button>
      </div>

      <div>
        <h1 className="text-lg font-bold text-[#172B4D] dark:text-white">
          Help &amp; Support
        </h1>
        <p className="text-xs text-[#718096] dark:text-slate-400">
          Guides, FAQs, troubleshooting, and direct support for your ONPay exchanges.
        </p>
      </div>

      {/* Segmented Navigation */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab('browse')}
          className={`min-h-[38px] rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
            activeTab === 'browse'
              ? 'bg-[#2563EB] text-white'
              : 'text-[#475569] dark:text-slate-300 hover:bg-[#F4F8FF] dark:hover:bg-[#182B4D]'
          }`}
        >
          Help Guides
        </button>
        <button
          type="button"
          onClick={() => handleOpenContact()}
          className={`min-h-[38px] rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
            activeTab === 'contact'
              ? 'bg-[#2563EB] text-white'
              : 'text-[#475569] dark:text-slate-300 hover:bg-[#F4F8FF] dark:hover:bg-[#182B4D]'
          }`}
        >
          Contact Us
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTicketId(null);
            setActiveTab('requests');
            loadTickets();
          }}
          className={`min-h-[38px] rounded-xl text-[11px] font-bold transition-colors cursor-pointer flex items-center justify-center gap-1 ${
            activeTab === 'requests'
              ? 'bg-[#2563EB] text-white'
              : 'text-[#475569] dark:text-slate-300 hover:bg-[#F4F8FF] dark:hover:bg-[#182B4D]'
          }`}
        >
          <span>My Requests</span>
          {tickets.length > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold ${
                activeTab === 'requests'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA]'
              }`}
            >
              {tickets.length}
            </span>
          )}
        </button>
      </div>

      {/* P2P Safety & UPI Disclaimer Banner */}
      <div className="rounded-2xl bg-[#EAF2FF]/70 dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] p-3 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0 mt-0.5" />
        <div className="text-[11px] leading-relaxed text-[#475569] dark:text-slate-300">
          <strong className="text-[#172B4D] dark:text-white">Peer-to-Peer Safety:</strong>{' '}
          ONPay coordinates campus cash-to-digital exchanges and does not directly process or reverse UPI payments. Never share your UPI PIN, banking password, OTPs, or card details.
        </div>
      </div>

      {/* TAB 1: BROWSE HELP (Search + Categories + FAQs + Quick Actions) */}
      {activeTab === 'browse' && (
        <div className="space-y-4">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#718096] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim()) setSelectedCategoryId(null);
              }}
              placeholder="Search help articles & FAQs..."
              aria-label="Search help articles"
              className="w-full min-h-[44px] rounded-2xl border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#12203B] pl-10 pr-9 text-xs text-[#172B4D] dark:text-white placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none shadow-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-[#F4F8FF] dark:hover:bg-[#182B4D] flex items-center justify-center text-[#718096] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Search Results Mode */}
          {normalizedQuery ? (
            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
                Search Results ({matchingArticles.length + matchingFaqs.length})
              </p>

              {matchingArticles.length === 0 && matchingFaqs.length === 0 ? (
                <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-5 text-center space-y-3">
                  <HelpCircle className="w-7 h-7 text-[#2563EB] dark:text-[#60A5FA] mx-auto" />
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-[#172B4D] dark:text-white">
                      No matching help articles found
                    </p>
                    <p className="text-[11px] text-[#718096] dark:text-slate-400">
                      Try another keyword or submit a support request directly.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenContact({ subject: searchQuery.trim() })}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
                  >
                    <LifeBuoy className="w-3.5 h-3.5" />
                    <span>Contact Support</span>
                  </button>
                </div>
              ) : (
                <>
                  {matchingArticles.length > 0 && (
                    <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] divide-y divide-[#E5EDF8] dark:divide-[#1E355E] overflow-hidden">
                      {matchingArticles.map((art) => (
                        <button
                          key={art.id}
                          type="button"
                          onClick={() => setSelectedArticle(art)}
                          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F4F8FF] dark:hover:bg-[#152544] cursor-pointer"
                        >
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold text-[#2563EB] dark:text-[#60A5FA]">
                              {art.categoryTitle}
                            </span>
                            <p className="text-xs font-bold text-[#172B4D] dark:text-white truncate">
                              {art.title}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#718096] shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}

                  {matchingFaqs.length > 0 && (
                    <div className="space-y-2">
                      {matchingFaqs.map((faq) => (
                        <div
                          key={faq.id}
                          className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-3.5 space-y-1.5"
                        >
                          <p className="text-xs font-bold text-[#172B4D] dark:text-white">
                            {faq.question}
                          </p>
                          <p className="text-[11px] leading-relaxed text-[#475569] dark:text-slate-300">
                            {faq.answer}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <>
              {/* Quick Actions */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleOpenContact()}
                  className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-3.5 text-left space-y-1.5 hover:border-[#2563EB] cursor-pointer shadow-xs"
                >
                  <div className="w-8 h-8 rounded-xl bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center">
                    <LifeBuoy className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-bold text-[#172B4D] dark:text-white">
                    Contact Support
                  </p>
                  <p className="text-[10px] text-[#718096] dark:text-slate-400">
                    Submit a help ticket
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleOpenContact({
                      category: 'USER_MISCONDUCT',
                      subject: 'Report a Problem',
                    })
                  }
                  className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-3.5 text-left space-y-1.5 hover:border-[#2563EB] cursor-pointer shadow-xs"
                >
                  <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-bold text-[#172B4D] dark:text-white">
                    Report a Problem
                  </p>
                  <p className="text-[10px] text-[#718096] dark:text-slate-400">
                    Flag an issue or peer
                  </p>
                </button>
              </div>

              {/* Troubleshooting Categories */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
                    Troubleshooting Categories
                  </h2>
                  {activeHelpCategory && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryId(null)}
                      className="text-[11px] font-bold text-[#2563EB] dark:text-[#60A5FA] cursor-pointer"
                    >
                      All Categories
                    </button>
                  )}
                </div>

                {activeHelpCategory ? (
                  <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] overflow-hidden shadow-xs">
                    <div className="px-4 py-3 bg-[#F8FBFF] dark:bg-[#0F1B33] border-b border-[#E5EDF8] dark:border-[#1E355E] flex items-center justify-between">
                      <div>
                        <h3 className="text-xs font-bold text-[#172B4D] dark:text-white">
                          {activeHelpCategory.title}
                        </h3>
                        <p className="text-[11px] text-[#718096] dark:text-slate-400">
                          {activeHelpCategory.subtitle}
                        </p>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA]">
                        {activeHelpCategory.articles.length} guides
                      </span>
                    </div>
                    <div className="divide-y divide-[#E5EDF8] dark:divide-[#1E355E]">
                      {activeHelpCategory.articles.map((article) => (
                        <button
                          key={article.id}
                          type="button"
                          onClick={() => setSelectedArticle(article)}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F4F8FF] dark:hover:bg-[#152544] cursor-pointer"
                        >
                          <span className="text-xs font-semibold text-[#172B4D] dark:text-white">
                            {article.title}
                          </span>
                          <ChevronRight className="w-4 h-4 text-[#718096] shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] divide-y divide-[#E5EDF8] dark:divide-[#1E355E] overflow-hidden shadow-xs">
                    {HELP_CATEGORIES.map((cat) => {
                      const Icon = CATEGORY_ICONS[cat.id];
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setSelectedCategoryId(cat.id)}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F4F8FF] dark:hover:bg-[#152544] cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#172B4D] dark:text-white truncate">
                                {cat.title}
                              </p>
                              <p className="text-[11px] text-[#718096] dark:text-slate-400 truncate">
                                {cat.subtitle} &bull; {cat.articles.length} articles
                              </p>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#718096] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Frequently Asked Questions */}
              <div className="space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
                  Frequently Asked Questions
                </h2>
                <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] divide-y divide-[#E5EDF8] dark:divide-[#1E355E] overflow-hidden shadow-xs">
                  {HELP_FAQS.map((faq) => {
                    const isOpen = openFaqId === faq.id;
                    return (
                      <div key={faq.id}>
                        <button
                          type="button"
                          onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                          aria-expanded={isOpen}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F4F8FF] dark:hover:bg-[#152544] cursor-pointer"
                        >
                          <span className="text-xs font-bold text-[#172B4D] dark:text-white">
                            {faq.question}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-[#718096] shrink-0 transition-transform ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <div className="px-4 pb-3.5 text-xs leading-relaxed text-[#475569] dark:text-slate-300">
                            {faq.answer}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: CONTACT SUPPORT / REPORT A PROBLEM */}
      {activeTab === 'contact' && (
        <div className="space-y-4">
          {submittedTicket ? (
            <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-emerald-200 dark:border-emerald-800/40 p-5 space-y-3 shadow-xs">
              <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-6 h-6 shrink-0" />
                <div>
                  <h2 className="text-sm font-bold text-[#172B4D] dark:text-white">
                    Support Request Submitted
                  </h2>
                  <p className="text-xs text-[#718096] dark:text-slate-400">
                    Ticket ID: <strong className="text-[#172B4D] dark:text-white">{submittedTicket.ticketCode}</strong>
                  </p>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[#475569] dark:text-slate-300">
                Your request has been saved securely. You can track status updates and reply to our support team under <strong>My Requests</strong>.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedTicket(null);
                    setActiveTab('requests');
                    openTicketDetail(submittedTicket.id);
                  }}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold cursor-pointer"
                >
                  View Ticket
                </button>
                <button
                  type="button"
                  onClick={() => setSubmittedTicket(null)}
                  className="min-h-[44px] px-4 rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] text-xs font-semibold text-[#172B4D] dark:text-slate-200 cursor-pointer"
                >
                  New Request
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmitTicket}
              className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-3.5 shadow-xs"
            >
              <div>
                <h2 className="text-sm font-bold text-[#172B4D] dark:text-white">
                  Contact Support
                </h2>
                <p className="text-[11px] text-[#718096] dark:text-slate-400">
                  Describe your issue clearly. We automatically link your account session.
                </p>
              </div>

              {/* Urgent Safety / Dispute Toggle */}
              <label className="flex items-start gap-2.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-800/40 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isUrgent}
                  onChange={(e) => {
                    setIsUrgent(e.target.checked);
                    if (e.target.checked && category !== 'SAFETY_DISPUTE') {
                      setCategory('SAFETY_DISPUTE');
                    }
                  }}
                  className="mt-0.5 rounded border-rose-300 text-rose-600 focus:ring-rose-500"
                />
                <div className="text-[11px]">
                  <span className="font-bold text-rose-700 dark:text-rose-300 block">
                    Urgent Safety / Exchange Dispute
                  </span>
                  <span className="text-rose-600/90 dark:text-rose-400">
                    Prioritize this ticket if cash or UPI was exchanged and the peer is unresponsive.
                  </span>
                </div>
              </label>

              <div>
                <label
                  htmlFor="support-category"
                  className="block text-xs font-bold text-[#172B4D] dark:text-white mb-1"
                >
                  Issue Category *
                </label>
                <select
                  id="support-category"
                  value={category}
                  onChange={(e) => handleCategoryChange(e.target.value as SupportTicketCategory)}
                  className="w-full min-h-[42px] rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 text-xs text-[#172B4D] dark:text-white focus:border-[#2563EB] focus:outline-none"
                >
                  {SUPPORT_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="support-subject"
                  className="block text-xs font-bold text-[#172B4D] dark:text-white mb-1"
                >
                  Subject *
                </label>
                <input
                  id="support-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Short summary of your issue..."
                  maxLength={140}
                  required
                  className="w-full min-h-[42px] rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 text-xs text-[#172B4D] dark:text-white placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="support-transaction"
                  className="block text-xs font-bold text-[#172B4D] dark:text-white mb-1"
                >
                  Related Transaction (Optional)
                </label>
                <select
                  id="support-transaction"
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 text-xs text-[#172B4D] dark:text-white focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="">None / General Issue</option>
                  {transactions.map((tx) => (
                    <option key={tx.id} value={tx.id}>
                      {tx.otherParticipant.fullName} &bull; {formatInr(tx.amountInr)} ({tx.status})
                    </option>
                  ))}
                </select>
                {selectedTransaction && (
                  <div className="mt-1.5 rounded-xl bg-[#EAF2FF] dark:bg-[#182B4D] px-3 py-2 text-[11px] flex items-center justify-between gap-2 text-[#172B4D] dark:text-slate-200">
                    <span className="truncate">
                      Attached ID: <strong className="font-mono">{selectedTransaction.id.slice(0, 8)}...</strong>
                    </span>
                    <span className="font-bold text-[#2563EB] dark:text-[#60A5FA] shrink-0">
                      Status: {selectedTransaction.status}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="support-description"
                  className="block text-xs font-bold text-[#172B4D] dark:text-white mb-1"
                >
                  Description *
                </label>
                <textarea
                  id="support-description"
                  rows={4}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Explain what happened, when it occurred, and what you already tried (min 10 characters)..."
                  maxLength={2000}
                  required
                  className="w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 py-2.5 text-xs text-[#172B4D] dark:text-white placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="support-reference"
                  className="block text-xs font-bold text-[#172B4D] dark:text-white mb-1"
                >
                  Reference / Timeline Note (Optional)
                </label>
                <input
                  id="support-reference"
                  type="text"
                  value={evidenceNote}
                  onChange={(e) => setEvidenceNote(e.target.value)}
                  placeholder="e.g. UPI UTR ref or meeting time (never enter PIN/OTP)"
                  maxLength={1000}
                  className="w-full min-h-[42px] rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 text-xs text-[#172B4D] dark:text-white placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-2xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer transition-colors"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{submitting ? 'Submitting...' : 'Submit Support Request'}</span>
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 3: MY SUPPORT REQUESTS */}
      {activeTab === 'requests' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
              My Support Requests ({tickets.length})
            </h2>
            <button
              type="button"
              onClick={loadTickets}
              disabled={loadingTickets}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] text-[11px] font-semibold text-[#172B4D] dark:text-slate-200 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingTickets ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {ticketsError && (
            <div
              role="alert"
              className="rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/40 p-3 text-xs text-rose-600 dark:text-rose-400"
            >
              {ticketsError}
            </div>
          )}

          {loadingTickets && tickets.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-6 flex items-center justify-center gap-2 text-xs text-[#718096]">
              <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
              <span>Loading your support requests...</span>
            </div>
          ) : tickets.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-6 text-center space-y-3">
              <MessageSquare className="w-7 h-7 text-[#2563EB] dark:text-[#60A5FA] mx-auto" />
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#172B4D] dark:text-white">
                  No support requests yet
                </p>
                <p className="text-[11px] text-[#718096] dark:text-slate-400">
                  When you submit a support request, its status and replies will appear here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleOpenContact()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
              >
                <LifeBuoy className="w-3.5 h-3.5" />
                <span>Create Support Request</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {tickets.map((ticket) => {
                const badge = formatStatusLabel(ticket.status);
                const latestMsg =
                  ticket.latestReply?.message || ticket.adminResponse || null;

                return (
                  <button
                    key={ticket.id}
                    type="button"
                    onClick={() => openTicketDetail(ticket.id)}
                    className="w-full rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 text-left space-y-2 hover:border-[#2563EB] cursor-pointer shadow-xs transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-extrabold text-[#2563EB] dark:text-[#60A5FA]">
                            {ticket.ticketCode}
                          </span>
                          {ticket.isUrgent && (
                            <span className="px-1.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-[9px] font-bold">
                              URGENT
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-bold text-[#172B4D] dark:text-white truncate mt-0.5">
                          {ticket.subject || formatCategoryLabel(ticket.category)}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#718096] dark:text-slate-400">
                      <span className="truncate">{formatCategoryLabel(ticket.category)}</span>
                      <span className="inline-flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3" />
                        {formatDateTime(ticket.createdAt)}
                      </span>
                    </div>

                    {latestMsg && (
                      <div className="rounded-xl bg-[#F4F8FF] dark:bg-[#0F1B33] border border-[#E5EDF8] dark:border-[#1E355E] px-3 py-2 text-[11px] text-[#475569] dark:text-slate-300 truncate">
                        <strong className="text-[#172B4D] dark:text-white">
                          {ticket.latestReply?.senderRole === 'STUDENT'
                            ? 'You: '
                            : 'Support: '}
                        </strong>
                        {latestMsg}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
