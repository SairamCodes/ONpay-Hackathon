import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  ChevronDown,
  Home,
  LogOut,
  MapPin,
  MessageCircle,
  Moon,
  ReceiptText,
  Sun,
  User,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import type { NotificationItem } from '../types/onpay';
import { logoEntrance, ONPAY_EASE } from '../utils/motion';
import type { NavTab } from './BottomNav';
import { OnPayLogo } from './OnPayLogo';
import { UserAvatar } from './UserAvatar';

interface HeaderProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  notifications: NotificationItem[];
  onLogout?: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'chats', label: 'Chats', icon: MessageCircle },
  { id: 'transactions', label: 'Transactions', icon: ReceiptText },
  { id: 'profile', label: 'Profile', icon: User },
];

const CAMPUSES = ['Main University Campus', 'North Engineering Block', 'South Campus Hub'];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onChangeTab,
  notifications,
  onLogout,
}) => {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showCampusMenu, setShowCampusMenu] = useState(false);
  const [selectedCampus, setSelectedCampus] = useState<string>(
    user?.campus ?? 'Main University Campus'
  );

  const unreadCount = notifications.filter((n) => n.unread).length;

  return (
    <header className="w-full bg-white dark:bg-[#12203B] border-b border-[#E5EDF8] dark:border-[#1E355E] sticky top-0 z-30 transition-colors duration-300">
      <div className="max-w-[1648px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Left: Official ONPay Logo + Campus Selector */}
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <motion.div variants={logoEntrance} initial="hidden" animate="visible">
            <OnPayLogo size="md" />
          </motion.div>

          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => setShowCampusMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F4F8FF] dark:bg-[#182B4D] border border-[#E5EDF8] dark:border-[#1E355E] text-xs font-medium text-[#172B4D] dark:text-slate-200 hover:bg-[#EAF2FF] transition-colors cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-[#718096] dark:text-[#60A5FA] shrink-0" />
              <span className="truncate max-w-[160px] lg:max-w-[200px]">{selectedCampus}</span>
              <ChevronDown className="w-3.5 h-3.5 text-[#718096] shrink-0" />
            </button>

            <AnimatePresence>
              {showCampusMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={{ duration: 0.16, ease: ONPAY_EASE }}
                  className="absolute left-0 mt-2 w-56 rounded-2xl bg-white dark:bg-[#12203B] shadow-xl border border-[#E5EDF8] dark:border-[#1E355E] p-1.5 z-50"
                >
                  {CAMPUSES.map((campus) => (
                    <button
                      key={campus}
                      type="button"
                      onClick={() => {
                        setSelectedCampus(campus);
                        setShowCampusMenu(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                        selectedCampus === campus
                          ? 'bg-[#EAF2FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-[#60A5FA] font-semibold'
                          : 'text-[#172B4D] dark:text-slate-200 hover:bg-[#F4F8FF] dark:hover:bg-[#182B4D]/60'
                      }`}
                    >
                      {campus}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Center: Desktop 4-Item Horizontal Navigation */}
        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-1.5">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTab(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs lg:text-sm transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#2563EB] dark:text-[#60A5FA] font-semibold'
                    : 'text-[#475569] dark:text-slate-300 hover:text-[#172B4D] dark:hover:text-white font-medium'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="onpay-header-nav"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-[#EAF2FF] dark:bg-[#182B4D]"
                  />
                )}
                <Icon className="w-4 h-4 relative z-10" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Notifications, Segmented Theme Toggle, User Avatar */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="relative">
            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.94 }}
              type="button"
              onClick={() => setShowNotifications((v) => !v)}
              aria-label="Notifications"
              className="relative w-9 h-9 rounded-full bg-[#F4F8FF] dark:bg-[#182B4D] border border-[#E5EDF8] dark:border-[#1E355E] text-[#172B4D] dark:text-slate-200 hover:bg-[#EAF2FF] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#12203B]" />
              )}
            </motion.button>

            <AnimatePresence>
              {showNotifications && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: ONPAY_EASE }}
                  className="absolute right-0 mt-2 w-76 rounded-2xl bg-white dark:bg-[#12203B] shadow-xl border border-[#E5EDF8] dark:border-[#1E355E] p-3.5 z-50"
                >
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E5EDF8] dark:border-[#1E355E]">
                    <span className="text-xs font-bold text-[#172B4D] dark:text-white">
                      Notifications
                    </span>
                    <span className="text-[11px] text-[#2563EB] dark:text-[#60A5FA] font-semibold">
                      {unreadCount} new
                    </span>
                  </div>
                  <div className="space-y-2 max-h-56 overflow-y-auto onpay-scroll">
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
                          <span className="font-semibold text-[#172B4D] dark:text-white">
                            {item.title}
                          </span>
                          <span className="text-[10px] text-[#718096]">{item.timeAgo}</span>
                        </div>
                        <p className="text-[#718096] dark:text-slate-300 mt-0.5 leading-snug">
                          {item.message}
                        </p>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Segmented Light/Dark Pill Toggle matching reference */}
          <div
            role="group"
            aria-label="Theme switcher"
            className="inline-flex items-center p-0.5 rounded-full bg-[#EAF2FF] dark:bg-[#182B4D] border border-[#DCEBFF] dark:border-[#1E355E]"
          >
            <button
              type="button"
              onClick={() => setTheme('light')}
              aria-label="Light mode"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                theme === 'light'
                  ? 'bg-white text-[#2563EB] shadow-xs'
                  : 'text-[#718096] hover:text-white'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              aria-label="Dark mode"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                theme === 'dark'
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'text-[#718096] hover:text-[#172B4D]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onChangeTab('profile')}
            aria-label="Open profile"
            title={user?.fullName ?? 'Profile'}
            className="rounded-full cursor-pointer"
          >
            <UserAvatar preference={user?.avatarPreference ?? 'male'} size="sm" />
          </button>

          <button
            type="button"
            onClick={async () => {
              await logout();
              onLogout?.();
            }}
            aria-label="Log out"
            title="Log out"
            className="w-9 h-9 rounded-full bg-[#F4F8FF] dark:bg-[#182B4D] border border-[#E5EDF8] dark:border-[#1E355E] text-[#475569] dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 flex items-center justify-center transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
