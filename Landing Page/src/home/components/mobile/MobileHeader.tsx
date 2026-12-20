import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Moon, Sun, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MobilePreviewToggle } from '../../../components/MobilePreviewToggle';
import { useTheme } from '../../contexts/ThemeContext';
import { useViewport } from '../../contexts/ViewportContext';
import type { NotificationItem } from '../../types/onpay';
import { ONPAY_EASE } from '../../utils/motion';
import { OnPayLogo } from '../OnPayLogo';

interface MobileHeaderProps {
  notifications: NotificationItem[];
}

export const MobileHeader: React.FC<MobileHeaderProps> = ({ notifications }) => {
  const { theme, toggleTheme } = useTheme();
  const { isMobilePreview } = useViewport();
  const { t } = useTranslation();
  const [showNotifications, setShowNotifications] = useState(false);

  const unreadCount = notifications.filter((n) => n.unread).length;

  return (
    <header className="shrink-0 w-full bg-white/95 dark:bg-[#12203B]/95 backdrop-blur-md border-b border-[#E5EDF8] dark:border-[#1E355E] pt-[env(safe-area-inset-top)] z-30 relative">
      <div className="h-14 px-4 flex items-center justify-between gap-2">
        <OnPayLogo size="sm" />

        <div className="flex items-center gap-1.5 shrink-0">
          {isMobilePreview && <MobilePreviewToggle />}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-9 h-9 rounded-full bg-[#F4F8FF] dark:bg-[#182B4D] border border-[#E5EDF8] dark:border-[#1E355E] text-[#172B4D] dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-[#2563EB]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowNotifications((v) => !v)}
            aria-label={t('nav.notifications')}
            className="relative w-9 h-9 rounded-full bg-[#F4F8FF] dark:bg-[#182B4D] border border-[#E5EDF8] dark:border-[#1E355E] text-[#172B4D] dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#12203B]" />
            )}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {showNotifications && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: ONPAY_EASE }}
            className="absolute inset-x-3 top-[calc(3.5rem+0.35rem)] rounded-2xl bg-white dark:bg-[#12203B] shadow-2xl border border-[#E5EDF8] dark:border-[#1E355E] p-3.5 z-50"
          >
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E5EDF8] dark:border-[#1E355E]">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#172B4D] dark:text-white">
                  {t('nav.notifications')}
                </span>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#EAF2FF] dark:bg-[#182B4D] text-[10px] font-bold text-[#2563EB] dark:text-[#60A5FA]">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowNotifications(false)}
                aria-label={t('common.close')}
                className="w-7 h-7 rounded-full hover:bg-[#F4F8FF] dark:hover:bg-[#182B4D] flex items-center justify-center text-[#718096]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {notifications.length === 0 ? (
              <p className="text-xs text-[#718096] dark:text-slate-400 py-4 text-center">
                No notifications yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {notifications.map((item) => (
                  <div
                    key={item.id}
                    className={`p-2.5 rounded-xl text-xs ${
                      item.unread
                        ? 'bg-[#EAF2FF] dark:bg-[#182B4D]'
                        : 'bg-[#F4F8FF] dark:bg-[#0F1B33]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#172B4D] dark:text-white truncate">
                        {item.title}
                      </span>
                      <span className="text-[10px] text-[#718096] shrink-0">
                        {item.timeAgo}
                      </span>
                    </div>
                    <p className="text-[#718096] dark:text-slate-300 mt-0.5 leading-snug">
                      {item.message}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
