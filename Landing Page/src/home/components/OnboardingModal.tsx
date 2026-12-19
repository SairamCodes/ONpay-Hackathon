import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, ShieldCheck, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SpeakButton } from '../../components/SpeakButton';

interface OnboardingModalProps {
  open: boolean;
  onComplete: () => void;
}

const TOTAL_STEPS = 5;

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ open, onComplete }) => {
  const { t } = useTranslation();
  const [step, setStep] = useState(1);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onComplete();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onComplete]);

  if (!open) return null;

  const titleKey = `onboarding.step${step}Title`;
  const bodyKey = `onboarding.step${step}Body`;
  const titleText = t(titleKey);
  const bodyText = t(bodyKey);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-step-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#172B4D]/50 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#12203B] border border-[#DCEBFF] dark:border-[#1E355E] p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF2FF] dark:bg-[#182B4D] text-[11px] font-bold text-[#2563EB] dark:text-[#60A5FA]">
            <ShieldCheck className="w-3.5 h-3.5" />
            {t('onboarding.progress', { current: step, total: TOTAL_STEPS })}
          </span>
          <button
            type="button"
            onClick={onComplete}
            aria-label={t('common.skip')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#718096] hover:bg-[#F4F8FF] dark:hover:bg-[#182B4D] min-h-[36px] cursor-pointer"
          >
            <span>{t('common.skip')}</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
          {[1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= step ? 'bg-[#2563EB]' : 'bg-[#E5EDF8] dark:bg-[#182B4D]'
              }`}
            />
          ))}
        </div>

        <div className="space-y-2.5">
          <h2
            id="onboarding-step-title"
            className="text-lg font-extrabold text-[#172B4D] dark:text-white"
          >
            {titleText}
          </h2>
          <p className="text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
            {bodyText}
          </p>
          <SpeakButton text={`${titleText}. ${bodyText}`} />
        </div>

        <div className="flex items-center justify-between gap-3 pt-2">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#DCEBFF] dark:border-[#1E355E] text-xs font-semibold text-[#172B4D] dark:text-slate-200 disabled:opacity-40 min-h-[44px] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t('common.back')}
          </button>

          {step < TOTAL_STEPS ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold min-h-[44px] cursor-pointer"
            >
              {t('common.next')}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onComplete}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#16A36A] hover:bg-emerald-700 text-white text-xs font-bold min-h-[44px] cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {t('common.finish')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
