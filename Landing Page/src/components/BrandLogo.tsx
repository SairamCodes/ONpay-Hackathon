import { motion, useReducedMotion } from 'framer-motion';

export function BrandLogo({
  size = 34,
  drawIn = false,
}: {
  size?: number;
  drawIn?: boolean;
}) {
  const reduced = useReducedMotion();

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Center ring */}
        <motion.circle
          cx="24"
          cy="24"
          r="9.5"
          className="stroke-[#172B4D] dark:stroke-white"
          strokeWidth="3.2"
          initial={drawIn && !reduced ? { pathLength: 0, opacity: 0 } : false}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        />
        {/* Outgoing top-right blue arrow arc */}
        <motion.path
          d="M11 19C13.5 11.8 20.5 7.5 28.2 8.7C33.1 9.5 37 12.6 39 16.8"
          stroke="#2563EB"
          strokeWidth="3.6"
          strokeLinecap="round"
          initial={drawIn && !reduced ? { pathLength: 0 } : false}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.65, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        />
        <motion.path
          d="M34.5 17.5L40 18.2L39.6 12.6"
          stroke="#60A5FA"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={drawIn && !reduced ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.55, duration: 0.25 }}
        />
        {/* Incoming bottom-left blue arrow arc */}
        <motion.path
          d="M37 29C34.5 36.2 27.5 40.5 19.8 39.3C14.9 38.5 11 35.4 9 31.2"
          stroke="#60A5FA"
          strokeWidth="3.6"
          strokeLinecap="round"
          initial={drawIn && !reduced ? { pathLength: 0 } : false}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.65, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
        />
        <motion.path
          d="M13.5 30.5L8 29.8L8.4 35.4"
          stroke="#2563EB"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={drawIn && !reduced ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6, duration: 0.25 }}
        />
      </svg>
      <span className="font-display text-[19px] font-extrabold tracking-[-0.04em]">
        <span className="text-[#2563EB] dark:text-[#60A5FA]">ON</span>
        <span className="text-[#172B4D] dark:text-white">Pay</span>
      </span>
    </div>
  );
}
