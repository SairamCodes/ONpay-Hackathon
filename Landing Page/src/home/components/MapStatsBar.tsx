import React from 'react';
import { Banknote, MapPin, Users, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface MapStatsBarProps {
  totalNearby: number;
  haveCashCount: number;
  needCashCount: number;
  radiusKm: number;
  isRefreshing: boolean;
}

export const MapStatsBar: React.FC<MapStatsBarProps> = ({
  totalNearby,
  haveCashCount,
  needCashCount,
  radiusKm,
  isRefreshing,
}) => {
  const { t } = useTranslation();

  return (
    <div className="rounded-2xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] shadow-[0_4px_18px_-6px_rgba(23,43,77,0.06)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors duration-300">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-5 flex-1 min-w-0">
        {/* 1. People Nearby */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-[#172B4D] dark:text-white leading-none">
              {totalNearby}
            </div>
            <div className="text-[11px] text-[#718096] dark:text-slate-400 mt-0.5 whitespace-nowrap">
              {t('stats.peopleNearby')}
            </div>
          </div>
        </div>

        {/* 2. Have Cash */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#16A36A] flex items-center justify-center shrink-0">
            <Banknote className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-[#172B4D] dark:text-white leading-none">
              {haveCashCount}
            </div>
            <div className="text-[11px] text-[#718096] dark:text-slate-400 mt-0.5 whitespace-nowrap">
              {t('stats.haveCash')}
            </div>
          </div>
        </div>

        {/* 3. Need Cash */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-[#172B4D] dark:text-white leading-none">
              {needCashCount}
            </div>
            <div className="text-[11px] text-[#718096] dark:text-slate-400 mt-0.5 whitespace-nowrap">
              {t('stats.needCash')}
            </div>
          </div>
        </div>

        {/* 4. Search Radius */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#F4F8FF] dark:bg-[#182B4D] text-[#173B72] dark:text-blue-300 flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-[#172B4D] dark:text-white leading-none">
              {radiusKm} {t('map.km')}
            </div>
            <div className="text-[11px] text-[#718096] dark:text-slate-400 mt-0.5 whitespace-nowrap">
              {t('stats.searchRadius')}
            </div>
          </div>
        </div>
      </div>

      {/* Auto Refresh Indicator */}
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/40 text-[11px] font-semibold text-[#16A36A] shrink-0">
        <span
          className={`w-1.5 h-1.5 rounded-full bg-[#16A36A] ${
            isRefreshing ? 'animate-ping' : 'animate-pulse'
          }`}
        />
        <span>{t('stats.autoRefresh')}</span>
      </div>
    </div>
  );
};
