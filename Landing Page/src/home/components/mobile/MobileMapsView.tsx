import React from 'react';
import {
  ArrowRight,
  Banknote,
  HandCoins,
  MapPin,
  Star,
  Users,
  X,
} from 'lucide-react';
import type { GeolocationStatus } from '../../hooks/useGeolocation';
import type { Coordinates, ExchangeType, NearbyUser } from '../../types/onpay';
import { formatDistance, formatInr } from '../../utils/geo';
import { LiveLocationMap } from '../LiveLocationMap';
import { UserAvatar } from '../UserAvatar';

interface MobileMapsViewProps {
  userLocation: Coordinates | null;
  accuracyMeters: number | null;
  geoStatus: GeolocationStatus;
  geoError: string | null;
  isPreviewFallback: boolean;
  isLiveGps: boolean;
  locationLabel: string;
  nearbyUsers: NearbyUser[];
  allCount: number;
  haveCashCount: number;
  needCashCount: number;
  radiusKm: number;
  activeFilter: ExchangeType | null;
  onSelectFilter: (filter: ExchangeType | null) => void;
  onRadiusChange: (km: number) => void;
  onRetryLocation: () => void;
  onEnablePreview: () => void;
  selectedUserId: string | null;
  onSelectUser: (user: NearbyUser | null) => void;
  onOpenUserDetails: (user: NearbyUser) => void;
}

export const MobileMapsView: React.FC<MobileMapsViewProps> = ({
  userLocation,
  accuracyMeters,
  geoStatus,
  geoError,
  isPreviewFallback,
  isLiveGps,
  locationLabel,
  nearbyUsers,
  allCount,
  haveCashCount,
  needCashCount,
  radiusKm,
  activeFilter,
  onSelectFilter,
  onRadiusChange,
  onRetryLocation,
  onEnablePreview,
  selectedUserId,
  onSelectUser,
  onOpenUserDetails,
}) => {
  const selectedUser =
    nearbyUsers.find((u) => u.id === selectedUserId) ?? null;

  return (
    <div className="relative w-full h-full flex flex-col overflow-hidden">
      <div className="flex-1 min-h-0 relative">
        <LiveLocationMap
          fullScreen
          userLocation={userLocation}
          accuracyMeters={accuracyMeters}
          geoStatus={geoStatus}
          geoError={geoError}
          isPreviewFallback={isPreviewFallback}
          isLiveGps={isLiveGps}
          locationLabel={locationLabel}
          nearbyUsers={nearbyUsers}
          radiusKm={radiusKm}
          onRadiusChange={onRadiusChange}
          onRetryLocation={onRetryLocation}
          onEnablePreview={onEnablePreview}
          selectedUserId={selectedUserId}
          onSelectUser={onSelectUser}
          onOpenUserDetails={onOpenUserDetails}
        />

        {/* Snapchat-inspired Selected User Card OR Filter Bar */}
        {selectedUser ? (
          <div className="absolute inset-x-3 bottom-3 z-20">
            <div className="rounded-3xl bg-white/95 dark:bg-[#12203B]/95 backdrop-blur-md shadow-[0_14px_36px_rgba(10,26,68,0.24)] border border-[#E5EDF8] dark:border-[#1E355E] p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    preference={selectedUser.avatarPreference}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-[#172B4D] dark:text-white truncate">
                        {selectedUser.displayName}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          selectedUser.exchangeType === 'have_cash'
                            ? 'bg-emerald-50 text-[#16A36A] dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-[#EAF2FF] text-[#2563EB] dark:bg-[#182B4D] dark:text-[#60A5FA]'
                        }`}
                      >
                        {selectedUser.exchangeType === 'have_cash'
                          ? 'Have Cash'
                          : 'Need Cash'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-[#718096] dark:text-slate-400 mt-0.5">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 text-[#2563EB] shrink-0" />
                        {selectedUser.campusArea}
                      </span>
                      <span>&bull;</span>
                      <span>{formatDistance(selectedUser.distanceMeters)}</span>
                      <span>&bull;</span>
                      <span className="inline-flex items-center gap-0.5 text-amber-500 font-semibold">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {selectedUser.rating.toFixed(1)}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectUser(null)}
                  aria-label="Close user card"
                  className="w-8 h-8 rounded-full bg-[#F4F8FF] dark:bg-[#182B4D] text-[#718096] hover:text-[#172B4D] dark:hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#718096] dark:text-slate-400">
                    Exchange Amount
                  </span>
                  <div className="text-lg font-extrabold text-[#172B4D] dark:text-white tabular-nums leading-tight">
                    {formatInr(selectedUser.amountInr)}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenUserDetails(selectedUser)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold shadow-sm cursor-pointer min-h-[42px]"
                >
                  <span>View Exchange</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="absolute inset-x-3 bottom-3 z-10 pointer-events-none flex justify-center">
            <div className="pointer-events-auto inline-flex items-center gap-1 p-1 rounded-2xl bg-white/95 dark:bg-[#12203B]/95 backdrop-blur-md shadow-[0_10px_28px_rgba(10,26,68,0.18)] border border-[#E5EDF8] dark:border-[#1E355E] max-w-full overflow-x-auto">
              <button
                type="button"
                onClick={() => onSelectFilter(null)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer min-h-[36px] ${
                  activeFilter === null
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'text-[#475569] dark:text-slate-300 hover:bg-[#EAF2FF] dark:hover:bg-[#182B4D]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>All ({allCount})</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onSelectFilter(activeFilter === 'have_cash' ? null : 'have_cash')
                }
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer min-h-[36px] ${
                  activeFilter === 'have_cash'
                    ? 'bg-[#16A36A] text-white shadow-xs'
                    : 'text-[#475569] dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-[#182B4D]'
                }`}
              >
                <Banknote className="w-3.5 h-3.5" />
                <span>Have Cash ({haveCashCount})</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onSelectFilter(activeFilter === 'need_cash' ? null : 'need_cash')
                }
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer min-h-[36px] ${
                  activeFilter === 'need_cash'
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'text-[#475569] dark:text-slate-300 hover:bg-[#EAF2FF] dark:hover:bg-[#182B4D]'
                }`}
              >
                <HandCoins className="w-3.5 h-3.5" />
                <span>Need Cash ({needCashCount})</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
