import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  ArrowUpDown,
  BarChart3,
  MapPin,
  Sparkles,
} from 'lucide-react';
import type { ExchangeOpportunity, ExchangeType } from '../types/onpay';
import { formatDistance, formatInr } from '../utils/geo';
import { opportunitiesContainer, staggeredCard } from '../utils/motion';
import { UserAvatar } from './UserAvatar';

interface CurrentlyAvailableProps {
  opportunities: ExchangeOpportunity[];
  allCount: number;
  needCashCount: number;
  haveCashCount: number;
  loading: boolean;
  activeFilter: ExchangeType | null;
  onSelectFilter: (filter: ExchangeType | null) => void;
  onViewDetails: (opportunity: ExchangeOpportunity) => void;
}

type SortMode = 'nearest' | 'amount_desc';

export const CurrentlyAvailable: React.FC<CurrentlyAvailableProps> = ({
  opportunities,
  allCount,
  needCashCount,
  haveCashCount,
  loading,
  activeFilter,
  onSelectFilter,
  onViewDetails,
}) => {
  const { t } = useTranslation();
  const [sortBy, setSortBy] = useState<SortMode>('nearest');
  const [showAll, setShowAll] = useState(false);

  const sortedOpportunities = useMemo(() => {
    const copy = [...opportunities];
    if (sortBy === 'amount_desc') {
      copy.sort((a, b) => b.amountInr - a.amountInr);
    } else {
      copy.sort((a, b) => a.distanceMeters - b.distanceMeters);
    }
    return showAll ? copy : copy.slice(0, 4);
  }, [opportunities, sortBy, showAll]);

  return (
    <section aria-label={t('opportunities.title')} className="space-y-3">
      {/* Heading Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#2563EB]" />
          <h2 className="text-sm sm:text-base font-bold text-[#172B4D] dark:text-white tracking-tight">
            {t('opportunities.title')}
          </h2>
        </div>

        {opportunities.length > 4 && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
          >
            {showAll ? t('opportunities.showLess') : t('opportunities.viewAll')}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Filter Pills + Sort Dropdown Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectFilter(null)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              activeFilter === null
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'bg-white dark:bg-[#12203B] text-[#718096] dark:text-slate-300 border border-[#E5EDF8] dark:border-[#1E355E] hover:text-[#172B4D]'
            }`}
          >
            {t('opportunities.all')} ({allCount})
          </button>
          <button
            type="button"
            onClick={() =>
              onSelectFilter(activeFilter === 'need_cash' ? null : 'need_cash')
            }
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              activeFilter === 'need_cash'
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'bg-white dark:bg-[#12203B] text-[#718096] dark:text-slate-300 border border-[#E5EDF8] dark:border-[#1E355E] hover:text-[#172B4D]'
            }`}
          >
            {t('opportunities.needCash')} ({needCashCount})
          </button>
          <button
            type="button"
            onClick={() =>
              onSelectFilter(activeFilter === 'have_cash' ? null : 'have_cash')
            }
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              activeFilter === 'have_cash'
                ? 'bg-[#2563EB] text-white shadow-xs'
                : 'bg-white dark:bg-[#12203B] text-[#718096] dark:text-slate-300 border border-[#E5EDF8] dark:border-[#1E355E] hover:text-[#172B4D]'
            }`}
          >
            {t('opportunities.haveCash')} ({haveCashCount})
          </button>
        </div>

        <div className="relative inline-flex items-center">
          <ArrowUpDown className="w-3.5 h-3.5 text-[#718096] absolute left-2.5 pointer-events-none" />
          <select
            aria-label={t('opportunities.title')}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortMode)}
            className="pl-7 pr-3 py-1.5 rounded-full bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] text-xs font-semibold text-[#172B4D] dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 cursor-pointer"
          >
            <option value="nearest">{t('opportunities.nearest')}</option>
            <option value="amount_desc">{t('opportunities.highestAmount')}</option>
          </select>
        </div>
      </div>

      {/* Compact White Rounded Transaction Rows */}
      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-16 rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] px-4 flex items-center gap-3 animate-pulse"
            >
              <div className="w-9 h-9 rounded-full bg-[#DCEBFF] dark:bg-[#182B4D]" />
              <div className="h-3.5 w-28 rounded bg-[#DCEBFF] dark:bg-[#182B4D]" />
            </div>
          ))}
        </div>
      ) : sortedOpportunities.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] p-6 text-center shadow-xs">
          <div className="w-10 h-10 rounded-2xl bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center mx-auto mb-2">
            <Sparkles className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-[#172B4D] dark:text-white">
            {t('opportunities.emptyTitle')}
          </p>
          <p className="text-xs text-[#718096] dark:text-slate-300 mt-1">
            {t('opportunities.emptyDesc')}
          </p>
        </div>
      ) : (
        <motion.div
          variants={opportunitiesContainer}
          initial="hidden"
          animate="visible"
          className="space-y-2.5"
        >
          {sortedOpportunities.map((opp) => {
            const isHaveCash = opp.exchangeType === 'have_cash';
            const isInTenMin = opp.availability === 'in_10_min';

            return (
              <motion.div
                key={opp.id}
                variants={staggeredCard}
                whileHover={{ y: -1.5, transition: { duration: 0.16 } }}
                className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] px-3.5 py-2.5 shadow-[0_3px_12px_-6px_rgba(23,43,77,0.08)] hover:shadow-[0_8px_20px_-6px_rgba(37,99,235,0.16)] transition-all flex items-center justify-between gap-2.5"
              >
                {/* Avatar + Name + Distance */}
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <UserAvatar preference={opp.avatarPreference} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-[#172B4D] dark:text-white truncate">
                      {opp.displayName}
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-[#718096] dark:text-slate-400 truncate">
                      <MapPin className="w-3 h-3 text-[#718096] shrink-0" />
                      <span>{t('opportunities.away', { distance: formatDistance(opp.distanceMeters) })}</span>
                    </div>
                  </div>
                </div>

                {/* Amount + Exchange Type Pill */}
                <div className="flex flex-col items-start shrink-0 min-w-[78px]">
                  <span className="text-xs sm:text-sm font-bold text-[#172B4D] dark:text-white leading-tight">
                    {formatInr(opp.amountInr)}
                  </span>
                  <span
                    className={`mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                      isHaveCash
                        ? 'bg-emerald-50 text-[#16A36A] dark:bg-emerald-950/60'
                        : 'bg-[#EAF2FF] text-[#2563EB] dark:bg-[#182B4D] dark:text-[#60A5FA]'
                    }`}
                  >
                    {isHaveCash ? t('opportunities.haveCash') : t('opportunities.needCash')}
                  </span>
                </div>

                {/* Availability Status */}
                <div className="hidden sm:flex items-center gap-1.5 text-xs font-semibold shrink-0 min-w-[76px]">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isInTenMin ? 'bg-amber-500' : 'bg-[#16A36A]'
                    }`}
                  />
                  <span
                    className={
                      isInTenMin
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-[#16A36A]'
                    }
                  >
                    {isInTenMin ? t('opportunities.inTenMin') : t('opportunities.available')}
                  </span>
                </div>

                {/* Details Action */}
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() => onViewDetails(opp)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F4F8FF] dark:bg-[#182B4D] border border-[#E5EDF8] dark:border-[#1E355E] hover:bg-[#2563EB] hover:border-[#2563EB] text-[#2563EB] dark:text-[#60A5FA] hover:text-white text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                >
                  {t('opportunities.viewDetails')}
                  <ArrowRight className="w-3 h-3" />
                </motion.button>
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </section>
  );
};
