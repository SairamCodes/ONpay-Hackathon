import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  HandCoins,
  Loader2,
  RefreshCw,
  Wallet,
  X,
} from 'lucide-react';
import type { GeolocationStatus } from '../hooks/useGeolocation';
import { submitTransactionRequest } from '../services/onpayApi';
import type {
  Coordinates,
  ExchangeType,
  SubmitTransactionRequestResponse,
  TransactionRequestType,
} from '../types/onpay';
import {
  acquireReliablePosition,
  CAMPUS_LOCATIONS,
  reverseGeocodeLocation,
} from '../utils/geo';
import { staggeredCard, staggeredContainer } from '../utils/motion';

interface ActionButtonsProps {
  activeIntent: ExchangeType | null;
  userLocation: Coordinates | null;
  accuracyMeters: number | null;
  geoStatus: GeolocationStatus;
  isLiveGps: boolean;
  onRetryLocation: () => void;
  onRequestSubmitted: (
    type: TransactionRequestType,
    response: SubmitTransactionRequestResponse
  ) => void;
}

interface InlineFormProps {
  mode: TransactionRequestType;
  userLocation: Coordinates | null;
  accuracyMeters: number | null;
  geoStatus: GeolocationStatus;
  isLiveGps: boolean;
  onRetryLocation: () => void;
  onCancel: () => void;
  onSuccess: (response: SubmitTransactionRequestResponse) => void;
}

interface DetectedFormLocation {
  lat: number;
  lng: number;
  accuracyMeters: number;
  addressLabel: string;
  source: 'gps_high' | 'gps_balanced' | 'last_known' | 'manual';
}

