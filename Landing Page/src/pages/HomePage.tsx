import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Clock, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import type { AppRoute } from '../components/Navbar';
import { ActionButtons } from '../home/components/ActionButtons';
import { BottomNav, type NavTab } from '../home/components/BottomNav';
import { ChatView } from '../home/components/ChatView';
import { CurrentlyAvailable } from '../home/components/CurrentlyAvailable';
import { Header } from '../home/components/Header';
import { LiveLocationMap } from '../home/components/LiveLocationMap';
import { MapStatsBar } from '../home/components/MapStatsBar';
import { OnboardingModal } from '../home/components/OnboardingModal';
import { OpportunityDetailsModal } from '../home/components/OpportunityDetailsModal';
import { ProfileView } from '../home/components/ProfileView';
import { TabPlaceholder } from '../home/components/TabPlaceholder';
import { TransactionsView } from '../home/components/TransactionsView';
import { WelcomeBanner } from '../home/components/WelcomeBanner';
import { MobileBottomNav } from '../home/components/mobile/MobileBottomNav';
import { MobileChatsView } from '../home/components/mobile/MobileChatsView';
import { MobileHeader } from '../home/components/mobile/MobileHeader';
import { MobileHomeView } from '../home/components/mobile/MobileHomeView';
import { MobileMapsView } from '../home/components/mobile/MobileMapsView';
import { MobileProfileView } from '../home/components/mobile/MobileProfileView';
import { MobileTransactionsView } from '../home/components/mobile/MobileTransactionsView';
import { useAuth } from '../home/contexts/AuthContext';
import { useViewport } from '../home/contexts/ViewportContext';
import { useGeolocation } from '../home/hooks/useGeolocation';
import {
  cancelTransactionRequest,
  fetchAvailableOpportunities,
  fetchMatchSuggestions,
  fetchMyRequests,
  fetchNearbyUsers,
  fetchNotifications,
  fetchTransactions,
} from '../home/services/onpayApi';
import { getSupabaseClient } from '../home/services/supabaseClient';
import type {
  ExchangeOpportunity,
  ExchangeType,
  MatchSuggestion,
  NearbyUser,
  NotificationItem,
  SubmitTransactionRequestResponse,
  TransactionRecord,
  TransactionRequestRecord,
  TransactionRequestType,
} from '../home/types/onpay';
import { formatInr } from '../home/utils/geo';
import { ONPAY_EASE } from '../home/utils/motion';

