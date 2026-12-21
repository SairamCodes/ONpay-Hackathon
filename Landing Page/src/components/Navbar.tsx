import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../home/contexts/ThemeContext';
import { useViewport } from '../home/contexts/ViewportContext';
import { BrandLogo } from './BrandLogo';
import { LanguageSelector } from './LanguageSelector';
import { MagneticButton } from './MagneticButton';
import { MobilePreviewToggle } from './MobilePreviewToggle';

export type AppRoute =
  | '/'
  | '/how-it-works'
  | '/login'
  | '/home'
  | '/admin/login'
  | '/admin/dashboard';

export function Navbar({
  onNavigate,
}: {
  onNavigate: (r: AppRoute) => void;
}) {
  const { theme, setTheme } = useTheme();
  const { isMobilePreview } = useViewport();
  const { t } = useTranslation();

  return (
    <header
      className={`glass-nav z-40 flex h-16 items-center ${
        isMobilePreview ? 'sticky top-0 w-full' : 'fixed top-0 right-0 left-0'
      }`}
    >
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          aria-label="ONPay home"
          className="shrink-0 rounded-lg transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#60A5FA]"
        >
          <BrandLogo size={30} drawIn />
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <MobilePreviewToggle className={isMobilePreview ? 'inline-flex' : 'hidden md:inline-flex'} />
          <LanguageSelector compact />
          {/* Segmented Light/Dark Pill Toggle matching Home Page */}
          <div
            role="group"
            aria-label="Theme switcher"
            className="inline-flex items-center p-0.5 rounded-full bg-[#EAF2FF] dark:bg-[#182B4D] border border-[#DCEBFF] dark:border-[#1E355E]"
          >
            <button
              type="button"
              onClick={() => setTheme('light')}
              aria-label="Light mode"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                theme === 'light'
                  ? 'bg-white text-[#2563EB] shadow-xs'
                  : 'text-[#718096] hover:text-white'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              aria-label="Dark mode"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                theme === 'dark'
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'text-[#718096] hover:text-[#172B4D]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
            </button>
          </div>

          <MagneticButton
            onClick={() => onNavigate('/login')}
            className="inline-flex min-h-[36px] sm:min-h-[40px] items-center justify-center rounded-full border border-white/15 bg-gradient-to-b from-[#3B82F6] to-[#2563EB] px-3 sm:px-5 text-xs font-semibold tracking-[-0.01em] text-white shadow-[0_1px_2px_rgba(0,0,0,0.4),0_0_20px_rgba(37,99,235,0.35)] transition-all duration-200 hover:-translate-y-px hover:from-[#60A5FA] hover:to-[#2563EB] hover:shadow-[0_4px_16px_rgba(37,99,235,0.5)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60A5FA] sm:text-sm whitespace-nowrap shrink-0"
          >
            {t('common.getStarted')}
          </MagneticButton>
        </div>
      </div>
    </header>
  );
}
