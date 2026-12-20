import React from 'react';
import { ArrowLeft, MapPin, MessageCircle, ReceiptText, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { NavTab } from './BottomNav';

interface TabPlaceholderProps {
  tab: Exclude<NavTab, 'home'>;
  onBackHome: () => void;
}

const ICONS = {
  maps: MapPin,
  chats: MessageCircle,
  transactions: ReceiptText,
  profile: User,
};

export const TabPlaceholder: React.FC<TabPlaceholderProps> = ({ tab, onBackHome }) => {
  const { t } = useTranslation();
  const Icon = ICONS[tab];
  const title = t(`tabs.${tab}Title`);
  const description = t(`tabs.${tab}Desc`);

  return (
    <div className="max-w-lg mx-auto my-10 rounded-2xl bg-white dark:bg-[#12203B] border border-slate-200/80 dark:border-blue-900/50 p-8 text-center shadow-sm">
      <div className="w-12 h-12 rounded-2xl bg-[#EFF5FF] dark:bg-[#182B4D] text-[#2563EB] dark:text-blue-400 flex items-center justify-center mx-auto mb-4">
        <Icon className="w-6 h-6" />
      </div>
      <h2 className="text-lg font-bold text-slate-900 dark:text-white">{title}</h2>
      <p className="text-sm text-slate-500 dark:text-slate-300 mt-1.5">{description}</p>
      <button
        type="button"
        onClick={onBackHome}
        className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        {t('common.backToHome')}
      </button>
    </div>
  );
};
