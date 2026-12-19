import React from 'react';
import { Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  setAppLanguage,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '../i18n';

export const LanguageSelector: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { i18n, t } = useTranslation();
  const current = (i18n.language as SupportedLanguage) || 'en';

  return (
    <div className="inline-flex items-center gap-1.5">
      <Languages className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
      <label htmlFor="onpay-language-select" className="sr-only">
        {t('common.language')}
      </label>
      <select
        id="onpay-language-select"
        aria-label={t('common.language')}
        value={current}
        onChange={(e) => setAppLanguage(e.target.value as SupportedLanguage)}
        className={`rounded-full border border-[#DCEBFF] dark:border-[#1E355E] bg-[#F4F8FF] dark:bg-[#182B4D] text-[#172B4D] dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-[#2563EB] cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-xs min-h-[36px]' : 'px-3 py-1.5 text-xs min-h-[40px]'
        }`}
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.nativeLabel}
          </option>
        ))}
      </select>
    </div>
  );
};
