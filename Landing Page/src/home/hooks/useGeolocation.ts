import { useCallback, useEffect, useRef, useState } from 'react';
import type { Coordinates } from '../types/onpay';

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
  isLiveGps: boolean;
  locationLabel: string;
  retry: () => void;
  enablePreviewLocation: () => void;
}

// Used ONLY if the user explicitly clicks "Preview Campus Map" after GPS denial/unavailability
const CAMPUS_PREVIEW_COORDS: Coordinates = {
  lat: 28.545,
  lng: 77.1926,
};

export function useGeolocation(): UseGeolocationResult {
  const [location, setLocation] = useState<Coordinates | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [status, setStatus] = useState<GeolocationStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPreviewFallback, setIsPreviewFallback] = useState(false);
  const watchIdRef = useRef<number | null>(null);

  const clearWatch = () => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  };

  const requestLocation = useCallback(() => {
    setIsPreviewFallback(false);

    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setStatus('unavailable');
      setAccuracyMeters(null);
      setErrorMessage('Geolocation is not supported by your browser or device.');
      return;
    }

    setStatus('loading');
    setErrorMessage(null);
    clearWatch();

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setAccuracyMeters(Math.round(pos.coords.accuracy));
        setStatus('granted');
        setErrorMessage(null);

        watchIdRef.current = navigator.geolocation.watchPosition(
          (watchPos) => {
            setLocation({
              lat: watchPos.coords.latitude,
              lng: watchPos.coords.longitude,
            });
            setAccuracyMeters(Math.round(watchPos.coords.accuracy));
            setStatus('granted');
          },
          () => {
            // Keep last known good GPS fix if a background watch tick fails
          },
          {
            enableHighAccuracy: true,
            maximumAge: 15000,
            timeout: 15000,
          }
        );
      },
      (err) => {
        setAccuracyMeters(null);
        if (err.code === err.PERMISSION_DENIED) {
          setStatus('denied');
          setErrorMessage(
            'Location permission was denied. Enable GPS access in your browser to see nearby ONPay users.'
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setStatus('unavailable');
          setErrorMessage('GPS signal is currently unavailable on this device.');
        } else {
          setStatus('error');
          setErrorMessage('Could not detect your location. Please try again.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 10000,
      }
    );
  }, []);

  useEffect(() => {
    requestLocation();
    return () => clearWatch();
  }, [requestLocation]);

  const enablePreviewLocation = useCallback(() => {
    setLocation(CAMPUS_PREVIEW_COORDS);
    setAccuracyMeters(null);
    setIsPreviewFallback(true);
    setStatus('granted');
    setErrorMessage(null);
  }, []);

  const isLiveGps = status === 'granted' && !isPreviewFallback;

  const locationLabel = isPreviewFallback
    ? 'Campus Preview'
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
    isLiveGps,
    locationLabel,
    retry: requestLocation,
    enablePreviewLocation,
  };
}
