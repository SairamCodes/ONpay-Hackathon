import React from 'react';
import { motion } from 'framer-motion';
import { Home, MapPin, MessageCircle, ReceiptText, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ONPAY_EASE } from '../../utils/motion';
import type { NavTab } from '../BottomNav';

interface MobileBottomNavProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  hasActiveExchange?: boolean;
}

const MOBILE_NAV_ITEMS: { id: NavTab; icon: React.FC<{ className?: string }> }[] = [
  { id: 'home', icon: Home },
  { id: 'maps', icon: MapPin },
  { id: 'chats', icon: MessageCircle },
  { id: 'transactions', icon: ReceiptText },
  { id: 'profile', icon: User },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onChangeTab,
  hasActiveExchange = false,
}) => {
  const { t } = useTranslation();

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="shrink-0 z-40 w-full bg-white/95 dark:bg-[#12203B]/95 backdrop-blur-md border-t border-[#E5EDF8] dark:border-[#1E355E] shadow-[0_-8px_24px_-12px_rgba(23,43,77,0.14)] pb-[env(safe-area-inset-bottom)] transition-colors duration-300"
    >
      <div className="w-full px-1.5 h-[62px] grid grid-cols-5 items-center">
        {MOBILE_NAV_ITEMS.map(({ id, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <motion.button
              key={id}
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={() => onChangeTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[48px] min-w-0 rounded-2xl transition-colors duration-200 cursor-pointer ${
                isActive
                  ? 'text-[#2563EB] dark:text-[#60A5FA]'
                  : 'text-[#718096] dark:text-slate-400 hover:text-[#172B4D] dark:hover:text-slate-200'
              }`}
            >
              <div className="relative px-3 py-1 flex items-center justify-center">
                {isActive && (
                  <motion.span
                    layoutId="onpay-mobile-nav-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[#EAF2FF] dark:bg-[#182B4D]"
                  />
                )}
                <motion.div
                  animate={{ scale: isActive ? 1.08 : 1 }}
                  transition={{ duration: 0.18, ease: ONPAY_EASE }}
                  className="relative z-10"
                >
                  <Icon className="w-[19px] h-[19px]" />
                </motion.div>
                {id === 'transactions' && hasActiveExchange && !isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 right-1.5 w-2 h-2 rounded-full bg-[#16A36A] ring-2 ring-white dark:ring-[#12203B]"
                  />
                )}
              </div>
              <span
                className={`text-[10px] leading-none tracking-tight truncate max-w-full px-0.5 transition-colors ${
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
