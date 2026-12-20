import React from 'react';
import { motion } from 'framer-motion';
import { Home, MapPin, MessageCircle, ReceiptText, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useViewport } from '../contexts/ViewportContext';
import { ONPAY_EASE } from '../utils/motion';

export type NavTab = 'home' | 'maps' | 'chats' | 'transactions' | 'profile';

interface BottomNavProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
}

const NAV_ITEMS: { id: NavTab; icon: React.FC<{ className?: string }> }[] = [
  { id: 'home', icon: Home },
  { id: 'maps', icon: MapPin },
  { id: 'chats', icon: MessageCircle },
  { id: 'transactions', icon: ReceiptText },
  { id: 'profile', icon: User },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onChangeTab }) => {
  const { t } = useTranslation();
  const { isMobilePreview } = useViewport();

  return (
    <nav
      aria-label="Mobile Navigation"
      className={`${
        isMobilePreview ? 'block' : 'md:hidden'
      } fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#12203B]/95 backdrop-blur-md border-t border-[#E5EDF8] dark:border-[#1E355E] shadow-[0_-8px_28px_-10px_rgba(23,43,77,0.1)] transition-colors duration-300`}
    >
      <div className="max-w-lg mx-auto px-2 h-16 grid grid-cols-5 items-center pb-[env(safe-area-inset-bottom)]">
        {NAV_ITEMS.map(({ id, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <motion.button
              key={id}
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={() => onChangeTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl transition-colors duration-200 cursor-pointer ${
                isActive
                  ? 'text-[#2563EB] dark:text-[#60A5FA]'
                  : 'text-[#718096] dark:text-slate-400 hover:text-[#172B4D] dark:hover:text-slate-200'
              }`}
            >
              <div className="relative px-3.5 py-1 flex items-center justify-center">
                {isActive && (
                  <motion.span
                    layoutId="onpay-nav-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[#EFF5FF] dark:bg-[#182B4D]"
                  />
                )}
                <motion.div
                  animate={{ scale: isActive ? 1.08 : 1 }}
                  transition={{ duration: 0.2, ease: ONPAY_EASE }}
                  className="relative z-10"
                >
                  <Icon className="w-5 h-5" />
                </motion.div>
              </div>
              <span
                className={`text-[11px] leading-none transition-colors ${
                  isActive ? 'font-bold' : 'font-medium'
                }`}
              >
                {t(`nav.${id}`)}
              </span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
};
