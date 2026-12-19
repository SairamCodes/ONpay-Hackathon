import React from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { welcomeHeading, welcomeSubtitle } from '../utils/motion';

export const WelcomeBanner: React.FC = () => {
  const { user, loading } = useAuth();
  const { t } = useTranslation();

  return (
    <section
      aria-label={t('welcome.greeting')}
      className="relative flex items-center justify-between gap-4 py-1 overflow-hidden"
    >
      {/* Left: Blue vertical bar + Bold Navy/Royal-Blue Greeting */}
      <div className="flex items-center gap-3.5 z-10">
        <span className="w-1 h-11 rounded-full bg-[#2563EB] shrink-0" />
        <div>
          {loading ? (
            <div className="h-7 w-52 rounded-lg bg-[#DCEBFF] dark:bg-[#182B4D] animate-pulse" />
          ) : (
            <motion.h1
              variants={welcomeHeading}
              initial="hidden"
              animate="visible"
              className="text-xl sm:text-2xl font-bold tracking-tight text-[#172B4D] dark:text-white leading-tight"
            >
              {t('welcome.greeting')}{' '}
              <span className="text-[#2563EB] dark:text-[#60A5FA]">
                {user?.firstName ?? t('welcome.studentFallback')}!
              </span>{' '}
              <span aria-hidden="true">👋</span>
            </motion.h1>
          )}
          <motion.p
            variants={welcomeSubtitle}
            initial="hidden"
            animate="visible"
            className="text-xs sm:text-sm text-[#718096] dark:text-slate-300 mt-0.5"
          >
            {t('welcome.subtitle')}
          </motion.p>
        </div>
      </div>

      {/* Right: Subtle Campus Illustration matching reference */}
      <motion.div
        initial={{ opacity: 0, x: 12 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, delay: 0.15 }}
        aria-hidden="true"
        className="hidden sm:block shrink-0"
      >
        <svg
          width="260"
          height="62"
          viewBox="0 0 260 62"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="opacity-85 dark:opacity-55"
        >
          {/* Soft horizon hill */}
          <path
            d="M0 58C45 46 95 44 140 52C185 60 225 48 260 54V62H0V58Z"
            fill="#DCEBFF"
          />
          {/* Left trees */}
          <circle cx="44" cy="44" r="9" fill="#BFDBFE" />
          <circle cx="57" cy="47" r="7" fill="#93C5FD" />
          <rect x="43" y="51" width="2" height="7" fill="#64748B" />
          {/* Campus main hall */}
          <rect x="86" y="28" width="94" height="28" rx="2" fill="#E0ECFF" stroke="#93C5FD" strokeWidth="1" />
          {/* Roof */}
          <path d="M82 28L133 14L184 28H82Z" fill="#BFDBFE" stroke="#60A5FA" strokeWidth="1" />
          {/* Clock tower */}
          <rect x="123" y="4" width="20" height="16" rx="1.5" fill="#DBEAFE" stroke="#60A5FA" strokeWidth="1" />
          <path d="M121 4L133 -1L145 4H121Z" fill="#2563EB" fillOpacity="0.65" />
          <circle cx="133" cy="11" r="3.5" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1" />
          {/* Windows */}
          <rect x="95" y="34" width="7" height="9" rx="1" fill="#FFFFFF" />
          <rect x="107" y="34" width="7" height="9" rx="1" fill="#FFFFFF" />
          <rect x="129" y="36" width="8" height="20" rx="1" fill="#93C5FD" />
          <rect x="152" y="34" width="7" height="9" rx="1" fill="#FFFFFF" />
          <rect x="164" y="34" width="7" height="9" rx="1" fill="#FFFFFF" />
          {/* Right trees */}
          <circle cx="200" cy="43" r="10" fill="#BFDBFE" />
          <circle cx="215" cy="46" r="7.5" fill="#93C5FD" />
          <rect x="199" y="51" width="2" height="7" fill="#64748B" />
        </svg>
      </motion.div>
    </section>
  );
};
