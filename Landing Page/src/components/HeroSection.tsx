import { Suspense, lazy } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useViewport } from '../home/contexts/ViewportContext';
import { MagneticButton } from './MagneticButton';
import type { AppRoute } from './Navbar';

const CashAccountScene = lazy(() => import('./CashAccountScene'));

const HEADLINE_WORDS = ['Cash.', 'UPI.', 'Swapped', 'in', '2', 'minutes.'];

const PARTICLES = [
  { x: '7%', y: '20%', s: 3, d: 0 },
  { x: '16%', y: '74%', s: 2, d: 0.5 },
  { x: '29%', y: '28%', s: 2.5, d: 0.9 },
  { x: '44%', y: '82%', s: 3, d: 0.3 },
  { x: '58%', y: '18%', s: 2, d: 0.8 },
  { x: '74%', y: '32%', s: 3, d: 0.4 },
  { x: '86%', y: '70%', s: 2.5, d: 1.2 },
  { x: '93%', y: '24%', s: 2, d: 0.6 },
];

export function HeroSection({
  onNavigate,
}: {
  onNavigate: (r: AppRoute) => void;
}) {
  const reduced = useReducedMotion();
  const { t, i18n } = useTranslation();
  const { isMobileMode, isMobilePreview } = useViewport();
  const headlineWords =
    i18n.language === 'en' ? HEADLINE_WORDS : t('landing.headline').split(' ');

  return (
    <section
      className={`hero-grid-bg relative flex min-h-screen w-full flex-col justify-center overflow-hidden bg-gradient-to-b from-[#F4F8FF] via-[#EAF2FF] to-[#FFFFFF] text-[#172B4D] dark:from-[#02040A] dark:via-[#071336] dark:to-[#03091B] dark:text-white transition-colors duration-300 ${
        isMobilePreview
          ? 'pt-8 pb-6'
          : 'pt-24 pb-6 md:h-screen md:flex-row md:items-center md:pt-16 md:pb-0'
      }`}
    >
      {/* Subtle Blue Ambient Lighting behind Hero Scene */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_65%_65%_at_74%_52%,rgba(37,99,235,0.16),transparent_68%)]"
        aria-hidden="true"
      />

      {/* Floating Blue Particles */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {PARTICLES.map((p, idx) => (
          <motion.span
            key={idx}
            className="absolute rounded-full bg-[#60A5FA]"
            style={{ left: p.x, top: p.y, width: p.s, height: p.s }}
            animate={
              reduced
                ? { opacity: 0.35 }
                : { opacity: [0.15, 0.7, 0.15], y: [0, -10, 0] }
            }
            transition={{ duration: 4, delay: p.d, repeat: Infinity, ease: 'easeInOut' }}
          />
        ))}
      </div>

      <div className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8">
        {/* Left Copy */}
        <div className={isMobilePreview ? 'w-full' : 'md:w-[46%] lg:w-[45%]'}>
          {/* Word-by-word Headline */}
          <h1 className="font-display max-w-[540px] text-[36px] leading-[1.06] font-extrabold tracking-[-0.035em] sm:text-5xl lg:text-[64px]">
            {headlineWords.map((word, idx) => {
              const isGlow = word === 'Swapped';
              return (
                <motion.span
                  key={word + idx}
                  initial={reduced ? false : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.36,
                    delay: reduced ? 0 : 0.18 + idx * 0.07,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className={`mr-2.5 inline-block sm:mr-3 ${
                    isGlow ? 'text-[#2563EB] dark:text-[#60A5FA]' : 'text-[#172B4D] dark:text-white'
                  }`}
                  style={
                    isGlow
                      ? { textShadow: '0 0 26px rgba(96, 165, 250, 0.42)' }
                      : undefined
                  }
                >
                  {word}
                </motion.span>
              );
            })}
          </h1>

          <motion.p
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.65 }}
            className="mt-5 max-w-[440px] text-[15px] leading-[1.6] font-normal text-[#475569] dark:text-slate-300/90 sm:text-lg"
          >
            {t('landing.subheadline')}
          </motion.p>

          <motion.div
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.78 }}
            className={`mt-8 flex flex-col gap-3 ${isMobileMode ? '' : 'sm:flex-row sm:items-center'}`}
          >
            {isMobileMode && (
              <MagneticButton
                onClick={() => onNavigate('/login')}
                className="group inline-flex w-full min-h-[50px] items-center justify-center gap-2.5 rounded-full border border-white/15 bg-gradient-to-b from-[#3B82F6] to-[#2563EB] px-7 text-sm font-semibold tracking-[-0.01em] text-white shadow-[0_1px_2px_rgba(0,0,0,0.45),0_0_28px_rgba(37,99,235,0.42)] transition-all duration-200 hover:-translate-y-px hover:from-[#60A5FA] hover:to-[#2563EB] hover:shadow-[0_6px_28px_rgba(37,99,235,0.58)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60A5FA]"
              >
                <span>{t('common.getStarted')}</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </MagneticButton>
            )}

            <MagneticButton
              onClick={() => onNavigate('/how-it-works')}
              className={`group inline-flex min-h-[50px] items-center justify-center gap-2.5 rounded-full px-7 text-sm font-semibold tracking-[-0.01em] transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60A5FA] ${
                isMobileMode
                  ? 'w-full border border-[#DCEBFF] dark:border-[#1E355E] bg-white/90 dark:bg-[#0A1A44]/80 text-[#172B4D] dark:text-white shadow-sm hover:bg-[#EAF2FF] dark:hover:bg-[#182B4D]'
                  : 'border border-white/15 bg-gradient-to-b from-[#3B82F6] to-[#2563EB] text-white shadow-[0_1px_2px_rgba(0,0,0,0.45),0_0_28px_rgba(37,99,235,0.42)] hover:-translate-y-px hover:from-[#60A5FA] hover:to-[#2563EB] hover:shadow-[0_6px_28px_rgba(37,99,235,0.58)]'
              }`}
            >
              <span>{t('common.howItWorks')}</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </MagneticButton>
          </motion.div>
        </div>
      </div>

      {/* Right Full-Height 3D Visual (55vw on desktop, stacked on mobile) */}
      <div
        className={`relative z-10 mt-3 flex h-[44vh] min-h-[260px] w-full items-center justify-center ${
          isMobilePreview
            ? ''
            : 'md:absolute md:top-16 md:right-0 md:bottom-0 md:mt-0 md:h-[calc(100vh-4rem)] md:w-[54vw] lg:w-[55vw]'
        }`}
        style={{
          maskImage:
            'radial-gradient(ellipse 88% 84% at 50% 50%, #000000 64%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 88% 84% at 50% 50%, #000000 64%, transparent 100%)',
        }}
      >
        <Suspense
          fallback={
            <div className="flex h-44 w-44 items-center justify-center rounded-full border border-[#60A5FA]/30 bg-[#0A1A44]">
              <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#60A5FA] border-t-transparent" />
            </div>
          }
        >
          <CashAccountScene />
        </Suspense>
      </div>
    </section>
  );
}
