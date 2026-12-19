import type { Coordinates } from '../types/onpay';

const EARTH_RADIUS_METERS = 6371000;

/**
 * Computes great-circle distance between two coordinates in meters (Haversine formula).
 */
export function calculateDistanceMeters(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;

  return Math.round(2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h)));
}

/**
 * Formats distance in meters into a clean human-readable string (e.g., "240 m" or "1.4 km").
 */
export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

/**
 * Privacy-preserving coordinate quantizer (~55m grid) so exact user GPS
 * coordinates are never exposed in public payloads.
 */
export function fuzzCoordinateForPrivacy(coords: Coordinates): Coordinates {
  const grid = 0.0005; // ~55 meters
  return {
    lat: Math.round(coords.lat / grid) * grid,
    lng: Math.round(coords.lng / grid) * grid,
  };
}

/**
 * Formats INR currency cleanly without unnecessary decimals.
 */
export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Reverse geocodes coordinates using MapTiler Geocoding API.
 * Never fabricates an address: returns null if unavailable or on error.
 */
export async function reverseGeocodeLocation(
  lat: number,
  lng: number
): Promise<string | null> {
  const apiKey = (
    import.meta.env.VITE_MAPTILER_API_KEY as string | undefined
  )?.trim();
  if (!apiKey) return null;

  try {
    const url = `https://api.maptiler.com/geocoding/${encodeURIComponent(
      lng.toString()
    )},${encodeURIComponent(lat.toString())}.json?key=${encodeURIComponent(
      apiKey
    )}&limit=1`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      features?: Array<{ place_name?: string; text?: string }>;
    };
    const feature = data.features?.[0];
    if (!feature) return null;
    return feature.place_name || feature.text || null;
  } catch {
    return null;
  }
}

export interface CampusLocationOption {
  id: string;
  label: string;
  coords: Coordinates;
}

export const CAMPUS_LOCATIONS: CampusLocationOption[] = [
  { id: 'main_campus', label: 'Main University Campus', coords: { lat: 28.545, lng: 77.1926 } },
  { id: 'library_gate', label: 'Central Library Gate', coords: { lat: 28.5456, lng: 77.1918 } },
  { id: 'main_canteen', label: 'Main Canteen', coords: { lat: 28.5443, lng: 77.1932 } },
  { id: 'hostel_block', label: 'Hostel Block A', coords: { lat: 28.5464, lng: 77.1941 } },
  { id: 'academic_block', label: 'Academic Block C', coords: { lat: 28.5439, lng: 77.1912 } },
];

const LAST_KNOWN_KEY = 'onpay_last_known_location';
const LAST_KNOWN_MAX_AGE_MS = 15 * 60 * 1000;

export interface StoredLocationFix {
  lat: number;
  lng: number;
  accuracyMeters: number;
  capturedAtIso: string;
  addressLabel?: string;
}

export function saveLastKnownLocation(fix: StoredLocationFix): void {
  if (typeof window === 'undefined') return;
  try {
    const quantized = fuzzCoordinateForPrivacy({ lat: fix.lat, lng: fix.lng });
    window.sessionStorage.setItem(
      LAST_KNOWN_KEY,
      JSON.stringify({
        ...fix,
        lat: quantized.lat,
        lng: quantized.lng,
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function getLastKnownLocation(): StoredLocationFix | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(LAST_KNOWN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredLocationFix;
    if (
      !Number.isFinite(parsed.lat) ||
      !Number.isFinite(parsed.lng) ||
      !parsed.capturedAtIso
    ) {
      return null;
    }
    const ageMs = Date.now() - new Date(parsed.capturedAtIso).getTime();
    if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > LAST_KNOWN_MAX_AGE_MS) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export type ReliableLocationResult =
  | {
      ok: true;
      lat: number;
      lng: number;
      accuracyMeters: number;
      source: 'gps_high' | 'gps_balanced' | 'last_known';
      capturedAtIso: string;
    }
  | {
      ok: false;
      reason: 'denied' | 'timeout' | 'unavailable' | 'unsupported';
    };

let inFlightLocationPromise: Promise<ReliableLocationResult> | null = null;

function getPositionOnce(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

/**
 * Acquires device GPS reliably:
 * 1. Prevents concurrent duplicate geolocation calls.
 * 2. Checks Permissions API when available to fail fast if denied.
 * 3. Tries high accuracy first (8s), falls back to balanced accuracy (10s) on timeout/unavailable.
 * 4. Falls back to recent (<15m) last-known location clearly flagged as `last_known`.
 */
export async function acquireReliablePosition(options?: {
  allowLastKnownFallback?: boolean;
}): Promise<ReliableLocationResult> {
  if (inFlightLocationPromise) {
    return inFlightLocationPromise;
  }

  const allowLastKnown = options?.allowLastKnownFallback !== false;

  inFlightLocationPromise = (async (): Promise<ReliableLocationResult> => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      return { ok: false, reason: 'unsupported' };
    }

    try {
      if ('permissions' in navigator && typeof navigator.permissions?.query === 'function') {
        const perm = await navigator.permissions.query({ name: 'geolocation' });
        if (perm.state === 'denied') {
          return { ok: false, reason: 'denied' };
        }
      }
    } catch {
      // Permissions API not supported for geolocation in some browsers; continue normally
    }

    const tryRecord = (pos: GeolocationPosition, source: 'gps_high' | 'gps_balanced'): ReliableLocationResult => {
      const capturedAtIso = new Date().toISOString();
      const accuracyMeters = Math.round(pos.coords.accuracy);
      saveLastKnownLocation({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracyMeters,
        capturedAtIso,
      });
      return {
        ok: true,
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracyMeters,
        source,
        capturedAtIso,
      };
    };

    try {
      const pos = await getPositionOnce({
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 15000,
      });
      return tryRecord(pos, 'gps_high');
    } catch (err) {
      const code = (err as GeolocationPositionError | undefined)?.code;
      if (code === 1) {
        return { ok: false, reason: 'denied' };
      }

      // Controlled single retry with lower accuracy for timeout / transient unavailability
      try {
        const pos = await getPositionOnce({
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 60000,
        });
        return tryRecord(pos, 'gps_balanced');
      } catch (retryErr) {
        const retryCode = (retryErr as GeolocationPositionError | undefined)?.code;
        if (retryCode === 1) {
          return { ok: false, reason: 'denied' };
        }

        if (allowLastKnown) {
          const lastKnown = getLastKnownLocation();
          if (lastKnown) {
            return {
              ok: true,
              lat: lastKnown.lat,
              lng: lastKnown.lng,
              accuracyMeters: lastKnown.accuracyMeters,
              source: 'last_known',
              capturedAtIso: lastKnown.capturedAtIso,
            };
          }
        }

        if (retryCode === 3) {
          return { ok: false, reason: 'timeout' };
        }
        return { ok: false, reason: 'unavailable' };
      }
    }
  })().finally(() => {
    inFlightLocationPromise = null;
  });

  return inFlightLocationPromise;
}
