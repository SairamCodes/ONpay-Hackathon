# ONPay R5 – Multilingual (English, Telugu, Hindi), TTS, Onboarding & Accessibility Evidence

## 1. Translation Architecture
- Library: `i18next` + `react-i18next` (`src/i18n/index.ts`), `fallbackLng: false` (no silent English fallback).
- Locale files:
  - `src/locales/en/translation.json` (`English`)
  - `src/locales/te/translation.json` (`తెలుగు`)
  - `src/locales/hi/translation.json` (`हिन्दी`)
- Persistence: `localStorage.getItem('onpay_language')` + `<html lang="...">` synchronization.
- Language Selector: `src/components/LanguageSelector.tsx` rendered in `Navbar`, `Header`, and `AdminDashboardPage`.

## 2. Text-to-Speech (`src/services/speechService.ts`, `src/components/SpeakButton.tsx`)
- Uses Web Speech API (`window.speechSynthesis`) mapped to `en-IN`, `te-IN`, and `hi-IN`.
- Provides `Listen` / `Stop` controls and graceful non-blocking fallback notice if a browser lacks a Telugu/Hindi voice.
- `sanitizeSpeechText()` redacts 6-digit OTPs, UPI IDs, and phone numbers so sensitive data is never spoken aloud.

## 3. Five-Step First-Run Onboarding (`src/home/components/OnboardingModal.tsx`)
- 5 steps (`Welcome to ONPay`, `Find an Exchange`, `Send or Accept a Request`, `Complete the Exchange Safely`, `Build Your Trust`) with progress bar, `Next`, `Back`, `Skip`, `Finish`, Escape-key close, and `SpeakButton`.
- Persisted per user (`onpay_onboarding_done_<userId>`) and replayable anytime from `ProfileView` (`Replay Onboarding Tutorial`).

## 4. Accessibility & 360px+ Mobile Responsiveness
- `index.html` loads `Noto Sans Telugu` and `Noto Sans Devanagari` alongside `DM Sans` and `Sora`.
- `src/index.css` enforces `overflow-x: hidden`, `:focus-visible` outlines, and `@media (prefers-reduced-motion: reduce)`.
- Semantic landmarks, `aria-label`, `role="dialog"`, `aria-modal="true"`, `role="alert"`, `role="status"`, and `>= 44px` touch targets on onboarding/primary controls.

## 5. Verification Commands
```bash
node scripts/audit-translations.mjs
npm test
npm run build
npm run lint
```

## 6. Measured Results
- **Translation Key Parity (`node scripts/audit-translations.mjs`)**:
  - Total keys: **216** (`en`: 216, `te`: 216, `hi`: 216)
  - Missing keys: `0` (`en`), `0` (`te`), `0` (`hi`)
  - Empty translations: `0` (`en`), `0` (`te`), `0` (`hi`)
  - Audited components wired to `useTranslation()`: **17 / 17** (`LoginPage`, `HomePage`, `AdminLoginPage`, `AdminDashboardPage`, `Header`, `BottomNav`, `WelcomeBanner`, `MapStatsBar`, `ActionButtons`, `LiveLocationMap`, `CurrentlyAvailable`, `OpportunityDetailsModal`, `TabPlaceholder`, `TransactionsView`, `SupportSection`, `ProfileView`, `OnboardingModal`)
- **Automated Tests (`npm test`)**: **28 / 28 passed** across **6 suites** (`0` failed, `0` skipped)
- **Production Build (`npm run build`)**: Passed (`0` errors)
- **Lint (`npm run lint`)**: Passed (`0` errors, `13` pre-existing warnings)
- **Lighthouse Accessibility Audit**: `100` (`r5_accessibility_evidence/lighthouse-a11y.json`)
- **Note on Live Browser Screenshots**: Browser subagent verification was paused at the Telugu switching step because the user took over the browser tab (`BROWSER_USER_TAKEOVER`).

