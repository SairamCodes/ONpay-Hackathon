import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import {
  AlertTriangle,
  Compass,
  LocateFixed,
  Lock,
  MapPinOff,
  Minus,
  Plus,
  Users,
} from 'lucide-react';
import type { GeolocationStatus } from '../hooks/useGeolocation';
import type { Coordinates, NearbyUser } from '../types/onpay';
import { formatDistance, formatInr } from '../utils/geo';
import { mapEntrance } from '../utils/motion';
import { buildMarkerAvatarHtml } from './UserAvatar';

// Vite bundles MapLibre into the application chunk, so its default relative worker
// URL would point at a file that is not emitted beside that chunk. Emit the worker
// as a Vite asset and give MapLibre its production-safe URL explicitly.
maplibregl.setWorkerUrl(maplibreWorkerUrl);

interface LiveLocationMapProps {
  userLocation: Coordinates | null;
  accuracyMeters: number | null;
  geoStatus: GeolocationStatus;
  geoError: string | null;
  isPreviewFallback: boolean;
  isLiveGps: boolean;
  locationLabel: string;
  nearbyUsers: NearbyUser[];
  radiusKm: number;
  onRadiusChange: (km: number) => void;
  onRetryLocation: () => void;
  onEnablePreview: () => void;
  selectedUserId: string | null;
  onSelectUser: (user: NearbyUser | null) => void;
  onOpenUserDetails: (user: NearbyUser) => void;
  fullScreen?: boolean;
}

type MapLoadError =
  | { type: 'missing_key'; message: string }
  | { type: 'invalid_key'; message: string }
  | { type: 'network'; message: string }
  | null;

const MAPTILER_API_KEY = (
  import.meta.env.VITE_MAPTILER_API_KEY as string | undefined
)?.trim();

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createRadiusGeoJson(center: Coordinates, radiusKm: number) {
  const points = 64;
  const coords: [number, number][] = [];
  const earthRadiusKm = 6371;
  const latRad = (center.lat * Math.PI) / 180;

  for (let i = 0; i <= points; i++) {
    const angle = (i * 2 * Math.PI) / points;
    const dLat = (radiusKm / earthRadiusKm) * Math.cos(angle);
    const dLng = (radiusKm / (earthRadiusKm * Math.cos(latRad))) * Math.sin(angle);
    coords.push([
      center.lng + (dLng * 180) / Math.PI,
      center.lat + (dLat * 180) / Math.PI,
    ]);
  }

  return {
    type: 'Feature' as const,
    properties: {},
    geometry: {
      type: 'Polygon' as const,
      coordinates: [coords],
    },
  };
}

