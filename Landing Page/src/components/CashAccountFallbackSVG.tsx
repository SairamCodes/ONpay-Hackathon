import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function quadBezier(
  t: number,
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number }
) {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
  };
}

const START = { x: 108, y: 218 };
const CTRL = { x: 255, y: 68 };
const END = { x: 392, y: 175 };
const NOTE_COUNT = 5;

export function CashAccountFallbackSVG() {
  const reduced = useReducedMotion();
  const [loopTime, setLoopTime] = useState(0);

  useEffect(() => {
    if (reduced) return;
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setLoopTime(((now - start) / 1000) % 12);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [reduced]);

  const t = reduced ? 0 : loopTime;

  // Balance calculation matching the 3D 12s loop
  let balance = 1000;
  let checkGlow = 0;
  if (t >= 0 && t < 5) {
    let arrived = 0;
    for (let i = 0; i < NOTE_COUNT; i++) {
      const u = (t - i * 0.65) / 1.9;
      if (u >= 0.92) arrived += 1;
    }
    balance = 1000 + arrived * 100;
    if (t >= 4.2) {
      checkGlow = Math.sin(((t - 4.2) / 0.8) * Math.PI);
    }
  } else if (t >= 5 && t < 6) {
    balance = 1500;
    checkGlow = 0.55;
  } else if (t >= 6 && t < 11) {
    let departed = 0;
    for (let i = 0; i < NOTE_COUNT; i++) {
      const u = (t - (6 + i * 0.65)) / 1.9;
      if (u >= 0.08) departed += 1;
    }
    balance = 1500 - departed * 100;
  }

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.4 }}
      className="relative flex h-full w-full items-center justify-center"
    >
      <svg
        viewBox="0 0 500 340"
        className="h-full w-full max-w-[520px]"
        role="img"
        aria-label="Cash and UPI account balance swap animation"
      >
        <defs>
          <radialGradient id="floorGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.32" />
            <stop offset="60%" stopColor="#2563EB" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#0A1A44" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="phoneScreenGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#09193D" />
            <stop offset="100%" stopColor="#132D6B" />
          </linearGradient>
          <filter id="blueGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Floor glow disc */}
        <ellipse cx="250" cy="292" rx="195" ry="26" fill="url(#floorGlow)" />

        {/* Curved glowing path */}
        <path
          d={`M ${START.x} ${START.y} Q ${CTRL.x} ${CTRL.y} ${END.x} ${END.y}`}
          fill="none"
          stroke="#60A5FA"
          strokeOpacity="0.35"
          strokeWidth="6"
          filter="url(#blueGlow)"
        />
        <path
          d={`M ${START.x} ${START.y} Q ${CTRL.x} ${CTRL.y} ${END.x} ${END.y}`}
          fill="none"
          stroke="#93C5FD"
          strokeOpacity="0.85"
          strokeWidth="2"
          strokeDasharray="6 6"
        />

        {/* Static Cash Stack (Left) */}
        <g transform="translate(56, 208) rotate(-8)">
          {[0, 1, 2, 3, 4].map((idx) => {
            const isBlue = idx % 2 === 1;
            const yOff = -idx * 5;
            return (
              <g key={idx} transform={`translate(0, ${yOff})`}>
                <rect
                  x="0"
                  y="0"
                  width="104"
                  height="52"
                  rx="6"
                  fill={isBlue ? '#DBEAFE' : '#FFFFFF'}
                  stroke="#2563EB"
                  strokeWidth="1.5"
                />
                <rect
                  x="5"
                  y="5"
                  width="94"
                  height="42"
                  rx="3"
                  fill="none"
                  stroke="#2563EB"
                  strokeOpacity="0.35"
                  strokeWidth="1"
                />
                <text
                  x="52"
                  y="33"
                  textAnchor="middle"
                  fill="#2563EB"
                  fontSize="20"
                  fontWeight="700"
                  fontFamily="Sora, sans-serif"
                >
                  ₹
                </text>
              </g>
            );
          })}
        </g>

        {/* Animated Flying Notes */}
        {Array.from({ length: NOTE_COUNT }).map((_, i) => {
          let visible = false;
          let u = 0;

          if (t < 5) {
            const raw = (t - i * 0.65) / 1.9;
            if (raw >= 0 && raw <= 1) {
              visible = true;
              u = easeInOutCubic(raw);
            }
          } else if (t >= 6 && t < 11) {
            const raw = (t - (6 + (NOTE_COUNT - 1 - i) * 0.65)) / 1.9;
            if (raw >= 0 && raw <= 1) {
              visible = true;
              u = 1 - easeInOutCubic(raw);
            }
          }

          if (!visible) return null;

          const pos = quadBezier(u, START, CTRL, END);
          const scale = 1 - 0.72 * u;
          const rot = -8 + Math.sin(u * Math.PI) * 18;
          const isBlue = i % 2 === 1;

          return (
            <g
              key={`fly-${i}`}
              transform={`translate(${pos.x}, ${pos.y}) rotate(${rot}) scale(${scale}) translate(-46, -23)`}
            >
              <rect
                width="92"
                height="46"
                rx="5"
                fill={isBlue ? '#DBEAFE' : '#FFFFFF'}
                stroke="#2563EB"
                strokeWidth="1.5"
              />
              <text
                x="46"
                y="30"
                textAnchor="middle"
                fill="#2563EB"
                fontSize="18"
                fontWeight="700"
                fontFamily="Sora, sans-serif"
              >
                ₹
              </text>
            </g>
          );
        })}

        {/* Floating Phone (Right) */}
        <g transform="translate(335, 72)">
          {/* Outer Glass Frame */}
          <rect
            x="0"
            y="0"
            width="118"
            height="204"
            rx="20"
            fill="#091533"
            stroke="#60A5FA"
            strokeWidth="2"
            filter="url(#blueGlow)"
          />
          {/* Inner Screen */}
          <rect
            x="7"
            y="8"
            width="104"
            height="188"
            rx="14"
            fill="url(#phoneScreenGrad)"
            stroke="#2563EB"
            strokeOpacity="0.6"
            strokeWidth="1"
          />
          {/* Top Speaker Pill */}
          <rect x="44" y="16" width="30" height="4" rx="2" fill="#60A5FA" fillOpacity="0.45" />

          {/* Balance inside Phone Screen */}
          <text
            x="59"
            y="98"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="20"
            fontWeight="700"
            fontFamily="Sora, sans-serif"
          >
            {`Rs ${balance.toLocaleString('en-IN')}`}
          </text>

          {/* UPI-style Check Icon */}
          <g transform="translate(59, 134)">
            <circle
              r="14"
              fill="#2563EB"
              fillOpacity={0.25 + checkGlow * 0.55}
              stroke="#60A5FA"
              strokeWidth="1.5"
            />
            <path
              d="M -5 0 L -1.5 3.5 L 5.5 -4"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </g>
      </svg>
    </motion.div>
  );
}