const InlineRequestForm: React.FC<InlineFormProps> = ({
  mode,
  onCancel,
  onSuccess,
}) => {
  const { t } = useTranslation();
  const isNeedCash = mode === 'NEED_CASH';
  const [amount, setAmount] = useState('');
  const [remarks, setRemarks] = useState('');
  const [windowMinutes, setWindowMinutes] = useState<number>(30);
  const [detectedLocation, setDetectedLocation] =
    useState<DetectedFormLocation | null>(null);
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [showCampusPicker, setShowCampusPicker] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleDetectCurrentLocation = async () => {
    if (isDetectingLocation) return;

    setIsDetectingLocation(true);
    setLocationError(null);
    setError(null);

    const result = await acquireReliablePosition({ allowLastKnownFallback: true });
    if (result.ok) {
      const placeName = await reverseGeocodeLocation(result.lat, result.lng);
      const addressLabel =
        placeName ??
        (result.source === 'last_known'
          ? t('location.lastKnownLabel')
          : t('location.detectedAddressUnavailable'));

      setDetectedLocation({
        lat: result.lat,
        lng: result.lng,
        accuracyMeters: result.accuracyMeters,
        addressLabel,
        source: result.source,
      });
      setLocationError(null);
      setShowCampusPicker(false);
      setIsDetectingLocation(false);
      return;
    }

    setIsDetectingLocation(false);
    setShowCampusPicker(true);
    if (result.reason === 'denied') {
      setLocationError(t('location.deniedError'));
    } else if (result.reason === 'timeout') {
      setLocationError(t('location.timeoutError'));
    } else if (result.reason === 'unsupported') {
      setLocationError(t('location.unsupportedError'));
    } else {
      setLocationError(t('location.unavailableError'));
    }
  };

  const handleSelectCampus = (campusId: string) => {
    const campus = CAMPUS_LOCATIONS.find((c) => c.id === campusId);
    if (!campus) return;
    setDetectedLocation({
      lat: campus.coords.lat,
      lng: campus.coords.lng,
      accuracyMeters: 100,
      addressLabel: campus.label,
      source: 'manual',
    });
    setLocationError(null);
    setShowCampusPicker(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const parsedAmount = Number(amount);
    if (!amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount < 100) {
      setError('Minimum amount per request is ₹100.');
      return;
    }

    if (parsedAmount > 5000) {
      setError('Maximum amount per request is ₹5,000.');
      return;
    }

    if (!detectedLocation) {
      setError('Please detect your current GPS location before submitting.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const clientRequestId = `${mode}_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 8)}`;
      const now = Date.now();
      const timeWindowStart = new Date(now).toISOString();
      const timeWindowEnd = new Date(now + windowMinutes * 60_000).toISOString();

      const response = await submitTransactionRequest({
        transaction_type: mode,
        amount: Math.round(parsedAmount),
        latitude: detectedLocation.lat,
        longitude: detectedLocation.lng,
        locationLabel: detectedLocation.addressLabel,
        remarks: remarks.trim() || undefined,
        timeWindowStart,
        timeWindowEnd,
        clientRequestId,
      });

      onSuccess(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-xs sm:text-sm font-bold ${
            isNeedCash ? 'text-white' : 'text-[#172B4D] dark:text-white'
          }`}
        >
          {isNeedCash ? t('actions.needCashRequest') : t('actions.haveCashOffer')}
        </span>
        <button
          type="button"
          onClick={onCancel}
          aria-label={t('common.cancel')}
          className={`p-1 rounded-lg transition-colors cursor-pointer ${
            isNeedCash
              ? 'text-white/80 hover:bg-white/15 hover:text-white'
              : 'text-[#718096] hover:bg-white dark:hover:bg-[#182B4D]'
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Field 1: Amount (Mandatory) */}
      <div>
        <label
          htmlFor={`amount-${mode}`}
          className={`block text-[11px] font-semibold mb-1 ${
            isNeedCash ? 'text-[#DCEBFF]' : 'text-[#173B72] dark:text-slate-300'
          }`}
        >
          {isNeedCash ? t('actions.amountRequired') : t('actions.amountAvailable')}
        </label>
        <input
          id={`amount-${mode}`}
          type="number"
          min={1}
          max={50000}
          step={1}
          placeholder={t('actions.amountPlaceholder')}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          disabled={isSubmitting}
          className={`w-full px-3 py-1.5 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 ${
            isNeedCash
              ? 'bg-white text-[#172B4D] placeholder:text-[#718096] focus:ring-white/60'
              : 'bg-white dark:bg-[#182B4D] text-[#172B4D] dark:text-white border border-[#DCEBFF] dark:border-[#1E355E] focus:ring-[#2563EB]/40'
          }`}
        />
      </div>

      {/* Field 2: Availability Time Window */}
      <div>
        <span
          className={`block text-[11px] font-semibold mb-1 ${
            isNeedCash ? 'text-[#DCEBFF]' : 'text-[#173B72] dark:text-slate-300'
          }`}
        >
          {t('actions.availabilityWindow')}
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {[15, 30, 60].map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => setWindowMinutes(mins)}
              className={`py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                windowMinutes === mins
                  ? isNeedCash
                    ? 'bg-white text-[#2563EB]'
                    : 'bg-[#2563EB] text-white'
                  : isNeedCash
                  ? 'bg-white/15 text-white hover:bg-white/25'
                  : 'bg-white dark:bg-[#182B4D] text-[#172B4D] dark:text-slate-200 border border-[#DCEBFF] dark:border-[#1E355E]'
              }`}
            >
              {mins}m
            </button>
          ))}
        </div>
      </div>

      {/* Field 3: Current Location (Explicit Detect Current Location button + Reverse Geocode) */}
      <div>
        <span
          className={`block text-[11px] font-semibold mb-1 ${
            isNeedCash ? 'text-[#DCEBFF]' : 'text-[#173B72] dark:text-slate-300'
          }`}
        >
          {t('actions.detectLocation')} *
        </span>

        {detectedLocation ? (
          <div
            className={`rounded-xl px-2.5 py-2 space-y-1.5 ${
              isNeedCash
                ? 'bg-white/15 text-white border border-white/25'
                : 'bg-white/95 dark:bg-[#182B4D] text-[#172B4D] dark:text-slate-200 border border-[#DCEBFF] dark:border-[#1E355E]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-1.5 min-w-0">
                <CheckCircle2
                  className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                    isNeedCash ? 'text-emerald-300' : 'text-[#16A36A]'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold leading-snug truncate">
                    {detectedLocation.addressLabel}
                  </div>
                  <div
                    className={`text-[10px] font-medium ${
                      detectedLocation.source === 'last_known'
                        ? isNeedCash
                          ? 'text-amber-200'
                          : 'text-amber-700 dark:text-amber-300'
                        : isNeedCash
                        ? 'text-emerald-200'
                        : 'text-[#16A36A]'
                    }`}
                  >
                    {detectedLocation.source === 'last_known'
                      ? `${t('location.lastKnownBadge')} • ±${detectedLocation.accuracyMeters} m`
                      : detectedLocation.source === 'manual'
                      ? t('location.manualCampusBadge')
                      : `${t('location.verifiedGps')} ±${detectedLocation.accuracyMeters} m`}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDetectCurrentLocation}
                disabled={isDetectingLocation || isSubmitting}
                title={t('location.retryLocation')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 transition-colors cursor-pointer disabled:opacity-60 ${
                  isNeedCash
                    ? 'bg-white/20 text-white hover:bg-white/30'
                    : 'bg-[#EAF2FF] text-[#2563EB] hover:bg-[#DCEBFF]'
                }`}
              >
                <RefreshCw
                  className={`w-3 h-3 ${isDetectingLocation ? 'animate-spin' : ''}`}
                />
                {t('common.refresh')}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleDetectCurrentLocation}
            disabled={isDetectingLocation || isSubmitting}
            className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
              isNeedCash
                ? 'bg-white/20 hover:bg-white/30 text-white border border-white/25'
                : 'bg-white dark:bg-[#182B4D] hover:bg-[#F4F8FF] text-[#2563EB] dark:text-[#60A5FA] border border-[#DCEBFF] dark:border-[#1E355E]'
            }`}
          >
            {isDetectingLocation ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{t('actions.detecting')}</span>
              </>
            ) : (
              <span>📍 {t('actions.detectLocation')}</span>
            )}
          </button>
        )}

        {locationError && (
          <div
            role="alert"
            className={`mt-1.5 rounded-xl p-2 space-y-1.5 text-[10px] leading-snug ${
              isNeedCash
                ? 'bg-white/15 text-amber-100 border border-white/20'
                : 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/40'
            }`}
          >
            <p className="font-semibold">{t('location.unableTitle')}</p>
            <p>{locationError}</p>
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={handleDetectCurrentLocation}
                disabled={isDetectingLocation}
                className={`px-2 py-1 rounded-lg font-bold cursor-pointer ${
                  isNeedCash
                    ? 'bg-white text-[#2563EB]'
                    : 'bg-[#2563EB] text-white'
                }`}
              >
                {t('location.retryLocation')}
              </button>
              <button
                type="button"
                onClick={() => setShowCampusPicker((v) => !v)}
                className={`px-2 py-1 rounded-lg font-semibold cursor-pointer ${
                  isNeedCash
                    ? 'bg-white/20 text-white'
                    : 'bg-white dark:bg-[#182B4D] text-[#172B4D] dark:text-slate-200 border border-[#DCEBFF] dark:border-[#1E355E]'
                }`}
              >
                {t('location.selectCampus')}
              </button>
            </div>
          </div>
        )}

        {showCampusPicker && (
          <div className="mt-1.5">
            <select
              aria-label={t('location.selectCampus')}
              defaultValue=""
              onChange={(e) => handleSelectCampus(e.target.value)}
              className="w-full rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#182B4D] text-[#172B4D] dark:text-white px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="" disabled>
                {t('location.chooseCampusOption')}
              </option>
              {CAMPUS_LOCATIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Field 3: Remarks (Optional) */}
      <div>
        <label
          htmlFor={`remarks-${mode}`}
          className={`block text-[11px] font-semibold mb-1 ${
            isNeedCash ? 'text-[#DCEBFF]' : 'text-[#173B72] dark:text-slate-300'
          }`}
        >
          {t('actions.remarksLabel')}
        </label>
        <input
          id={`remarks-${mode}`}
          type="text"
          maxLength={200}
          placeholder={t('actions.remarksPlaceholder')}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          disabled={isSubmitting}
          className={`w-full px-3 py-1.5 rounded-xl text-xs focus:outline-none focus:ring-2 ${
            isNeedCash
              ? 'bg-white text-[#172B4D] placeholder:text-[#718096] focus:ring-white/60'
              : 'bg-white dark:bg-[#182B4D] text-[#172B4D] dark:text-white border border-[#DCEBFF] dark:border-[#1E355E] focus:ring-[#2563EB]/40'
          }`}
        />
      </div>

      {error && (
        <p
          role="alert"
          className={`text-[11px] font-semibold ${
            isNeedCash ? 'text-amber-200' : 'text-rose-600 dark:text-rose-400'
          }`}
        >
          {error}
        </p>
      )}

      {/* Submit + Cancel actions */}
      <div className="flex items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
            isNeedCash
              ? 'bg-white/15 text-white hover:bg-white/25'
              : 'bg-white dark:bg-[#182B4D] text-[#718096] dark:text-slate-300 border border-[#DCEBFF] dark:border-[#1E355E]'
          }`}
        >
          {t('common.cancel')}
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className={`flex-1 py-1.5 px-3 rounded-full text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60 ${
            isNeedCash
              ? 'bg-white text-[#2563EB] hover:bg-[#EAF2FF]'
              : 'bg-[#2563EB] text-white hover:bg-[#173B72]'
          }`}
        >
          {isSubmitting ? t('actions.submitting') : t('actions.submitRequest')}
        </button>
      </div>
    </form>
  );
};

