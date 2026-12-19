import type { SupportedLanguage } from '../i18n';

const LOCALE_MAP: Record<SupportedLanguage, string> = {
  en: 'en-IN',
  te: 'te-IN',
  hi: 'hi-IN',
};

/**
 * Redacts sensitive patterns (6-digit OTPs, UPI IDs, phone numbers) so
 * sensitive credentials/PII are never read aloud by Text-to-Speech.
 */
export function sanitizeSpeechText(raw: string): string {
  return String(raw ?? '')
    .replace(/\b\d{6}\b/g, '')
    .replace(/[a-zA-Z0-9._-]+@[a-zA-Z]{2,}/g, '')
    .replace(/\+?\d[\d\s()-]{7,}\d/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function getSpeechLocale(lang: SupportedLanguage): string {
  return LOCALE_MAP[lang] ?? 'en-IN';
}

export function stopSpeech(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function speakText(
  rawText: string,
  lang: SupportedLanguage,
  onEnd?: () => void
): { ok: boolean; voiceAvailable: boolean } {
  if (!isSpeechSupported()) {
    return { ok: false, voiceAvailable: false };
  }

  const safeText = sanitizeSpeechText(rawText);
  if (!safeText) {
    return { ok: false, voiceAvailable: true };
  }

  const targetLocale = getSpeechLocale(lang);
  const voices = window.speechSynthesis.getVoices();
  const exactOrPrefixVoice = voices.find(
    (v) =>
      v.lang.toLowerCase() === targetLocale.toLowerCase() ||
      v.lang.toLowerCase().startsWith(lang.toLowerCase())
  );

  // Stop any currently playing utterance to avoid overlapping alerts
  stopSpeech();

  const utterance = new SpeechSynthesisUtterance(safeText);
  utterance.lang = targetLocale;
  if (exactOrPrefixVoice) {
    utterance.voice = exactOrPrefixVoice;
  }
  utterance.rate = 0.96;
  if (onEnd) {
    utterance.onend = onEnd;
    utterance.onerror = onEnd;
  }

  try {
    window.speechSynthesis.speak(utterance);
    return {
      ok: true,
      voiceAvailable: voices.length === 0 ? true : Boolean(exactOrPrefixVoice),
    };
  } catch {
    return { ok: false, voiceAvailable: false };
  }
}
