import React from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import { MapPin, MessageCircle, ShieldCheck, X } from 'lucide-react';
import type { ExchangeOpportunity } from '../types/onpay';
import { formatDistance, formatInr } from '../utils/geo';
import { ONPAY_EASE } from '../utils/motion';
import { UserAvatar } from './UserAvatar';

interface OpportunityDetailsModalProps {
  opportunity: ExchangeOpportunity | null;
  onClose: () => void;
  onProceedToChat: () => void;
}

export const OpportunityDetailsModal: React.FC<OpportunityDetailsModalProps> = ({
  opportunity,
  onClose,
  onProceedToChat,
}) => {
  const { t } = useTranslation();
  return (
    <AnimatePresence>
      {opportunity && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#172B4D]/35 backdrop-blur-xs p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.25, ease: ONPAY_EASE }}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#12203B] border border-[#E5EDF8] dark:border-[#1E355E] shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <UserAvatar preference={opportunity.avatarPreference} size="lg" />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-[#172B4D] dark:text-white">
                      {opportunity.firstName}
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        opportunity.exchangeType === 'have_cash'
                          ? 'bg-[#EFF5FF] text-[#2563EB] dark:bg-blue-950/80 dark:text-[#60A5FA]'
                          : 'bg-[#DCEBFF] text-[#173B72] dark:bg-[#182B4D] dark:text-blue-200'
                      }`}
                    >
                      {opportunity.exchangeType === 'have_cash' ? t('opportunities.haveCash') : t('opportunities.needCash')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-[#718096] dark:text-slate-300 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>
                      {opportunity.campusArea} &bull; {formatDistance(opportunity.distanceMeters)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close details"
                className="p-1.5 rounded-xl text-[#718096] hover:bg-[#EFF5FF] dark:hover:bg-[#182B4D] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#F4F8FF] dark:bg-[#0F1B33] p-4 flex items-center justify-between border border-[#E5EDF8] dark:border-[#1E355E]">
              <div>
                <span className="text-[11px] text-[#718096] dark:text-slate-400 block">
                  {t('modal.exchangeAmount')}
                </span>
                <span className="text-xl font-bold text-[#172B4D] dark:text-white">
                  {formatInr(opportunity.amountInr)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-[#718096] dark:text-slate-400 block">
                  {t('modal.status')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#16A36A]">
                  <span className="w-2 h-2 rounded-full bg-[#16A36A]" />
                  {opportunity.availability === 'active' ? t('modal.activeNow') : t('modal.available')}
                </span>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#718096] dark:text-slate-300 leading-relaxed">
              {opportunity.note}
            </p>

            {(opportunity.maskedPhone || opportunity.maskedUpiId || opportunity.trustScore !== undefined) && (
              <div className="rounded-xl bg-[#F4F8FF] dark:bg-[#0F1B33] border border-[#E5EDF8] dark:border-[#1E355E] px-3 py-2 text-[11px] text-[#475569] dark:text-slate-300 flex flex-wrap gap-3">
                <span className="font-bold text-[#2563EB] dark:text-[#60A5FA]">
                  Trust: {opportunity.trustScore ?? 75}/100
                  {opportunity.trustProvisional !== false ? ' (Provisional)' : ''}
                </span>
                {opportunity.maskedPhone && <span>Phone: {opportunity.maskedPhone}</span>}
                {opportunity.maskedUpiId && <span>UPI: {opportunity.maskedUpiId}</span>}
              </div>
            )}

            <div className="flex items-center gap-2 text-[11px] text-[#718096] dark:text-slate-400">
              <ShieldCheck className="w-4 h-4 text-[#16A36A] shrink-0" />
              <span>{t('modal.privacyNotice')}</span>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl border border-[#E5EDF8] dark:border-[#1E355E] text-xs font-bold text-[#172B4D] dark:text-slate-200 hover:bg-[#F4F8FF] dark:hover:bg-[#182B4D] transition-colors cursor-pointer"
              >
                {t('common.close')}
              </button>
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={onProceedToChat}
                className="flex-1 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#173B72] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-[0_6px_16px_-4px_rgba(37,99,235,0.4)] transition-colors cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                {t('modal.openChats')}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
