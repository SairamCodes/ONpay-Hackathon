import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LanguageSelector } from '../components/LanguageSelector';
import { MobilePreviewToggle } from '../components/MobilePreviewToggle';
import {
  Activity,
  AlertTriangle,
  Ban,
  BarChart3,
  CheckCircle2,
  Download,
  FileSearch,
  LifeBuoy,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import type { AppRoute } from '../components/Navbar';
import { useAuth } from '../home/contexts/AuthContext';
import {
  blockUserAsModerator,
  downloadAdminExport,
  fetchAdminAuditLogs,
  fetchAdminExchangeAnalytics,
  fetchAdminSupportTickets,
  fetchAdminUsers,
  fetchDashboardStats,
  fetchModeratorOverview,
  removeListingAsModerator,
  resolveDispute,
  respondToSupportTicket,
  reviewModeratorMisuseFlag,
  runModeratorMisuseScan,
} from '../home/services/onpayApi';
import type {
  AdminExchangeAnalyticsResponse,
  AdminUserRecord,
  AuditLogRecord,
  DashboardStats,
  ModeratorOverviewResponse,
  SupportTicketRecord,
  SupportTicketStatus,
} from '../home/types/onpay';
import { formatInr } from '../home/utils/geo';

type AdminSection = 'overview' | 'analytics' | 'users' | 'support' | 'misuse' | 'audit';

export function AdminDashboardPage({ onNavigate }: { onNavigate: (r: AppRoute) => void }) {
  const { user, logout } = useAuth();
  const { t } = useTranslation();
  const [section, setSection] = useState<AdminSection>('overview');
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [modOverview, setModOverview] = useState<ModeratorOverviewResponse | null>(null);
  const [analytics, setAnalytics] = useState<AdminExchangeAnalyticsResponse | null>(null);
  const [analyticsFilters, setAnalyticsFilters] = useState({
    startDate: '',
    endDate: '',
    status: 'ALL',
    campus: 'ALL',
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Support ticket response state
  const [ticketResponses, setTicketResponses] = useState<Record<string, string>>({});
  const [ticketInternalNotes, setTicketInternalNotes] = useState<Record<string, string>>({});
  const [disputeNote, setDisputeNote] = useState('');
  const [removeListingId, setRemoveListingId] = useState('');
  const [removeReason, setRemoveReason] = useState('');

  const loadAll = useCallback(async (searchTerm = userSearch, aFilters = analyticsFilters) => {
    try {
      const [uList, tList, aRes, sRes, mRes, anRes] = await Promise.all([
        fetchAdminUsers(searchTerm),
        fetchAdminSupportTickets(),
        fetchAdminAuditLogs(1),
        fetchDashboardStats(),
        fetchModeratorOverview(),
        fetchAdminExchangeAnalytics(aFilters),
      ]);
      setUsers(uList);
      setTickets(tList);
      setAuditLogs(aRes.logs);
      setAuditTotal(aRes.total);
      setStats(sRes);
      setModOverview(mRes);
      setAnalytics(anRes);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin console.');
    } finally {
      setLoading(false);
    }
  }, [userSearch, analyticsFilters]);

  useEffect(() => {
    loadAll('');
  }, []);

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    setStatusMsg(null);
    try {
      await fn();
      await loadAll(userSearch);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin action failed.');
    } finally {
      setBusy(null);
    }
  };

  const openTickets = tickets.filter((t) => t.status === 'OPEN' || t.status === 'UNDER_REVIEW');
  const openDisputes = modOverview?.disputes.filter((d) => d.status === 'OPEN') ?? [];
  const openFlags = modOverview?.misuseFlags.filter((f) => f.review_status === 'OPEN') ?? [];

  return (
    <div className="min-h-screen bg-[#F4F8FF] dark:bg-[#0B1426] text-[#172B4D] dark:text-white flex flex-col md:flex-row">
      {/* Admin Sidebar */}
      <aside className="w-full md:w-64 shrink-0 bg-white dark:bg-[#0F1B33] border-b md:border-b-0 md:border-r border-[#E5EDF8] dark:border-[#1E355E] p-5 flex flex-col justify-between gap-6">
        <div className="space-y-6">
          <div className="space-y-2">
            <BrandLogo size={30} />
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 text-white dark:bg-slate-800 text-[11px] font-bold">
              <Lock className="w-3.5 h-3.5" />
              {t('admin.portalBadge')}
            </div>
            <div>
              <LanguageSelector compact />
            </div>
          </div>

          <nav className="space-y-1.5" aria-label="Admin Navigation">
            {[
              { id: 'overview' as const, label: t('admin.navOverview'), Icon: Activity },
              { id: 'analytics' as const, label: t('admin.navAnalytics'), Icon: BarChart3 },
              { id: 'users' as const, label: `${t('admin.navUsers')} (${users.length})`, Icon: Users },
              {
                id: 'support' as const,
                label: `${t('admin.navSupport')} (${openTickets.length + openDisputes.length})`,
                Icon: LifeBuoy,
              },
              { id: 'misuse' as const, label: `${t('admin.navMisuse')} (${openFlags.length})`, Icon: ShieldAlert },
              { id: 'audit' as const, label: `${t('admin.navAudit')} (${auditTotal})`, Icon: FileSearch },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  section === id
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-[#475569] dark:text-slate-300 hover:bg-[#EAF2FF] dark:hover:bg-[#182B4D]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="pt-4 border-t border-[#E5EDF8] dark:border-[#1E355E] space-y-3 text-xs">
          <div>
            <div className="font-bold truncate">{user?.fullName}</div>
            <div className="text-[11px] text-[#718096] dark:text-slate-400 truncate">{user?.email}</div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await logout();
              onNavigate('/admin/login');
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-600 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t('common.signOut')}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-5 sm:p-8 max-w-6xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">{t('admin.dashboardTitle')}</h1>
            <p className="text-xs text-[#718096] dark:text-slate-400">
              {t('admin.dashboardSubtitle')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <MobilePreviewToggle />
            <button
              type="button"
              onClick={() => loadAll(userSearch)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t('common.refresh')}
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}
        {statusMsg && (
          <div role="status" className="rounded-2xl border border-emerald-200 dark:border-emerald-700/40 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl bg-white dark:bg-[#12203B] p-10 flex items-center justify-center gap-2 text-xs text-[#718096]">
            <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
            Loading admin dashboard...
          </div>
        ) : (
          <>
            {section === 'overview' && (
              <section className="space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: 'Active Exchanges', value: stats?.active_transactions ?? 0 },
                    { label: 'Completed Volume', value: formatInr(stats?.completed_volume_inr ?? 0) },
                    { label: 'Open Support & Disputes', value: openTickets.length + openDisputes.length },
                    { label: 'Audit Entries', value: auditTotal },
                  ].map((card) => (
                    <div key={card.label} className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-1">
                      <div className="text-[11px] font-semibold text-[#718096] dark:text-slate-400">
                        {card.label}
                      </div>
                      <div className="text-2xl font-extrabold">{card.value}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {section === 'analytics' && analytics && (
              <section className="space-y-5">
                {/* Filters + Export Bar */}
                <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 flex flex-wrap items-end gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-[#718096] mb-1">Start Date</label>
                    <input
                      type="date"
                      value={analyticsFilters.startDate}
                      onChange={(e) => setAnalyticsFilters((f) => ({ ...f, startDate: e.target.value }))}
                      className="rounded-lg border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#718096] mb-1">End Date</label>
                    <input
                      type="date"
                      value={analyticsFilters.endDate}
                      onChange={(e) => setAnalyticsFilters((f) => ({ ...f, endDate: e.target.value }))}
                      className="rounded-lg border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#718096] mb-1">Status</label>
                    <select
                      value={analyticsFilters.status}
                      onChange={(e) => setAnalyticsFilters((f) => ({ ...f, status: e.target.value }))}
                      className="rounded-lg border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-2.5 py-1.5"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="PENDING">Pending</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="COMPLETED">Completed</option>
                      <option value="CANCELLED">Cancelled</option>
                      <option value="EXPIRED">Expired</option>
                      <option value="DISPUTED">Disputed</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#718096] mb-1">Campus</label>
                    <select
                      value={analyticsFilters.campus}
                      onChange={(e) => setAnalyticsFilters((f) => ({ ...f, campus: e.target.value }))}
                      className="rounded-lg border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-2.5 py-1.5"
                    >
                      <option value="ALL">All Campuses</option>
                      {analytics.availableCampuses.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadAll(userSearch, analyticsFilters)}
                    className="px-3.5 py-2 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                  >
                    {t('admin.applyFilters')}
                  </button>
                  <div className="flex gap-2 ml-auto">
                    <button
                      type="button"
                      disabled={busy === 'export:csv'}
                      onClick={() =>
                        runAction('export:csv', async () => {
                          await downloadAdminExport('csv', analyticsFilters);
                          setStatusMsg('CSV exchange report downloaded.');
                        })
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#16A36A] text-white font-bold cursor-pointer disabled:opacity-60"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {t('admin.exportCsv')}
                    </button>
                    <button
                      type="button"
                      disabled={busy === 'export:pdf'}
                      onClick={() =>
                        runAction('export:pdf', async () => {
                          await downloadAdminExport('pdf', analyticsFilters);
                          setStatusMsg('PDF exchange report downloaded.');
                        })
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 text-white font-bold cursor-pointer disabled:opacity-60"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {t('admin.exportPdf')}
                    </button>
                  </div>
                </div>

                {/* Summary Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Total Exchanges', value: analytics.summary.totalExchanges },
                    { label: 'Completed Exchanges', value: analytics.summary.completedExchanges },
                    { label: 'Completion Rate', value: `${analytics.summary.completionRate}%` },
                    { label: 'Cancellation Rate', value: `${analytics.summary.cancellationRate}%` },
                    { label: 'Active Exchanges', value: analytics.summary.activeExchanges },
                    { label: 'Total Ratings', value: analytics.summary.totalRatings },
                    {
                      label: 'Average Rating',
                      value: analytics.summary.averageRating !== null ? `${analytics.summary.averageRating}/5` : 'N/A',
                    },
                    { label: 'Avg Trust Score', value: `${analytics.summary.averageTrustScore}/100` },
                  ].map((m) => (
                    <div key={m.label} className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-3.5">
                      <div className="text-[11px] text-[#718096]">{m.label}</div>
                      <div className="text-xl font-extrabold">{m.value}</div>
                    </div>
                  ))}
                </div>

                {/* Charts Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Exchanges by Status */}
                  <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#718096]">
                      Exchanges by Status
                    </h3>
                    <div className="space-y-2 text-xs">
                      {Object.entries(analytics.byStatus).map(([st, cnt]) => {
                        const max = Math.max(1, ...Object.values(analytics.byStatus));
                        return (
                          <div key={st} className="space-y-1">
                            <div className="flex justify-between font-semibold">
                              <span>{st.replace('_', ' ')}</span>
                              <span>{cnt}</span>
                            </div>
                            <div className="h-2 rounded-full bg-[#EAF2FF] dark:bg-[#0F1B33] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#2563EB]"
                                style={{ width: `${Math.round((cnt / max) * 100)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Exchanges by Campus */}
                  <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#718096]">
                      Exchanges by Campus Location
                    </h3>
                    {analytics.byCampus.length === 0 ? (
                      <p className="text-xs text-[#718096]">No campus exchange records in range.</p>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {analytics.byCampus.map((item) => {
                          const max = Math.max(1, ...analytics.byCampus.map((x) => x.count));
                          return (
                            <div key={item.campus} className="space-y-1">
                              <div className="flex justify-between font-semibold">
                                <span className="truncate">{item.campus}</span>
                                <span>{item.count}</span>
                              </div>
                              <div className="h-2 rounded-full bg-[#EAF2FF] dark:bg-[#0F1B33] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#16A36A]"
                                  style={{ width: `${Math.round((item.count / max) * 100)}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Exchanges by Hour of Day */}
                <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#718096]">
                      Exchanges by Hour of Day (00:00–23:00)
                    </h3>
                    <span className="text-[11px] text-[#718096]">{analytics.timezone}</span>
                  </div>
                  <div className="grid grid-cols-12 sm:grid-cols-24 gap-1 items-end h-28 pt-2">
                    {analytics.byHour.map((h) => {
                      const max = Math.max(1, ...analytics.byHour.map((x) => x.count));
                      const pct = Math.round((h.count / max) * 100);
                      return (
                        <div key={h.hour} className="flex flex-col items-center gap-1 h-full justify-end" title={`${h.label}: ${h.count}`}>
                          <div
                            className="w-full rounded-t bg-[#2563EB] min-h-[3px]"
                            style={{ height: `${Math.max(4, pct)}%` }}
                          />
                          <span className="text-[9px] text-[#718096]">{String(h.hour).padStart(2, '0')}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}

            {section === 'users' && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder={t('admin.searchUsers')}
                      className="w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#12203B] pl-9 pr-3 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => loadAll(userSearch)}
                    className="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
                  >
                    Search
                  </button>
                </div>

                <div className="space-y-2.5">
                  {users.map((u) => (
                    <div key={u.id} className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <div className="font-bold">
                          {u.fullName} &bull; <span className="text-[#2563EB]">{u.email}</span>
                        </div>
                        <div className="text-[11px] text-[#718096] dark:text-slate-400">
                          ID: {u.id} &bull; Role: {u.role} &bull; Exchanges: {u.exchangeCount ?? 0} &bull; Tickets: {u.ticketCount ?? 0} &bull; Open Flags: {u.openFlagCount ?? 0}
                          {u.maskedPhone ? ` • ${u.maskedPhone}` : ''}
                        </div>
                        {u.isBlocked && (
                          <div className="text-[11px] font-bold text-rose-600">
                            BLOCKED: {u.blockedReason}
                          </div>
                        )}
                      </div>
                      {u.role !== 'ADMIN' && (
                        <button
                          type="button"
                          disabled={busy === `blk:${u.id}`}
                          onClick={() =>
                            runAction(`blk:${u.id}`, async () => {
                              await blockUserAsModerator(
                                u.id,
                                !u.isBlocked,
                                u.isBlocked ? 'Unblocked by admin' : 'Restricted by admin'
                              );
                              setStatusMsg(u.isBlocked ? `Unblocked ${u.email}.` : `Blocked ${u.email}.`);
                            })
                          }
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold text-white cursor-pointer ${
                            u.isBlocked ? 'bg-[#16A36A]' : 'bg-rose-600'
                          }`}
                        >
                          <Ban className="w-3.5 h-3.5" />
                          {u.isBlocked ? t('admin.unblockAccount') : t('admin.blockAccount')}
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction('rem', async () => {
                      await removeListingAsModerator(removeListingId.trim(), removeReason.trim());
                      setRemoveListingId('');
                      setRemoveReason('');
                      setStatusMsg('Listing removed.');
                    });
                  }}
                  className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 flex flex-wrap items-center gap-2 text-xs"
                >
                  <Trash2 className="w-4 h-4 text-amber-600 shrink-0" />
                  <input
                    type="text"
                    required
                    value={removeListingId}
                    onChange={(e) => setRemoveListingId(e.target.value)}
                    placeholder="Listing UUID to remove"
                    className="flex-1 min-w-[180px] rounded-lg border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 py-1.5"
                  />
                  <input
                    type="text"
                    required
                    value={removeReason}
                    onChange={(e) => setRemoveReason(e.target.value)}
                    placeholder="Removal reason"
                    className="flex-1 min-w-[180px] rounded-lg border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-3 py-1.5"
                  />
                  <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-amber-600 text-white font-bold cursor-pointer">
                    Remove Listing
                  </button>
                </form>
              </section>
            )}

            {section === 'support' && (
              <section className="space-y-5">
                {/* Student Support Tickets */}
                <div className="space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
                    Student Support Tickets ({tickets.length})
                  </h2>
                  {tickets.length === 0 ? (
                    <div className="rounded-2xl bg-white dark:bg-[#12203B] p-5 text-xs text-[#718096]">
                      No support tickets submitted yet.
                    </div>
                  ) : (
                    tickets.map((t) => (
                      <div key={t.id} className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] p-4 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold">
                            {t.ticketCode} &bull; {t.studentName} ({t.studentId}) &bull; {t.category.replaceAll('_', ' ')}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#EAF2FF] text-[#2563EB] font-bold text-[10px]">
                            {t.status}
                          </span>
                        </div>
                        <p className="text-[#475569] dark:text-slate-300">{t.description}</p>
                        {t.evidenceNote && (
                          <p className="text-[11px] text-[#718096]">Evidence: {t.evidenceNote}</p>
                        )}
                        {t.studentFollowup && (
                          <p className="text-[11px] text-[#2563EB]">Student Follow-up: {t.studentFollowup}</p>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={ticketResponses[t.id] ?? ''}
                            onChange={(e) => setTicketResponses((p) => ({ ...p, [t.id]: e.target.value }))}
                            placeholder="Public response to student..."
                            className="rounded-lg border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-2.5 py-1.5"
                          />
                          <input
                            type="text"
                            value={ticketInternalNotes[t.id] ?? ''}
                            onChange={(e) => setTicketInternalNotes((p) => ({ ...p, [t.id]: e.target.value }))}
                            placeholder="Internal admin-only note..."
                            className="rounded-lg border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-2.5 py-1.5"
                          />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {(['UNDER_REVIEW', 'RESOLVED', 'REJECTED'] as SupportTicketStatus[]).map((st) => (
                            <button
                              key={st}
                              type="button"
                              disabled={busy === `tkt:${t.id}`}
                              onClick={() =>
                                runAction(`tkt:${t.id}`, async () => {
                                  await respondToSupportTicket(t.id, {
                                    status: st,
                                    adminResponse: ticketResponses[t.id] || (st === 'REJECTED' ? 'Rejected after review' : undefined),
                                    internalNote: ticketInternalNotes[t.id] || undefined,
                                  });
                                  setStatusMsg(`Ticket ${t.ticketCode} updated to ${st}.`);
                                })
                              }
                              className={`px-3 py-1.5 rounded-lg text-white font-semibold cursor-pointer ${
                                st === 'RESOLVED' ? 'bg-[#16A36A]' : st === 'REJECTED' ? 'bg-rose-600' : 'bg-[#2563EB]'
                              }`}
                            >
                              Mark {st.replace('_', ' ')}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Exchange Disputes */}
                <div className="space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
                    Open Exchange Disputes ({openDisputes.length})
                  </h2>
                  {openDisputes.map((d) => (
                    <div key={d.id} className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] p-4 space-y-2.5 text-xs">
                      <div className="font-bold flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                        {d.raised_by_name} &bull; {formatInr(d.amount)}
                      </div>
                      <p className="text-[#475569] dark:text-slate-300">{d.reason}</p>
                      <input
                        type="text"
                        value={disputeNote}
                        onChange={(e) => setDisputeNote(e.target.value)}
                        placeholder="Resolution note..."
                        className="w-full rounded-lg border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#0F1B33] px-2.5 py-1.5"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            runAction(`disp:${d.id}`, async () => {
                              await resolveDispute(d.id, 'COMPLETED', disputeNote || 'Resolved completed');
                              setStatusMsg('Dispute resolved as COMPLETED.');
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#16A36A] text-white font-semibold cursor-pointer"
                        >
                          Resolve Completed
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(`disp:${d.id}`, async () => {
                              await resolveDispute(d.id, 'CANCELLED', disputeNote || 'Resolved cancelled');
                              setStatusMsg('Dispute resolved as CANCELLED.');
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                        >
                          Resolve Cancelled
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {section === 'misuse' && (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
                    Rule-Based Misuse Detection ({modOverview?.misuseFlags.length ?? 0} Flags)
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      runAction('scan', async () => {
                        const res = await runModeratorMisuseScan();
                        setStatusMsg(`Scan complete: ${res.evaluatedUsers} evaluated, ${res.flaggedUsers} flagged.`);
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
                  >
                    Run 24h Scan
                  </button>
                </div>
                {(modOverview?.misuseFlags ?? []).map((flag) => (
                  <div key={flag.id} className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-4 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">{flag.user_name} ({flag.user_id}) &bull; {flag.rule_code}</span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">{flag.review_status}</span>
                    </div>
                    <p className="text-[#475569] dark:text-slate-300">{flag.reason}</p>
                    {flag.review_status === 'OPEN' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => runAction(`flg:${flag.id}`, () => reviewModeratorMisuseFlag(flag.id, 'REVIEWED'))}
                          className="px-3 py-1 rounded-lg bg-[#16A36A] text-white font-semibold cursor-pointer"
                        >
                          Mark Reviewed
                        </button>
                        <button
                          type="button"
                          onClick={() => runAction(`flg:${flag.id}`, () => reviewModeratorMisuseFlag(flag.id, 'DISMISSED'))}
                          className="px-3 py-1 rounded-lg bg-slate-600 text-white font-semibold cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </section>
            )}

            {section === 'audit' && (
              <section className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-5 space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#718096] dark:text-slate-400">
                  Immutable Security Audit Trail ({auditTotal})
                </h2>
                {auditLogs.map((log) => (
                  <div key={log.id} className="p-3 rounded-xl bg-[#F4F8FF] dark:bg-[#0F1B33] text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">{log.action} &bull; {log.targetType}:{log.targetId}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${log.outcome === 'SUCCESS' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                        {log.outcome}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#718096]">
                      Actor: {log.actorUserId} ({log.actorRole}) &bull; {new Date(log.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