export const HomePage: React.FC<{ onNavigate: (r: AppRoute) => void }> = ({ onNavigate }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { isMobileMode } = useViewport();
  const onboardingKey = user ? `onpay_onboarding_done_${user.id}` : 'onpay_onboarding_done';
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(onboardingKey) !== 'true';
  });

  const handleCompleteOnboarding = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(onboardingKey, 'true');
    }
    setShowOnboarding(false);
  }, [onboardingKey]);
  const {
    location,
    accuracyMeters,
    status: geoStatus,
    errorMessage: geoError,
    isPreviewFallback,
    isLiveGps,
    locationLabel,
    retry: retryLocation,
    enablePreviewLocation,
  } = useGeolocation();

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [radiusKm, setRadiusKm] = useState<number>(2);
  const [nearbyUsers, setNearbyUsers] = useState<NearbyUser[]>([]);
  const [opportunities, setOpportunities] = useState<ExchangeOpportunity[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [myRequests, setMyRequests] = useState<TransactionRequestRecord[]>([]);
  const [suggestions, setSuggestions] = useState<MatchSuggestion[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [loadingData, setLoadingData] = useState<boolean>(false);
  const [loadingTx, setLoadingTx] = useState<boolean>(true);
  const [txError, setTxError] = useState<string | null>(null);
  const [cancellingPending, setCancellingPending] = useState<boolean>(false);
  const [activeFilter, setActiveFilter] = useState<ExchangeType | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [modalOpportunity, setModalOpportunity] = useState<ExchangeOpportunity | null>(null);
  const [profileContextExchangeId, setProfileContextExchangeId] = useState<string | null>(null);
  const [chatContextExchangeId, setChatContextExchangeId] = useState<string | null>(null);
  const [chatContextPeerUserId, setChatContextPeerUserId] = useState<string | null>(null);

  const loadNearbyData = useCallback(async () => {
    if (!location) return;
    setLoadingData(true);
    try {
      const [users, opps] = await Promise.all([
        fetchNearbyUsers(location, radiusKm),
        fetchAvailableOpportunities(location, radiusKm),
      ]);
      setNearbyUsers(users);
      setOpportunities(opps);
    } catch {
      // Preserve last known state on transient failure
    } finally {
      setLoadingData(false);
    }
  }, [location, radiusKm]);

  const loadAccountActivity = useCallback(async () => {
    try {
      const [reqs, txs, notifs, suggs] = await Promise.all([
        fetchMyRequests(),
        fetchTransactions(),
        fetchNotifications(),
        fetchMatchSuggestions(),
      ]);
      setMyRequests(reqs);
      setTransactions(txs);
      setNotifications(notifs);
      setSuggestions(suggs);
      setTxError(null);
    } catch (err: unknown) {
      setTxError(err instanceof Error ? err.message : 'Failed to load account activity.');
    } finally {
      setLoadingTx(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadNearbyData(), loadAccountActivity()]);
  }, [loadNearbyData, loadAccountActivity]);

  useEffect(() => {
    loadNearbyData();
  }, [loadNearbyData]);

  useEffect(() => {
    loadAccountActivity();
  }, [loadAccountActivity]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      refreshAll();
    }, 20000);
    return () => window.clearInterval(timer);
  }, [refreshAll]);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const channel = supabase
      .channel('onpay-events')
      .on('broadcast', { event: '*' }, () => {
        refreshAll();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [refreshAll]);

  const pendingRequest = useMemo(
    () => myRequests.find((r) => r.status === 'PENDING') ?? null,
    [myRequests]
  );
  const activeTransaction = useMemo(
    () =>
      transactions.find((t) =>
        ['MATCHED', 'ACCEPTED', 'UPI_SENT', 'CASH_HANDED_OVER', 'DISPUTED', 'ACTIVE'].includes(
          t.status
        )
      ) ?? null,
    [transactions]
  );

  const haveCashCount = useMemo(
    () => nearbyUsers.filter((u) => u.exchangeType === 'have_cash').length,
    [nearbyUsers]
  );
  const needCashCount = useMemo(
    () => nearbyUsers.filter((u) => u.exchangeType === 'need_cash').length,
    [nearbyUsers]
  );

  const [intentFilter, setIntentFilter] = useState<ExchangeType | null>(null);

  const filteredNearbyUsers = useMemo(() => {
    if (activeFilter) {
      return nearbyUsers.filter((u) => u.exchangeType === activeFilter);
    }
    if (intentFilter) {
      const target: ExchangeType =
        intentFilter === 'need_cash' ? 'have_cash' : 'need_cash';
      return nearbyUsers.filter((u) => u.exchangeType === target);
    }
    return nearbyUsers;
  }, [nearbyUsers, activeFilter, intentFilter]);

  const filteredOpportunities = useMemo(() => {
    if (activeFilter) {
      return opportunities.filter((o) => o.exchangeType === activeFilter);
    }
    if (intentFilter) {
      const target: ExchangeType =
        intentFilter === 'need_cash' ? 'have_cash' : 'need_cash';
      return opportunities.filter((o) => o.exchangeType === target);
    }
    return opportunities;
  }, [opportunities, activeFilter, intentFilter]);

  const handleRequestSubmitted = useCallback(
    (type: TransactionRequestType, response: SubmitTransactionRequestResponse) => {
      if ((response.suggestions?.length ?? response.matches.length) > 0) {
        setIntentFilter(null);
        setActiveFilter(type === 'NEED_CASH' ? 'have_cash' : 'need_cash');
      }
      refreshAll();
    },
    [refreshAll]
  );

  const handleCancelPending = async () => {
    if (!pendingRequest || cancellingPending) return;
    setCancellingPending(true);
    try {
      await cancelTransactionRequest(pendingRequest.id);
      await refreshAll();
    } finally {
      setCancellingPending(false);
    }
  };

  const handleSelectFilter = (filter: ExchangeType | null) => {
    setIntentFilter(null);
    setActiveFilter(filter);
  };

  const handleOpenUserDetails = useCallback(
    (user: NearbyUser) => {
      const match = opportunities.find((o) => o.userId === user.id);
      if (match) {
        setModalOpportunity(match);
      }
    },
    [opportunities]
  );

  if (isMobileMode) {
    return (
      <div className="h-dvh sm:h-full w-full flex flex-col bg-[#F4F8FF] dark:bg-[#0B1426] text-[#172B4D] dark:text-white transition-colors duration-300 overflow-hidden">
        <MobileHeader notifications={notifications} />

        <main className="flex-1 min-h-0 overflow-hidden relative">
          <AnimatePresence mode="wait">
            {activeTab === 'home' ? (
              <motion.div
                key="mobile-tab-home"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: ONPAY_EASE }}
                className="h-full overflow-y-auto overflow-x-hidden"
              >
                <MobileHomeView
                  userLocation={location}
                  accuracyMeters={accuracyMeters}
                  geoStatus={geoStatus}
                  isLiveGps={isLiveGps}
                  onRetryLocation={retryLocation}
                  intentFilter={intentFilter}
                  onRequestSubmitted={handleRequestSubmitted}
                  pendingRequest={pendingRequest}
                  activeTransaction={activeTransaction}
                  suggestions={suggestions}
                  notifications={notifications}
                  cancellingPending={cancellingPending}
                  onCancelPending={handleCancelPending}
                  onChangeTab={setActiveTab}
                />
              </motion.div>
            ) : activeTab === 'maps' ? (
              <motion.div
                key="mobile-tab-maps"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: ONPAY_EASE }}
                className="h-full overflow-hidden"
              >
                <MobileMapsView
                  userLocation={location}
                  accuracyMeters={accuracyMeters}
                  geoStatus={geoStatus}
                  geoError={geoError}
                  isPreviewFallback={isPreviewFallback}
                  isLiveGps={isLiveGps}
                  locationLabel={locationLabel}
                  nearbyUsers={filteredNearbyUsers}
                  allCount={nearbyUsers.length}
                  haveCashCount={haveCashCount}
                  needCashCount={needCashCount}
                  radiusKm={radiusKm}
                  activeFilter={activeFilter}
                  onSelectFilter={handleSelectFilter}
                  onRadiusChange={setRadiusKm}
                  onRetryLocation={retryLocation}
                  onEnablePreview={enablePreviewLocation}
                  selectedUserId={selectedUserId}
                  onSelectUser={(u) => setSelectedUserId(u?.id ?? null)}
                  onOpenUserDetails={handleOpenUserDetails}
                />
              </motion.div>
            ) : activeTab === 'chats' ? (
              <motion.div
                key="mobile-tab-chats"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: ONPAY_EASE }}
                className="h-full overflow-hidden"
              >
                <MobileChatsView
                  initialExchangeId={chatContextExchangeId}
                  onClearInitialExchange={() => setChatContextExchangeId(null)}
                  initialPeerUserId={chatContextPeerUserId}
                  onClearInitialPeer={() => setChatContextPeerUserId(null)}
                />
              </motion.div>
            ) : activeTab === 'transactions' ? (
              <motion.div
                key="mobile-tab-transactions"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: ONPAY_EASE }}
                className="h-full overflow-hidden"
              >
                <MobileTransactionsView
                  transactions={transactions}
                  requests={myRequests}
                  suggestions={suggestions}
                  loading={loadingTx}
                  error={txError}
                  onRefresh={refreshAll}
                  onNavigateToAddUpi={(exchangeId) => {
                    setProfileContextExchangeId(exchangeId);
                    setActiveTab('profile');
                  }}
                />
              </motion.div>
            ) : (
              <motion.div
                key="mobile-tab-profile"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: ONPAY_EASE }}
                className="h-full overflow-y-auto overflow-x-hidden"
              >
                <MobileProfileView
                  highlightUpiField={Boolean(profileContextExchangeId)}
                  returnExchangeId={profileContextExchangeId}
                  transactions={transactions}
                  onReplayTutorial={() => setShowOnboarding(true)}
                  onReturnToExchange={() => {
                    setProfileContextExchangeId(null);
                    setActiveTab('transactions');
                    refreshAll();
                  }}
                  onLogout={() => onNavigate('/login')}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <OpportunityDetailsModal
          opportunity={modalOpportunity}
          onClose={() => setModalOpportunity(null)}
          onProceedToChat={() => {
            const peerId = modalOpportunity?.userId ?? null;
            setModalOpportunity(null);
            setChatContextExchangeId(null);
            setChatContextPeerUserId(peerId);
            setActiveTab('chats');
          }}
        />

        <MobileBottomNav
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          hasActiveExchange={Boolean(pendingRequest || activeTransaction)}
        />

        <OnboardingModal open={showOnboarding} onComplete={handleCompleteOnboarding} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F8FF] dark:bg-[#0B1426] text-[#172B4D] dark:text-white transition-colors duration-300 pb-20 md:pb-6">
      <Header
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        notifications={notifications}
        onLogout={() => onNavigate('/login')}
      />

      <main className="max-w-[1648px] mx-auto px-4 sm:px-6 lg:px-8 pt-3.5 space-y-4">
        <AnimatePresence mode="wait">
          {activeTab === 'home' || activeTab === 'maps' ? (
            <motion.div
              key="tab-home"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: ONPAY_EASE }}
              className="space-y-4"
            >
              <WelcomeBanner />

              <div className="grid grid-cols-1 lg:grid-cols-[55fr_45fr] gap-5 items-start">
                <div className="space-y-3.5 min-w-0">
                  <LiveLocationMap
                    userLocation={location}
                    accuracyMeters={accuracyMeters}
                    geoStatus={geoStatus}
                    geoError={geoError}
                    isPreviewFallback={isPreviewFallback}
                    isLiveGps={isLiveGps}
                    locationLabel={locationLabel}
                    nearbyUsers={filteredNearbyUsers}
                    radiusKm={radiusKm}
                    onRadiusChange={setRadiusKm}
                    onRetryLocation={retryLocation}
                    onEnablePreview={enablePreviewLocation}
                    selectedUserId={selectedUserId}
                    onSelectUser={(u) => setSelectedUserId(u?.id ?? null)}
                    onOpenUserDetails={handleOpenUserDetails}
                  />

                  <MapStatsBar
                    totalNearby={nearbyUsers.length}
                    haveCashCount={haveCashCount}
                    needCashCount={needCashCount}
                    radiusKm={radiusKm}
                    isRefreshing={loadingData}
                  />
                </div>

                <div className="space-y-4 min-w-0">
                  <ActionButtons
                    activeIntent={intentFilter}
                    userLocation={location}
                    accuracyMeters={accuracyMeters}
                    geoStatus={geoStatus}
                    isLiveGps={isLiveGps}
                    onRetryLocation={retryLocation}
                    onRequestSubmitted={handleRequestSubmitted}
                  />

                  {pendingRequest && (
                    <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                      <div className="flex items-center gap-2.5 text-xs">
                        <Clock className="w-4 h-4 text-[#2563EB] shrink-0" />
                        <div>
                          <span className="font-bold text-[#172B4D] dark:text-white">
                            {t('actions.activePending', {
                              type:
                                pendingRequest.transaction_type === 'NEED_CASH'
                                  ? t('actions.needCash')
                                  : t('actions.haveCash'),
                              amount: formatInr(pendingRequest.amount),
                            })}
                          </span>
                          <span className="block text-[11px] text-[#718096] dark:text-slate-400">
                            {suggestions.length > 0
                              ? t('actions.matchesReady', { count: suggestions.length })
                              : t('actions.waitingRadar')}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {suggestions.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('transactions')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#173B72] cursor-pointer"
                          >
                            {t('actions.viewMatches')}
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={cancellingPending}
                          onClick={handleCancelPending}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                        >
                          {cancellingPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                          {t('common.cancel')}
                        </button>
                      </div>
                    </div>
                  )}

                  {activeTransaction && (
                    <div className="rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-xs">
                        <ShieldCheck className="w-4 h-4 text-[#16A36A] shrink-0" />
                        <div>
                          <span className="font-bold text-[#172B4D] dark:text-white">
                            {activeTransaction.status.replaceAll('_', ' ')} &bull; {activeTransaction.otherParticipant.fullName} &bull; {formatInr(activeTransaction.amountInr)}
                          </span>
                          <span className="block text-[11px] text-[#475569] dark:text-slate-300">
                            {t('actions.openExchangeHint')}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('transactions')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#16A36A] text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                      >
                        {t('actions.openExchange')}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <CurrentlyAvailable
                    opportunities={filteredOpportunities}
                    allCount={opportunities.length}
                    needCashCount={needCashCount}
                    haveCashCount={haveCashCount}
                    loading={loadingData && opportunities.length === 0 && location !== null}
                    activeFilter={activeFilter}
                    onSelectFilter={handleSelectFilter}
                    onViewDetails={(opp) => setModalOpportunity(opp)}
                  />
                </div>
              </div>
            </motion.div>
          ) : activeTab === 'transactions' ? (
            <motion.div
              key="tab-transactions"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: ONPAY_EASE }}
            >
              <TransactionsView
                transactions={transactions}
                requests={myRequests}
                suggestions={suggestions}
                loading={loadingTx}
                error={txError}
                onRefresh={refreshAll}
                onNavigateToAddUpi={(exchangeId) => {
                  setProfileContextExchangeId(exchangeId);
                  setActiveTab('profile');
                }}
                onBackHome={() => setActiveTab('home')}
              />
            </motion.div>
          ) : activeTab === 'profile' ? (
            <motion.div
              key="tab-profile"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: ONPAY_EASE }}
            >
              <ProfileView
                highlightUpiField={Boolean(profileContextExchangeId)}
                returnExchangeId={profileContextExchangeId}
                onReplayTutorial={() => setShowOnboarding(true)}
                onReturnToExchange={() => {
                  setProfileContextExchangeId(null);
                  setActiveTab('transactions');
                  refreshAll();
                }}
                onBackHome={() => setActiveTab('home')}
              />
            </motion.div>
          ) : activeTab === 'chats' ? (
            <motion.div
              key="tab-chats"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: ONPAY_EASE }}
            >
              <ChatView
                initialExchangeId={chatContextExchangeId}
                onClearInitialExchange={() => setChatContextExchangeId(null)}
                initialPeerUserId={chatContextPeerUserId}
                onClearInitialPeer={() => setChatContextPeerUserId(null)}
                onBackHome={() => setActiveTab('home')}
              />
            </motion.div>
          ) : (
            <motion.div
              key={`tab-${activeTab}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: ONPAY_EASE }}
            >
              <TabPlaceholder
                tab={activeTab}
                onBackHome={() => setActiveTab('home')}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <OpportunityDetailsModal
        opportunity={modalOpportunity}
        onClose={() => setModalOpportunity(null)}
        onProceedToChat={() => {
          const peerId = modalOpportunity?.userId ?? null;
          setModalOpportunity(null);
          setChatContextExchangeId(null);
          setChatContextPeerUserId(peerId);
          setActiveTab('chats');
        }}
      />

      <BottomNav activeTab={activeTab} onChangeTab={setActiveTab} />

      <OnboardingModal open={showOnboarding} onComplete={handleCompleteOnboarding} />
    </div>
  );
};
