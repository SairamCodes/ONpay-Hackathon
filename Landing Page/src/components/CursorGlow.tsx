import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export function CursorGlow() {
  const reduced = useReducedMotion();
  const [pos, setPos] = useState({ x: -300, y: -300 });

  useEffect(() => {
    if (reduced) return;
    const onMove = (e: MouseEvent) => {
      setPos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [reduced]);

  if (reduced) return null;

  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-30 hidden h-64 w-64 rounded-full bg-[#60A5FA]/12 blur-3xl md:block"
      animate={{ x: pos.x - 128, y: pos.y - 128 }}
      transition={{ type: 'spring', stiffness: 180, damping: 28, mass: 0.5 }}
    />
  );
}
