import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { HowItWorksMiniUI } from '../components/HowItWorksMiniUI';
import { MagneticButton } from '../components/MagneticButton';
import type { AppRoute } from '../components/Navbar';

const STEPS = [
  {
    num: '01',
    title: 'Post your swap',
    desc: 'Pick "I need cash" or "I have cash" and set the amount (₹100–₹5,000).',
  },
  {
    num: '02',
    title: 'Campus radar matches you',
    desc: 'Verified students within 500m appear with distance and rating.',
  },
  {
    num: '03',
    title: 'Pick a spot & chat',
    desc: 'Agree on Library Gate, Main Canteen, or Hostel Block in one tap.',
  },
  {
    num: '04',
    title: 'Dual confirm & earn points',
    desc: 'Both students tap Done after UPI + cash handover. Zero platform fee.',
  },
];

const PARTICLES = [
  { x: '8%', y: '18%', s: 3, d: 0 },
  { x: '18%', y: '76%', s: 2, d: 0.6 },
  { x: '34%', y: '24%', s: 2.5, d: 1.0 },
  { x: '52%', y: '86%', s: 3, d: 0.4 },
  { x: '68%', y: '20%', s: 2, d: 0.8 },
  { x: '84%', y: '68%', s: 2.5, d: 1.2 },
  { x: '92%', y: '30%', s: 2, d: 0.5 },
];

