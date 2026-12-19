const EARTH_RADIUS_METERS = 6371000;

/**
 * Computes great-circle distance between two coordinates in meters (Haversine formula).
 */
export function calculateDistanceMeters(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;

  return Math.round(2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h)));
}

/**
 * Privacy-preserving coordinate quantizer (~55m grid) so exact user GPS
 * coordinates are never exposed in public payloads.
 */
export function fuzzCoordinateForPrivacy(coords) {
  const grid = 0.0005;
  return {
    lat: Number((Math.round(coords.lat / grid) * grid).toFixed(6)),
    lng: Number((Math.round(coords.lng / grid) * grid).toFixed(6)),
  };
}

export function clampRadiusKm(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 2;
  return Math.max(0.1, Math.min(2, num));
}
