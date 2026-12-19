import React from 'react';
import { ArrowLeft, MessageCircle, ReceiptText, User } from 'lucide-react';
import type { NavTab } from './BottomNav';

interface TabPlaceholderProps {
  tab: Exclude<NavTab, 'home'>;
  onBackHome: () => void;
}

const META = {
  chats: {
    title: 'Chats',
    description: 'Peer-to-peer exchange conversations will appear here in the next phase.',
    icon: MessageCircle,
  },
  transactions: {
    title: 'Transactions',
    description: 'Your completed and active cash-to-UPI exchanges will appear here in the next phase.',
    icon: ReceiptText,
  },
  profile: {
    title: 'Profile',
    description: 'Your student verification, avatar preference, and privacy controls will appear here in the next phase.',
    icon: User,
  },
};

export const TabPlaceholder: React.FC<TabPlaceholderProps> = ({ tab, onBackHome }) => {
  const { title, description, icon: Icon } = META[tab];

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
        Back to Home
      </button>
    </div>
  );
};
