# ONPay Design System (`DESIGN.md`)

Campus-first peer-to-peer cash-for-UPI exchange front-end built with **React + Vite + Tailwind CSS v4 + Framer Motion**.

---

## 1. Palette Tokens (Blue & White Only)

| Token | Hex / Value | Usage |
| :--- | :--- | :--- |
| `--color-primary` | `#2563EB` | Primary CTAs, active tabs, radar sweep, highlights |
| `--color-primary-hover` | `#1D4ED8` | Button hover states |
| `--color-deep` | `#1E3A8A` | Headings, deep fintech card gradients, high-contrast ink |
| `--color-tint-50` | `#EFF6FF` | App background, chip surfaces, soft badges |
| `--color-tint-100` | `#DBEAFE` | Card borders, skeleton base, secondary pills |
| `--color-tint-200` | `#BFDBFE` | Subtle glass borders, radar rings |
| `--color-surface` | `#FFFFFF` | Pure white inputs, primary card surfaces |
| `--color-ink` | `#0F172A` | Primary body copy |
| `--color-ink-muted` | `#475569` | Secondary descriptions |
| `--color-ink-subtle` | `#64748B` | Captions, metadata, timestamps |
| `--color-success` | `#10B981` | Small accent only (verified dot, checkmark) |
| `--color-error` | `#EF4444` | Small accent only (OTP error border/text, dispute dot) |

---

## 2. Typography & Spacing

- **Font Family:** `Plus Jakarta Sans` (400, 500, 600, 700, 800) with `tabular-nums` on currency, OTP digits, distances, and point counters.
- **Scale:**
  - Hero Balance: `30–36px` (`text-3xl` / `sm:text-4xl`), `font-extrabold`
  - Screen Headings: `18–24px` (`text-lg` / `text-2xl`), `font-extrabold`
  - Body: `14px` (`text-sm`), `leading-relaxed`
  - Metadata / Chips: `11–12px` (`text-[11px]` / `text-xs`), `font-semibold`
- **Radii:** Cards `20px–28px` (`rounded-[20px]` to `rounded-[28px]`), Inputs/Buttons `16px` (`rounded-2xl`), Chips `9999px` (`rounded-full`).
- **Touch Targets:** Minimum `44px–56px` height on all interactive buttons, nav items, and inputs.
- **Layout:** Mobile-first `390px` (`max-w-[430px]`) with bottom navigation (`<= 5` items), scaling up to a desktop sidebar + centered/grid workspace on `md:`/`lg:`.

---

## 3. Motion Tokens (`src/utils/motion.ts`)

- **Standard Easing:** `[0.22, 1, 0.36, 1]`
- **Snappy Easing:** `[0.2, 0, 0, 1]`
- **Page Transitions:** `320ms` enter / `220ms` exit (`opacity` + `y` + `scale` via `AnimatePresence mode="wait"`).
- **Springs:**
  - `springGentle`: `{ stiffness: 320, damping: 28 }`
  - `springSnappy`: `{ stiffness: 420, damping: 30 }` (tab pills, micro-interactions)
  - `springBounce`: `{ stiffness: 360, damping: 20 }` (success checkmarks, confetti)
- **Reduced Motion:** Global `<MotionConfig reducedMotion="user">` + `useReducedMotion()` checks + `@media (prefers-reduced-motion: reduce)` CSS fallback.
- **GPU-Only:** Animations use `transform` and `opacity` (plus `height` only on isolated chart bars) to maintain 60fps without layout thrashing.

---

## 4. Component & Screen Inventory

- **Graphics (`src/components/Graphics.tsx`):** `OnPayLogo`, `RupeeCoinIcon`, `AnimatedBlobs`, `OnboardingIllustration`, `RadarPulse`, `EmptyStateIllustration`.
- **Shared UI (`src/components/UI.tsx`):** `GlassCard`, `CountUp`, `SkeletonList`, `ToastContainer`, `AppShell`.
- **9 Connected Screens (`src/screens/`):**
  1. `SplashOnboardingScreen` — Animated logo reveal + 3 swipeable intro slides
  2. `LoginScreen` — Campus email + 6-box auto-focus OTP + shake on wrong code + checkmark
  3. `HomeDashboardScreen` — Count-up balance/points card, quick actions, skeleton + recent swaps
  4. `CreateRequestScreen` — Mode toggle, amount chips + slider, live UPI/Cash summary
  5. `NearbyMatchingScreen` — Radar sweep, staggered peer cards, animated empty state toggle
  6. `ChatScreen` — Animated bubbles, 3-dot typing indicator, meeting spot quick-reply chips
  7. `DualConfirmationScreen` — Two-step handover flow, progress stepper, confetti + points reward
  8. `PlansScreen` — Free / Plus / Pro cards with lift animations & highlighted recommended plan
  9. `AdminDashboardScreen` — Count-up stat cards, animated 7D/30D bar chart, filterable transactions table