export const LiveLocationMap: React.FC<LiveLocationMapProps> = ({
  userLocation,
  accuracyMeters,
  geoStatus,
  geoError,
  isPreviewFallback,
  isLiveGps,
  locationLabel,
  nearbyUsers,
  radiusKm,
  onRadiusChange,
  onRetryLocation,
  onEnablePreview,
  selectedUserId,
  onSelectUser,
  onOpenUserDetails,
  fullScreen = false,
}) => {
  const { t } = useTranslation();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const selfMarkerRef = useRef<maplibregl.Marker | null>(null);
  const peerMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const styleLoadedRef = useRef(false);
  const hasCenteredOnLiveGpsRef = useRef(false);

  const [mapError, setMapError] = useState<MapLoadError>(() =>
    !MAPTILER_API_KEY
      ? {
          type: 'missing_key',
          message:
            'MapTiler API key is missing. Configure VITE_MAPTILER_API_KEY in your environment to load the campus map.',
        }
      : null
  );
  const [retryCounter, setRetryCounter] = useState(0);

  // Initialize MapLibre GL JS with MapTiler Streets v4 vector style
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!MAPTILER_API_KEY || !userLocation || !container || mapRef.current) return;

    const styleUrl = `https://api.maptiler.com/maps/streets-v4/style.json?key=${encodeURIComponent(
      MAPTILER_API_KEY
    )}`;

    const map = new maplibregl.Map({
      container,
      style: styleUrl,
      center: [userLocation.lng, userLocation.lat],
      zoom: 14.6,
      pitch: 20,
      attributionControl: false,
    });

    const addRadiusLayers = () => {
      if (!map.getSource('onpay-radius')) {
        map.addSource('onpay-radius', {
          type: 'geojson',
          data: createRadiusGeoJson(userLocation, radiusKm),
        });

        map.addLayer({
          id: 'onpay-radius-fill',
          type: 'fill',
          source: 'onpay-radius',
          paint: {
            'fill-color': '#2563EB',
            'fill-opacity': 0.08,
          },
        });

        map.addLayer({
          id: 'onpay-radius-outline',
          type: 'line',
          source: 'onpay-radius',
          paint: {
            'line-color': '#2563EB',
            'line-width': 2,
            'line-opacity': 0.6,
            'line-dasharray': [3, 2],
          },
        });
      }
    };

    map.on('load', () => {
      styleLoadedRef.current = true;
      setMapError(null);
      map.resize();
      addRadiusLayers();
    });

    map.on('style.load', () => {
      styleLoadedRef.current = true;
      setMapError(null);
      addRadiusLayers();
    });

    map.on('error', (evt: { error?: { status?: number; message?: string } }) => {
      const status = evt?.error?.status;
      const msg = evt?.error?.message ?? '';

      if (status === 401 || status === 403 || /401|403|unauthorized|forbidden/i.test(msg)) {
        setMapError({
          type: 'invalid_key',
          message:
            'MapTiler API key is invalid or restricted for this origin. Verify VITE_MAPTILER_API_KEY.',
        });
      } else if (!styleLoadedRef.current) {
        setMapError({
          type: 'network',
          message:
            'Unable to load MapTiler Streets vector tiles. Please check your network connection and retry.',
        });
      }
    });

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(container);

    mapRef.current = map;
    const markersMap = peerMarkersRef.current;

    return () => {
      resizeObserver.disconnect();
      markersMap.forEach((m) => m.remove());
      markersMap.clear();
      selfMarkerRef.current?.remove();
      selfMarkerRef.current = null;
      styleLoadedRef.current = false;
      hasCenteredOnLiveGpsRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, [userLocation !== null, retryCounter]); // eslint-disable-line react-hooks/exhaustive-deps

  // Center map on user's real coordinates when live GPS is acquired & update pulsing marker + radius
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userLocation) return;

    if (isLiveGps && !hasCenteredOnLiveGpsRef.current) {
      hasCenteredOnLiveGpsRef.current = true;
      map.flyTo({
        center: [userLocation.lng, userLocation.lat],
        zoom: 14.8,
        pitch: 20,
        duration: 600,
      });
    }

    if (!selfMarkerRef.current) {
      const el = document.createElement('div');
      el.className = 'relative flex items-center justify-center w-14 h-14 pointer-events-none';
      el.innerHTML = `
        <span class="onpay-gps-ring absolute w-10 h-10 rounded-full bg-[#2563EB]/30"></span>
        <span class="absolute w-7 h-7 rounded-full bg-[#60A5FA]/35"></span>
        <span class="relative w-4 h-4 rounded-full bg-[#2563EB] border-[3px] border-white shadow-[0_3px_12px_rgba(37,99,235,0.6)]"></span>
      `;
      selfMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([userLocation.lng, userLocation.lat])
        .addTo(map);
    } else {
      selfMarkerRef.current.setLngLat([userLocation.lng, userLocation.lat]);
    }

    if (styleLoadedRef.current) {
      const src = map.getSource('onpay-radius') as maplibregl.GeoJSONSource | undefined;
      if (src) {
        src.setData(createRadiusGeoJson(userLocation, radiusKm));
      }
    }
  }, [userLocation, radiusKm, isLiveGps]);

  // Sync nearby 3D avatar markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const currentIds = new Set(nearbyUsers.map((u) => u.id));
    peerMarkersRef.current.forEach((marker, id) => {
      if (!currentIds.has(id)) {
        marker.remove();
        peerMarkersRef.current.delete(id);
      }
    });

    nearbyUsers.forEach((peer) => {
      const isSelected = peer.id === selectedUserId;
      const existing = peerMarkersRef.current.get(peer.id);

      const typeLabel = peer.exchangeType === 'have_cash' ? 'Have Cash' : 'Need Cash';
      const typeBg = peer.exchangeType === 'have_cash' ? '#ECFDF5' : '#EFF5FF';
      const typeColor = peer.exchangeType === 'have_cash' ? '#16A36A' : '#2563EB';

      const popupEl = document.createElement('div');
      popupEl.style.padding = '14px';
      popupEl.style.background = '#FFFFFF';
      popupEl.style.color = '#172B4D';
      popupEl.style.minWidth = '215px';
      popupEl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;padding-right:16px;">
          <div style="font-weight:700;font-size:14px;color:#172B4D;">${escapeHtml(peer.displayName)}</div>
          <span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:9999px;background:${typeBg};color:${typeColor};">${typeLabel}</span>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;color:#718096;margin-bottom:10px;">
          <span>${escapeHtml(peer.campusArea)}</span>
          <span style="font-weight:600;color:#2563EB;">${formatDistance(peer.distanceMeters)}</span>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;padding-top:10px;border-top:1px solid #E5EDF8;">
          <div>
            <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.04em;color:#718096;">Amount</div>
            <div style="font-weight:700;font-size:15px;color:#172B4D;">${formatInr(peer.amountInr)}</div>
          </div>
          <button type="button" data-action="details" style="background:#2563EB;color:#FFFFFF;border:none;border-radius:10px;padding:7px 12px;font-size:12px;font-weight:600;cursor:pointer;">
            View Details
          </button>
        </div>
      `;

      const detailsBtn = popupEl.querySelector('[data-action="details"]');
      if (detailsBtn) {
        detailsBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          onOpenUserDetails(peer);
        });
      }

      const popup = new maplibregl.Popup({ offset: 26, closeButton: true }).setDOMContent(popupEl);

      if (existing) {
        existing.setLngLat([peer.approximateLocation.lng, peer.approximateLocation.lat]);
        existing.setPopup(popup);
        const inner = existing.getElement().firstElementChild as HTMLElement | null;
        if (inner) {
          inner.innerHTML = buildMarkerAvatarHtml(
            peer.firstName,
            peer.avatarPreference,
            peer.exchangeType,
            isSelected
          );
        }
      } else {
        const el = document.createElement('div');
        el.className = 'cursor-pointer';
        const inner = document.createElement('div');
        inner.className = 'onpay-marker-enter';
        inner.innerHTML = buildMarkerAvatarHtml(
          peer.firstName,
          peer.avatarPreference,
          peer.exchangeType,
          isSelected
        );
        el.appendChild(inner);
        el.addEventListener('click', () => {
          onSelectUser(peer);
        });

        const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
          .setLngLat([peer.approximateLocation.lng, peer.approximateLocation.lat])
          .setPopup(popup)
          .addTo(map);

        peerMarkersRef.current.set(peer.id, marker);
      }
    });
  }, [nearbyUsers, selectedUserId, onSelectUser, onOpenUserDetails]);

  const handleZoomIn = () => mapRef.current?.zoomIn({ duration: 280 });
  const handleZoomOut = () => mapRef.current?.zoomOut({ duration: 280 });
  const handleRecenter = () => {
    if (mapRef.current && userLocation) {
      mapRef.current.flyTo({
        center: [userLocation.lng, userLocation.lat],
        zoom: 14.8,
        pitch: 20,
        duration: 650,
      });
    }
  };

  const handleRetryMap = () => {
    setMapError(null);
    setRetryCounter((c) => c + 1);
  };

  const extraCount = Math.max(0, nearbyUsers.length - 5);

  return (
    <motion.section
      variants={mapEntrance}
      initial="hidden"
      animate="visible"
      aria-label={t('map.ariaLabel')}
      className={
        fullScreen
          ? 'relative w-full h-full min-h-[320px] overflow-hidden bg-[#EAF2FF] dark:bg-[#12203B]'
          : 'relative w-full h-[420px] sm:h-[450px] lg:h-[465px] rounded-3xl overflow-hidden bg-[#EAF2FF] dark:bg-[#12203B] shadow-[0_12px_36px_-10px_rgba(37,99,235,0.16),0_4px_14px_-4px_rgba(23,43,77,0.06)] border border-[#E5EDF8] dark:border-[#1E355E]'
      }
    >
      {mapError ? (
        <div className="w-full h-full flex flex-col items-center justify-center bg-[#EAF2FF] dark:bg-[#152544] px-6 text-center">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 flex items-center justify-center mb-3">
            <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="text-sm font-bold text-[#172B4D] dark:text-white">
            {mapError.type === 'missing_key'
              ? 'Map Configuration Required'
              : mapError.type === 'invalid_key'
              ? 'MapTiler Authorization Error'
              : 'Map Tile Network Error'}
          </p>
          <p className="text-xs text-[#718096] dark:text-slate-300 mt-1 max-w-sm">
            {mapError.message}
          </p>
          {mapError.type !== 'missing_key' && (
            <button
              type="button"
              onClick={handleRetryMap}
              className="mt-4 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              {t('map.retryMap')}
            </button>
          )}
        </div>
      ) : userLocation ? (
        <>
          <div
            ref={mapContainerRef}
            style={{ width: '100%', height: '100%', minHeight: fullScreen ? '100%' : '420px' }}
          />

          {/* Top-Left Floating Live Pill */}
          <div className="absolute top-3.5 left-3.5 z-10 inline-flex items-center gap-2 p-1 pr-3.5 rounded-full bg-white/95 backdrop-blur-md shadow-[0_6px_20px_rgba(23,43,77,0.12)] border border-[#E5EDF8]">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold text-white ${
                isPreviewFallback
                  ? 'bg-amber-500'
                  : isLiveGps
                  ? 'bg-[#16A36A]'
                  : 'bg-slate-500'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              {locationLabel}
            </span>
            <span className="text-xs font-semibold text-[#172B4D]">
              {t('map.peopleWithin', { count: nearbyUsers.length, radius: radiusKm })}
            </span>
          </div>

          {/* Top-Right Floating Controls (Recenter, Zoom, Optional Cluster Pill) */}
          <div className="absolute top-3.5 right-3.5 z-10 flex flex-col items-end gap-2">
            <motion.button
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={handleRecenter}
              aria-label={t('map.recenter')}
              title={t('map.recenter')}
              className="w-10 h-10 rounded-2xl bg-white/95 backdrop-blur-md shadow-[0_6px_20px_rgba(23,43,77,0.12)] border border-[#E5EDF8] text-[#172B4D] hover:text-[#2563EB] flex items-center justify-center transition-colors cursor-pointer"
            >
              <LocateFixed className="w-4 h-4" />
            </motion.button>

            <div className="flex flex-col rounded-2xl bg-white/95 backdrop-blur-md shadow-[0_6px_20px_rgba(23,43,77,0.12)] border border-[#E5EDF8] overflow-hidden">
              <button
                type="button"
                onClick={handleZoomIn}
                aria-label={t('map.zoomIn')}
                className="w-10 h-9 flex items-center justify-center text-[#172B4D] hover:bg-[#EAF2FF] hover:text-[#2563EB] transition-colors border-b border-[#E5EDF8] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleZoomOut}
                aria-label={t('map.zoomOut')}
                className="w-10 h-9 flex items-center justify-center text-[#172B4D] hover:bg-[#EAF2FF] hover:text-[#2563EB] transition-colors cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
            </div>

            {extraCount > 0 && (
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#2563EB] text-white text-xs font-bold shadow-md">
                <Users className="w-3.5 h-3.5" />
                <span>+{extraCount}</span>
              </div>
            )}
          </div>

          {/* Bottom-Left Floating Search Radius Selector */}
          <div
            className={`absolute ${
              fullScreen ? 'bottom-16 left-3.5' : 'bottom-3.5 left-3.5'
            } z-10 flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl bg-white/95 backdrop-blur-md shadow-[0_6px_20px_rgba(23,43,77,0.12)] border border-[#E5EDF8]`}
          >
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-[#172B4D] pr-1">
              <Compass className="w-3.5 h-3.5 text-[#2563EB]" />
              {t('map.searchRadius')}
            </span>
            {[0.5, 1, 1.5, 2].map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => onRadiusChange(km)}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                  radiusKm === km
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-[#718096] hover:bg-[#EAF2FF] hover:text-[#2563EB]'
                }`}
              >
                {km} {t('map.km')}
              </button>
            ))}
          </div>

          {/* Bottom-Right Location Privacy & Accuracy Pill */}
          <div className="hidden sm:inline-flex absolute bottom-3.5 right-3.5 z-10 items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-white/95 backdrop-blur-md shadow-[0_6px_20px_rgba(23,43,77,0.12)] border border-[#E5EDF8] text-[11px] font-medium text-[#718096]">
            <Lock className="w-3 h-3 text-[#172B4D]" />
            <span>
              {isLiveGps && accuracyMeters !== null
                ? t('map.gpsAccuracy', { meters: accuracyMeters })
                : t('map.approxLocation')}
            </span>
          </div>
        </>
      ) : geoStatus === 'loading' ? (
        <div className="w-full h-full flex flex-col items-center justify-center bg-[#EAF2FF] dark:bg-[#152544] px-6 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#DCEBFF] dark:bg-[#1E3A8A] flex items-center justify-center mb-3">
            <LocateFixed className="w-6 h-6 text-[#2563EB] dark:text-[#60A5FA] animate-pulse" />
          </div>
          <p className="text-sm font-bold text-[#172B4D] dark:text-white">
            {t('map.acquiringGps')}
          </p>
          <p className="text-xs text-[#718096] dark:text-slate-300 mt-1 max-w-xs">
            {t('map.allowLocationHint')}
          </p>
        </div>
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center bg-[#EAF2FF] dark:bg-[#152544] px-6 text-center">
          <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center mb-3">
            <MapPinOff className="w-6 h-6 text-rose-600 dark:text-rose-400" />
          </div>
          <p className="text-sm font-bold text-[#172B4D] dark:text-white">
            {geoStatus === 'denied'
              ? t('map.permissionNeeded')
              : t('map.gpsUnavailable')}
          </p>
          <p className="text-xs text-[#718096] dark:text-slate-300 mt-1 max-w-sm">
            {geoError ?? t('map.enableLocationHint')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4">
            <button
              type="button"
              onClick={onRetryLocation}
              className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              {t('map.retryGps')}
            </button>
            <button
              type="button"
              onClick={onEnablePreview}
              className="px-4 py-2 rounded-xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] text-[#172B4D] dark:text-slate-200 hover:bg-[#F4F8FF] text-xs font-semibold transition-colors cursor-pointer"
            >
              {t('map.previewMap')}
            </button>
          </div>
        </div>
      )}
    </motion.section>
  );
};
