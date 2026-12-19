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
