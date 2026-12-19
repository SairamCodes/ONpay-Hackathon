import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

const AMOUNTS = ['₹200', '₹500', '₹1,000', '₹2,000'];

function SwapAmountMiniUI({ active, reduced }: { active: boolean; reduced: boolean }) {
  const [selectedIdx, setSelectedIdx] = useState(1);

  useEffect(() => {
    if (!active || reduced) return;
    const id = window.setInterval(() => {
      setSelectedIdx((prev) => (prev + 1) % AMOUNTS.length);
    }, 1500);
    return () => window.clearInterval(id);
  }, [active, reduced]);

  return (
    <div className="flex h-36 w-full flex-col justify-between rounded-xl border border-[#60A5FA]/25 bg-[#050E26]/90 p-3.5">
      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
        <span className="rounded-lg bg-[#2563EB] px-2.5 py-1 text-white shadow-[0_0_14px_rgba(37,99,235,0.55)]">
          I need cash
        </span>
        <span className="rounded-lg border border-[#60A5FA]/25 px-2.5 py-1 text-slate-300">
          I have cash
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {AMOUNTS.map((amt, i) => {
          const isSelected = i === selectedIdx;
          return (
            <motion.div
              key={amt}
              animate={
                isSelected && !reduced
                  ? { scale: [1, 1.05, 1] }
                  : { scale: 1 }
              }
              transition={{ duration: 0.4 }}
              className={`tabular-nums flex items-center justify-center rounded-lg border py-2 text-xs font-bold transition-colors ${
                isSelected
                  ? 'border-[#60A5FA] bg-[#2563EB]/30 text-white shadow-[0_0_12px_rgba(96,165,250,0.4)]'
                  : 'border-[#60A5FA]/20 bg-[#0A1A44]/60 text-slate-300'
              }`}
            >
              {amt}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function RadarMiniUI({ active, reduced }: { active: boolean; reduced: boolean }) {
  const blips = [
    { x: '26%', y: '30%', label: '120m · 4.9', delay: 0 },
    { x: '72%', y: '36%', label: '280m · 4.8', delay: 0.8 },
    { x: '60%', y: '72%', label: '410m · 5.0', delay: 1.6 },
  ];

  return (
    <div className="relative flex h-36 w-full items-center justify-center overflow-hidden rounded-xl border border-[#60A5FA]/25 bg-[#050E26]/90">
      {/* Concentric radar rings */}
      <div className="relative flex h-28 w-28 items-center justify-center rounded-full border border-[#60A5FA]/25">
        <div className="h-18 w-18 rounded-full border border-[#60A5FA]/25" />
        <div className="absolute h-2 w-2 rounded-full bg-[#60A5FA] shadow-[0_0_10px_#60A5FA]" />

        {/* Rotating radar sweep */}
        <motion.div
          className="absolute inset-0 rounded-full"
          style={{
            background:
              'conic-gradient(from 0deg, rgba(96,165,250,0.38) 0deg, rgba(96,165,250,0) 68deg, transparent 360deg)',
          }}
          animate={active && !reduced ? { rotate: 360 } : { rotate: 0 }}
          transition={{ duration: 3.2, repeat: Infinity, ease: 'linear' }}
        />
      </div>

      {/* Matched student dots */}
      {blips.map((b) => (
        <div
          key={b.label}
          className="absolute flex items-center gap-1"
          style={{ left: b.x, top: b.y }}
        >
          <motion.span
            className="h-2.5 w-2.5 rounded-full bg-[#60A5FA] shadow-[0_0_10px_#60A5FA]"
            animate={
              active && !reduced
                ? { scale: [1, 1.5, 1], opacity: [0.55, 1, 0.55] }
                : { opacity: 0.85 }
            }
            transition={{ duration: 2.2, delay: b.delay, repeat: Infinity }}
          />
          <span className="rounded bg-[#0A1A44]/90 px-1.5 py-0.5 text-[10px] font-semibold text-[#DBEAFE] border border-[#60A5FA]/25">
            {b.label}
          </span>
        </div>
      ))}
    </div>
  );
}

function SpotChatMiniUI({ active, reduced }: { active: boolean; reduced: boolean }) {
  return (
    <div className="flex h-36 w-full flex-col justify-between rounded-xl border border-[#60A5FA]/25 bg-[#050E26]/90 p-3">
      {/* One-tap spot pills */}
      <div className="flex items-center gap-1.5 overflow-hidden text-[10px] font-semibold">
        <span className="rounded-md border border-[#60A5FA] bg-[#2563EB]/30 px-2 py-0.5 text-white">
          Library Gate
        </span>
        <span className="rounded-md border border-[#60A5FA]/20 px-2 py-0.5 text-slate-400">
          Main Canteen
        </span>
        <span className="rounded-md border border-[#60A5FA]/20 px-2 py-0.5 text-slate-400">
          Hostel
        </span>
      </div>

      {/* Chat bubbles + typing indicator */}
      <div className="flex flex-col gap-1.5 text-[11px]">
        <motion.div
          initial={reduced ? false : { opacity: 0.7, x: -6 }}
          animate={active && !reduced ? { opacity: 1, x: 0 } : { opacity: 1, x: 0 }}
          transition={{ duration: 0.4 }}
          className="self-start rounded-xl rounded-bl-xs border border-[#60A5FA]/25 bg-[#0A1A44] px-2.5 py-1 text-slate-200"
        >
          Meet at Library Gate?
        </motion.div>
        <div className="flex items-center justify-end gap-2">
          <div className="flex items-center gap-1 rounded-xl rounded-br-xs bg-[#2563EB]/30 border border-[#60A5FA]/35 px-2.5 py-1.5">
            {[0, 1, 2].map((dot) => (
              <motion.span
                key={dot}
                className="h-1.5 w-1.5 rounded-full bg-[#93C5FD]"
                animate={
                  active && !reduced
                    ? { y: [0, -3, 0], opacity: [0.45, 1, 0.45] }
                    : { opacity: 0.8 }
                }
                transition={{
                  duration: 0.9,
                  delay: dot * 0.16,
                  repeat: Infinity,
                }}
              />
            ))}
          </div>
          <span className="rounded-xl rounded-br-xs bg-[#2563EB] px-2.5 py-1 font-medium text-white">
            On my way!
          </span>
        </div>
      </div>
    </div>
  );
}

function DualConfirmMiniUI({ active, reduced }: { active: boolean; reduced: boolean }) {
  const coins = [
    { x: -34, y: -22, delay: 0 },
    { x: 36, y: -24, delay: 0.15 },
    { x: -24, y: 20, delay: 0.3 },
    { x: 28, y: 18, delay: 0.45 },
  ];

  return (
    <div className="relative flex h-36 w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-[#60A5FA]/25 bg-[#050E26]/90 p-3">
      {/* Coin burst particles */}
      {coins.map((c, idx) => (
        <motion.span
          key={idx}
          className="pointer-events-none absolute h-2.5 w-2.5 rounded-full border border-[#93C5FD] bg-[#60A5FA]/70 shadow-[0_0_8px_#60A5FA]"
          animate={
            active && !reduced
              ? {
                  x: [0, c.x],
                  y: [0, c.y],
                  opacity: [0, 1, 0],
                  scale: [0.4, 1.1, 0.4],
                }
              : { opacity: 0 }
          }
          transition={{
            duration: 1.8,
            delay: c.delay,
            repeat: Infinity,
            repeatDelay: 0.6,
          }}
        />
      ))}

      <div className="relative z-10 flex w-full items-center justify-center gap-3">
        {['You · Done', 'Peer · Done'].map((label, i) => (
          <motion.div
            key={label}
            animate={
              active && !reduced
                ? { scale: [1, 1.04, 1] }
                : { scale: 1 }
            }
            transition={{ duration: 1.6, delay: i * 0.25, repeat: Infinity }}
            className="flex items-center gap-1.5 rounded-xl border border-[#60A5FA]/45 bg-[#0A1A44] px-3 py-2 text-xs font-bold text-white shadow-[0_0_16px_rgba(37,99,235,0.35)]"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M3 8.5L6.5 12L13 4.5"
                stroke="#60A5FA"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>{label}</span>
          </motion.div>
        ))}
      </div>

      <motion.div
        animate={active && !reduced ? { opacity: [0.65, 1, 0.65] } : { opacity: 1 }}
        transition={{ duration: 1.8, repeat: Infinity }}
        className="relative z-10 mt-3 rounded-md border border-[#60A5FA]/35 bg-[#2563EB]/25 px-2.5 py-0.5 text-[11px] font-bold text-[#DBEAFE]"
      >
        +25 pts · Zero fee
      </motion.div>
    </div>
  );
}

export function HowItWorksMiniUI({
  stepIndex,
  active,
}: {
  stepIndex: number;
  active: boolean;
}) {
  const reduced = Boolean(useReducedMotion());

  switch (stepIndex) {
    case 0:
      return <SwapAmountMiniUI active={active} reduced={reduced} />;
    case 1:
      return <RadarMiniUI active={active} reduced={reduced} />;
    case 2:
      return <SpotChatMiniUI active={active} reduced={reduced} />;
    case 3:
    default:
      return <DualConfirmMiniUI active={active} reduced={reduced} />;
  }
}
