import React, { useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { SupportedLanguage } from '../i18n';
import { speakText, stopSpeech } from '../services/speechService';

export const SpeakButton: React.FC<{ text: string; className?: string }> = ({
  text,
  className = '',
}) => {
  const { i18n, t } = useTranslation();
  const [speaking, setSpeaking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleToggle = () => {
    if (speaking) {
      stopSpeech();
      setSpeaking(false);
      return;
    }

    const lang = (i18n.language as SupportedLanguage) || 'en';
    setNotice(null);
    const res = speakText(text, lang, () => setSpeaking(false));
    if (!res.ok) {
      setNotice(t('common.voiceUnavailable'));
      setSpeaking(false);
      return;
    }
    if (!res.voiceAvailable) {
      setNotice(t('common.voiceUnavailable'));
    }
    setSpeaking(true);
  };

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={handleToggle}
        aria-label={speaking ? t('common.stopAudio') : t('common.listen')}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DCEBFF] dark:border-[#1E355E] bg-white dark:bg-[#12203B] text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#EAF2FF] dark:hover:bg-[#182B4D] min-h-[32px] cursor-pointer"
      >
        {speaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        <span>{speaking ? t('common.stopAudio') : t('common.listen')}</span>
      </button>
      {notice && (
        <span className="text-[10px] text-amber-700 dark:text-amber-300" role="status">
          {notice}
        </span>
      )}
    </span>
  );
};
