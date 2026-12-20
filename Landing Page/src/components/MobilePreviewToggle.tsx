import React from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useViewport } from '../home/contexts/ViewportContext';

export const MobilePreviewToggle: React.FC<{ className?: string }> = ({
  className = '',
}) => {
  const { isMobilePreview, toggleMobilePreview } = useViewport();
  const { t } = useTranslation();

  return (
    <button
      type="button"
      onClick={toggleMobilePreview}
      aria-pressed={isMobilePreview}
      aria-label={isMobilePreview ? t('common.desktopView') : t('common.mobileView')}
      title={isMobilePreview ? t('common.desktopView') : t('common.mobileView')}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
        isMobilePreview
          ? 'bg-[#2563EB] text-white shadow-xs hover:bg-[#173B72]'
          : 'bg-[#F4F8FF] dark:bg-[#182B4D] border border-[#E5EDF8] dark:border-[#1E355E] text-[#172B4D] dark:text-slate-200 hover:bg-[#EAF2FF] dark:hover:bg-[#1E355E]'
      } ${className}`}
    >
      {isMobilePreview ? (
        <Monitor className="w-3.5 h-3.5 shrink-0" />
      ) : (
        <Smartphone className="w-3.5 h-3.5 shrink-0" />
      )}
      <span>{isMobilePreview ? t('common.desktopView') : t('common.mobileView')}</span>
    </button>
  );
};