export function HowItWorksPage({ onNavigate }: { onNavigate: (r: AppRoute) => void }) {
  const reduced = Boolean(useReducedMotion());
  const [activeIndex, setActiveIndex] = useState(0);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const pointerStartX = useRef<number | null>(null);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const goNext = useCallback(() => {
    setActiveIndex((prev) => Math.min(STEPS.length - 1, prev + 1));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        goPrev();
      } else if (e.key === 'ArrowRight') {
        goNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goPrev, goNext]);

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      x: -ny * 8,
      y: nx * 10,
    });
  };

  const handleStageMouseLeave = () => {
    setTilt({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartX.current = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartX.current === null) return;
    const dx = e.clientX - pointerStartX.current;
    pointerStartX.current = null;
    if (dx > 42) {
      goPrev();
    } else if (dx < -42) {
      goNext();
    }
  };

  const isLast = activeIndex === STEPS.length - 1;
  const xStep = isMobile ? 180 : 255;

  return (
    <section className="hero-grid-bg relative min-h-screen overflow-hidden bg-gradient-to-b from-[#000000] via-[#0A1A44] to-[#000000] px-4 pt-24 pb-12 text-white sm:px-8 sm:pt-28">
      {/* Floating Blue Particles */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {PARTICLES.map((p, idx) => (
          <motion.span
            key={idx}
            className="absolute rounded-full bg-[#60A5FA]"
            style={{ left: p.x, top: p.y, width: p.s, height: p.s }}
            animate={
              reduced
                ? { opacity: 0.45 }
                : { opacity: [0.2, 0.85, 0.2], y: [0, -12, 0] }
            }
            transition={{ duration: 3.6, delay: p.d, repeat: Infinity, ease: 'easeInOut' }}
          />
        ))}
      </div>

      <div className="relative z-10 mx-auto flex max-w-5xl flex-col">
        {/* Top-left Back Button */}
        <div>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex min-h-[40px] items-center gap-2 text-xs font-semibold text-[#60A5FA] transition hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to home
          </button>
        </div>

        {/* Header */}
        <div className="mt-3 text-center">
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-5xl">
            How <span className="text-[#60A5FA]">ONPay</span> works
          </h1>
          <p className="mx-auto mt-2.5 max-w-xl text-sm text-slate-300 sm:text-base">
            Four quick steps to swap cash and UPI with a verified student on your campus.
          </p>
        </div>

        {/* 3D Coverflow Stage */}
        <div
          className="relative mt-8 flex h-[390px] w-full select-none items-center justify-center sm:h-[410px]"
          style={{ perspective: '1200px', touchAction: 'pan-y' }}
          onMouseMove={handleStageMouseMove}
          onMouseLeave={handleStageMouseLeave}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
        >
          {/* Left Arrow */}
          <button
            type="button"
            onClick={goPrev}
            disabled={activeIndex === 0}
            aria-label="Previous step"
            className="absolute left-0 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-[#60A5FA]/35 bg-[#0A1A44]/85 text-[#DBEAFE] backdrop-blur-md transition hover:border-[#60A5FA] hover:text-white disabled:pointer-events-none disabled:opacity-30 sm:left-2"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          {/* Slides */}
          <div
            className="relative flex h-full w-full items-center justify-center"
            style={{ transformStyle: 'preserve-3d' }}
          >
            {STEPS.map((step, idx) => {
              const offset = idx - activeIndex;
              const absOffset = Math.abs(offset);
              const isActive = offset === 0;

              const translateX = offset * xStep;
              const translateZ = isActive ? 0 : -135 * absOffset;
              const rotateY = offset === 0 ? 0 : offset < 0 ? 28 : -28;
              const scale = isActive ? 1 : Math.max(0.7, 0.85 - (absOffset - 1) * 0.12);
              const opacity = isActive ? 1 : absOffset === 1 ? 0.58 : 0.22;

              return (
                <motion.div
                  key={step.num}
                  onClick={() => {
                    if (!isActive) setActiveIndex(idx);
                  }}
                  animate={{
                    x: translateX,
                    z: translateZ,
                    rotateY: rotateY + tilt.y * (isActive ? 1 : 0.45),
                    rotateX: tilt.x * (isActive ? 1 : 0.45),
                    scale,
                    opacity,
                  }}
                  transition={
                    reduced
                      ? { duration: 0.01 }
                      : { type: 'spring', stiffness: 260, damping: 26 }
                  }
                  style={{
                    zIndex: 20 - absOffset,
                    transformStyle: 'preserve-3d',
                  }}
                  className={`absolute w-[288px] sm:w-[348px] ${
                    isActive ? 'cursor-default' : 'cursor-pointer'
                  }`}
                >
                  {/* Gentle continuous vertical float */}
                  <motion.div
                    animate={
                      reduced
                        ? { y: 0 }
                        : { y: [0, isActive ? -7 : -4, 0] }
                    }
                    transition={{
                      duration: 3.8,
                      delay: idx * 0.45,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className={`rounded-2xl border bg-[#0A1A44]/90 p-5 backdrop-blur-md transition-shadow sm:p-6 ${
                      isActive
                        ? 'border-[#60A5FA]/70 shadow-[0_0_34px_rgba(96,165,250,0.28)]'
                        : 'border-[#60A5FA]/25 shadow-[0_12px_30px_rgba(0,0,0,0.45)]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-xs font-extrabold tracking-widest text-[#60A5FA]">
                        STEP {step.num}
                      </span>
                      <span className="text-[11px] font-medium text-slate-400">
                        {idx + 1} / {STEPS.length}
                      </span>
                    </div>

                    <div className="mt-3.5">
                      <HowItWorksMiniUI stepIndex={idx} active={isActive} />
                    </div>

                    <h2 className="font-display mt-4 text-lg font-bold text-white sm:text-xl">
                      {step.title}
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                      {step.desc}
                    </p>
                  </motion.div>
                </motion.div>
              );
            })}
          </div>

          {/* Right Arrow */}
          <button
            type="button"
            onClick={goNext}
            disabled={isLast}
            aria-label="Next step"
            className="absolute right-0 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-[#60A5FA]/35 bg-[#0A1A44]/85 text-[#DBEAFE] backdrop-blur-md transition hover:border-[#60A5FA] hover:text-white disabled:pointer-events-none disabled:opacity-30 sm:right-2"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {/* Dots + Next / Get started CTA */}
        <div className="mt-6 flex flex-col items-center gap-5">
          {/* Clickable Dots */}
          <div className="flex items-center gap-2.5" role="tablist" aria-label="Slide navigation">
            {STEPS.map((s, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={s.num}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={`Go to step ${idx + 1}: ${s.title}`}
                  onClick={() => setActiveIndex(idx)}
                  className={`h-2.5 rounded-full transition-all ${
                    selected
                      ? 'w-7 bg-[#60A5FA] shadow-[0_0_12px_rgba(96,165,250,0.75)]'
                      : 'w-2.5 bg-[#60A5FA]/30 hover:bg-[#60A5FA]/60'
                  }`}
                />
              );
            })}
          </div>

          {/* Next / Get started button */}
          <MagneticButton
            onClick={() => (isLast ? onNavigate('/login') : goNext())}
            className="glow-btn inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#2563EB] px-7 text-sm font-bold text-white shadow-[0_0_24px_rgba(37,99,235,0.45)] transition hover:bg-[#1D4ED8]"
          >
            <span>{isLast ? 'Get started' : 'Next'}</span>
            <ArrowRight className="h-4 w-4" />
          </MagneticButton>
        </div>
      </div>
    </section>
  );
}
