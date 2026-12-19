import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const LOCALES = ['en', 'te', 'hi'];

function flattenKeys(obj, prefix = '') {
  const out = {};
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(out, flattenKeys(value, fullKey));
    } else {
      out[fullKey] = value;
    }
  }
  return out;
}

function loadLocale(lang) {
  const filePath = path.join(ROOT, 'src', 'locales', lang, 'translation.json');
  const raw = fs.readFileSync(filePath, 'utf8');
  return flattenKeys(JSON.parse(raw));
}

const maps = Object.fromEntries(LOCALES.map((lang) => [lang, loadLocale(lang)]));
const enKeys = Object.keys(maps.en);

let hasFailure = false;
console.log(`ONPay Translation Completeness Audit`);
console.log(`Base (en) total keys: ${enKeys.length}`);

for (const lang of LOCALES) {
  const langMap = maps[lang];
  const missing = enKeys.filter((k) => !(k in langMap));
  const empty = enKeys.filter(
    (k) => k in langMap && (typeof langMap[k] !== 'string' || langMap[k].trim().length === 0)
  );
  const extra = Object.keys(langMap).filter((k) => !(k in maps.en));

  console.log(
    `[${lang}] keys=${Object.keys(langMap).length} missing=${missing.length} empty=${empty.length} extra=${extra.length}`
  );
  if (missing.length > 0) {
    console.error(`  Missing in ${lang}:`, missing);
    hasFailure = true;
  }
  if (empty.length > 0) {
    console.error(`  Empty in ${lang}:`, empty);
    hasFailure = true;
  }
}

// Verify core dashboard/portal components use useTranslation()
const AUDITED_COMPONENTS = [
  'src/pages/LoginPage.tsx',
  'src/pages/HomePage.tsx',
  'src/pages/AdminLoginPage.tsx',
  'src/pages/AdminDashboardPage.tsx',
  'src/home/components/Header.tsx',
  'src/home/components/BottomNav.tsx',
  'src/home/components/WelcomeBanner.tsx',
  'src/home/components/MapStatsBar.tsx',
  'src/home/components/ActionButtons.tsx',
  'src/home/components/LiveLocationMap.tsx',
  'src/home/components/CurrentlyAvailable.tsx',
  'src/home/components/OpportunityDetailsModal.tsx',
  'src/home/components/TabPlaceholder.tsx',
  'src/home/components/ChatView.tsx',
  'src/home/components/TransactionsView.tsx',
  'src/home/components/SupportSection.tsx',
  'src/home/components/ProfileView.tsx',
  'src/home/components/OnboardingModal.tsx',
];

let missingHooks = 0;
for (const rel of AUDITED_COMPONENTS) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) {
    console.error(`Missing component: ${rel}`);
    hasFailure = true;
    continue;
  }
  const src = fs.readFileSync(abs, 'utf8');
  if (!src.includes('useTranslation')) {
    console.error(`Component missing useTranslation(): ${rel}`);
    missingHooks += 1;
    hasFailure = true;
  }
}

console.log(`Audited components: ${AUDITED_COMPONENTS.length}, missing useTranslation(): ${missingHooks}`);

if (hasFailure) {
  process.exit(1);
}
console.log('PASS: 100% translation key parity and component wiring verified.');