export const ActionButtons: React.FC<ActionButtonsProps> = ({
  activeIntent,
  userLocation,
  accuracyMeters,
  geoStatus,
  isLiveGps,
  onRetryLocation,
  onRequestSubmitted,
}) => {
  const { t } = useTranslation();
  const [openForm, setOpenForm] = useState<TransactionRequestType | null>(null);
  const [feedback, setFeedback] = useState<{
    type: TransactionRequestType;
    message: string;
    hasMatches: boolean;
  } | null>(null);

  const handleSuccess = (
    type: TransactionRequestType,
    response: SubmitTransactionRequestResponse
  ) => {
    setOpenForm(null);
    setFeedback({
      type,
      message: response.message,
      hasMatches: response.matches.length > 0,
    });
    onRequestSubmitted(type, response);
  };

  return (
    <div className="space-y-2.5">
      <motion.section
        variants={staggeredContainer}
        initial="hidden"
        animate="visible"
        aria-label="Primary Exchange Actions"
        className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-stretch"
      >
        {/* Card 1 – NEED CASH? */}
        {openForm === 'NEED_CASH' ? (
          <div className="relative overflow-hidden text-left rounded-2xl p-4 bg-[#2563EB] text-white shadow-[0_10px_26px_-8px_rgba(37,99,235,0.45)]">
            <InlineRequestForm
              mode="NEED_CASH"
              userLocation={userLocation}
              accuracyMeters={accuracyMeters}
              geoStatus={geoStatus}
              isLiveGps={isLiveGps}
              onRetryLocation={onRetryLocation}
              onCancel={() => setOpenForm(null)}
              onSuccess={(res) => handleSuccess('NEED_CASH', res)}
            />
          </div>
        ) : (
          <motion.button
            variants={staggeredCard}
            whileHover={{ y: -3, transition: { duration: 0.2 } }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() => {
              setFeedback(null);
              setOpenForm('NEED_CASH');
            }}
            className={`group relative overflow-hidden text-left rounded-2xl p-4 bg-[#2563EB] text-white shadow-[0_10px_26px_-8px_rgba(37,99,235,0.45)] hover:shadow-[0_16px_32px_-8px_rgba(37,99,235,0.55)] transition-shadow duration-300 flex flex-col justify-between cursor-pointer ${
              activeIntent === 'need_cash'
                ? 'ring-2 ring-[#60A5FA] ring-offset-2 ring-offset-[#F4F8FF] dark:ring-offset-[#0B1426]'
                : ''
            }`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3 bottom-12 w-5 h-5 rounded-full bg-amber-300/90 border border-amber-200 shadow-xs flex items-center justify-center text-[10px] font-bold text-amber-900 group-hover:-translate-y-1 transition-transform duration-300"
            >
              ₹
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-9 bottom-6 w-3.5 h-3.5 rounded-full bg-amber-300/75 border border-amber-200/70"
            />

            <div className="relative flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0 group-hover:rotate-[-4deg] transition-transform duration-300">
                <Wallet className="w-6 h-6 text-white" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold tracking-tight leading-tight">
                  {t('actions.needCashQuestion')}
                </h2>
                <p className="text-[11px] sm:text-xs text-[#DCEBFF] mt-1 leading-snug">
                  {t('actions.needCashCardDesc')}
                </p>
              </div>
            </div>

            <div className="relative mt-4 flex justify-center">
              <span className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-4 py-1.5 rounded-full bg-white text-[#2563EB] text-xs font-bold shadow-xs group-hover:bg-[#EAF2FF] transition-colors">
                {t('actions.findCash')}
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>
          </motion.button>
        )}

        {/* Card 2 – HAVE CASH? */}
        {openForm === 'HAVE_CASH' ? (
          <div className="relative overflow-hidden text-left rounded-2xl p-4 bg-[#EAF2FF] dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] text-[#172B4D] dark:text-white shadow-[0_8px_22px_-10px_rgba(37,99,235,0.18)]">
            <InlineRequestForm
              mode="HAVE_CASH"
              userLocation={userLocation}
              accuracyMeters={accuracyMeters}
              geoStatus={geoStatus}
              isLiveGps={isLiveGps}
              onRetryLocation={onRetryLocation}
              onCancel={() => setOpenForm(null)}
              onSuccess={(res) => handleSuccess('HAVE_CASH', res)}
            />
          </div>
        ) : (
          <motion.button
            variants={staggeredCard}
            whileHover={{ y: -3, transition: { duration: 0.2 } }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() => {
              setFeedback(null);
              setOpenForm('HAVE_CASH');
            }}
            className={`group relative overflow-hidden text-left rounded-2xl p-4 bg-[#EAF2FF] dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] text-[#172B4D] dark:text-white shadow-[0_8px_22px_-10px_rgba(37,99,235,0.18)] hover:shadow-[0_14px_28px_-8px_rgba(37,99,235,0.25)] transition-all duration-300 flex flex-col justify-between cursor-pointer ${
              activeIntent === 'have_cash'
                ? 'ring-2 ring-[#2563EB] ring-offset-2 ring-offset-[#F4F8FF] dark:ring-offset-[#0B1426]'
                : ''
            }`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3 bottom-12 w-5 h-5 rounded-full bg-amber-300/90 border border-amber-200 shadow-xs flex items-center justify-center text-[10px] font-bold text-amber-900 group-hover:-translate-y-1 transition-transform duration-300"
            >
              ₹
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-9 bottom-6 w-3.5 h-3.5 rounded-full bg-amber-300/75 border border-amber-200/70"
            />

            <div className="relative flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white dark:bg-[#182B4D] border border-[#DCEBFF] dark:border-[#1E355E] text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0 group-hover:rotate-[4deg] transition-transform duration-300">
                <HandCoins className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold tracking-tight leading-tight">
                  {t('actions.haveCashQuestion')}
                </h2>
                <p className="text-[11px] sm:text-xs text-[#718096] dark:text-slate-300 mt-1 leading-snug">
                  {t('actions.haveCashCardDesc')}
                </p>
              </div>
            </div>

            <div className="relative mt-4 flex justify-center">
              <span className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-4 py-1.5 rounded-full bg-[#2563EB] text-white text-xs font-bold shadow-xs group-hover:bg-[#173B72] transition-colors">
                {t('actions.offerCash')}
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>
          </motion.button>
        )}
      </motion.section>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-xs font-semibold border ${
            feedback.hasMatches
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/50 text-[#16A36A]'
              : 'bg-[#EAF2FF] dark:bg-[#182B4D] border-[#DCEBFF] dark:border-[#1E355E] text-[#173B72] dark:text-[#60A5FA]'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label={t('actions.dismiss')}
            className="p-0.5 rounded-md hover:bg-black/5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
