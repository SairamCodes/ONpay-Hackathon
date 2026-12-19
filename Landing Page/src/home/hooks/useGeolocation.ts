import { useCallback, useEffect, useRef, useState } from 'react';
import type { Coordinates } from '../types/onpay';
import {
  acquireReliablePosition,
  CAMPUS_LOCATIONS,
  saveLastKnownLocation,
} from '../utils/geo';

export type GeolocationStatus =
  | 'loading'
  | 'granted'
  | 'denied'
  | 'unavailable'
  | 'error';

interface UseGeolocationResult {
  location: Coordinates | null;
  accuracyMeters: number | null;
  status: GeolocationStatus;
  errorMessage: string | null;
  isPreviewFallback: boolean;
  isLastKnown: boolean;
  isLiveGps: boolean;
  locationLabel: string;
  retry: () => void;
  enablePreviewLocation: () => void;
  selectCampusLocation: (campusId: string) => void;
}

const CAMPUS_PREVIEW_COORDS: Coordinates = CAMPUS_LOCATIONS[0].coords;

export function useGeolocation(): UseGeolocationResult {
  const [location, setLocation] = useState<Coordinates | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [status, setStatus] = useState<GeolocationStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPreviewFallback, setIsPreviewFallback] = useState(false);
  const [isLastKnown, setIsLastKnown] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const clearWatch = () => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  };

  const requestLocation = useCallback(async () => {
    setIsPreviewFallback(false);
    setIsLastKnown(false);
    setStatus('loading');
    setErrorMessage(null);
    clearWatch();

    const result = await acquireReliablePosition({ allowLastKnownFallback: true });
    if (!mountedRef.current) return;

    if (result.ok) {
      setLocation({ lat: result.lat, lng: result.lng });
      setAccuracyMeters(result.accuracyMeters);
      setStatus('granted');
      setIsLastKnown(result.source === 'last_known');
      setErrorMessage(null);

      if (result.source !== 'last_known' && 'geolocation' in navigator) {
        watchIdRef.current = navigator.geolocation.watchPosition(
          (watchPos) => {
            if (!mountedRef.current) return;
            const acc = Math.round(watchPos.coords.accuracy);
            setLocation({
              lat: watchPos.coords.latitude,
              lng: watchPos.coords.longitude,
            });
            setAccuracyMeters(acc);
            setIsLastKnown(false);
            setStatus('granted');
            saveLastKnownLocation({
              lat: watchPos.coords.latitude,
              lng: watchPos.coords.longitude,
              accuracyMeters: acc,
              capturedAtIso: new Date().toISOString(),
            });
          },
          () => {
            // Keep last known good GPS fix if a background watch tick fails
          },
          {
            enableHighAccuracy: false,
            maximumAge: 30000,
            timeout: 15000,
          }
        );
      }
      return;
    }

    setAccuracyMeters(null);
    if (result.reason === 'denied') {
      setStatus('denied');
      setErrorMessage(
        'Location permission was denied. Enable GPS access in your browser or select your campus below.'
      );
    } else if (result.reason === 'unavailable' || result.reason === 'unsupported') {
      setStatus('unavailable');
      setErrorMessage('GPS signal is currently unavailable on this device.');
    } else {
      setStatus('error');
      setErrorMessage('Location request timed out. You can retry or select a campus location.');
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    requestLocation();
    return () => {
      mountedRef.current = false;
      clearWatch();
    };
  }, [requestLocation]);

  const enablePreviewLocation = useCallback(() => {
    setLocation(CAMPUS_PREVIEW_COORDS);
    setAccuracyMeters(null);
    setIsPreviewFallback(true);
    setIsLastKnown(false);
    setStatus('granted');
    setErrorMessage(null);
  }, []);

  const selectCampusLocation = useCallback((campusId: string) => {
    const found = CAMPUS_LOCATIONS.find((c) => c.id === campusId) ?? CAMPUS_LOCATIONS[0];
    setLocation(found.coords);
    setAccuracyMeters(null);
    setIsPreviewFallback(true);
    setIsLastKnown(false);
    setStatus('granted');
    setErrorMessage(null);
  }, []);

  const isLiveGps = status === 'granted' && !isPreviewFallback && !isLastKnown;

  const locationLabel = isPreviewFallback
    ? 'Campus Preview'
    : isLastKnown
    ? 'Last Known'
    : isLiveGps
    ? 'Live Nearby'
    : status === 'loading'
    ? 'Detecting GPS...'
    : 'Location Off';

  return {
    location,
    accuracyMeters,
    status,
    errorMessage,
    isPreviewFallback,
    isLastKnown,
    isLiveGps,
    locationLabel,
    retry: requestLocation,
    enablePreviewLocation,
    selectCampusLocation,
  };
}
