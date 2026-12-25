import type { SupportTicketCategory } from '../types/onpay';

export type HelpCategoryId =
  | 'authentication'
  | 'location'
  | 'transactions'
  | 'upi'
  | 'account';

export interface HelpArticle {
  id: string;
  categoryId: HelpCategoryId;
  title: string;
  problemDescription: string;
  possibleReasons: string[];
  stepByStepSolution: string[];
  ifIssueContinues: string;
  suggestedTicketCategory: SupportTicketCategory;
}

export interface HelpCategory {
  id: HelpCategoryId;
  title: string;
  subtitle: string;
  articles: HelpArticle[];
}

export interface HelpFaqItem {
  id: string;
  question: string;
  answer: string;
  tags: string[];
}

export interface SupportCategoryOption {
  value: SupportTicketCategory;
  label: string;
  hint: string;
}

export const SUPPORT_CATEGORY_OPTIONS: SupportCategoryOption[] = [
  {
    value: 'CASH_HANDOVER',
    label: 'Cash Handover Issue',
    hint: 'Physical cash count, delay, or handover confirmation problem',
  },
  {
    value: 'UPI_COORDINATION',
    label: 'UPI Payment Coordination',
    hint: 'UPI app, QR code, or payment confirmation delay between peers',
  },
  {
    value: 'SAFETY_DISPUTE',
    label: 'Urgent Safety / Dispute',
    hint: 'Unresponsive peer, payment mismatch, or urgent exchange dispute',
  },
  {
    value: 'TRANSACTIONS',
    label: 'Transactions & Matching',
    hint: 'Pending request, match acceptance, OTP, or cancellation',
  },
  {
    value: 'AUTHENTICATION',
    label: 'Login & Email OTP',
    hint: 'OTP delivery, expiry, or account verification issues',
  },
  {
    value: 'LOCATION_DISCOVERY',
    label: 'Location & Nearby Map',
    hint: 'GPS permissions, nearby users, or campus discovery',
  },
  {
    value: 'ACCOUNT',
    label: 'Account & Profile',
    hint: 'Updating name, username, UPI ID, or privacy settings',
  },
  {
    value: 'USER_MISCONDUCT',
    label: 'User Misconduct',
    hint: 'Inappropriate behavior or policy violation by another user',
  },
  {
    value: 'SUSPICIOUS_ACTIVITY',
    label: 'Suspicious Activity',
    hint: 'Report suspicious listings, requests, or impersonation',
  },
  {
    value: 'OTHER',
    label: 'Other General Support',
    hint: 'Any other question or feedback about ONPay',
  },
];

export const HELP_FAQS: HelpFaqItem[] = [
  {
    id: 'faq-how-onpay-works',
    question: 'How does ONPay coordinate cash-to-UPI exchanges?',
    answer:
      'ONPay connects verified campus peers who need physical cash with peers who have physical cash and want digital UPI balance. You meet in a safe public campus spot, send or receive UPI directly in your own UPI app, and confirm the handover in ONPay using dual verification and one-time exchange codes.',
    tags: ['how it works', 'p2p', 'cash', 'upi', 'exchange'],
  },
  {
    id: 'faq-reverse-upi',
    question: 'Can ONPay process or reverse a UPI payment for me?',
    answer:
      'No. ONPay coordinates peer-to-peer exchanges and does not hold funds, process UPI transfers, or reverse payments made in external UPI apps (such as GPay, PhonePe, or Paytm). If a payment issue occurs, raise a dispute immediately in ONPay and contact your bank or UPI app with your UPI reference number (UTR).',
    tags: ['reverse', 'refund', 'upi', 'payment', 'bank'],
  },
  {
    id: 'faq-never-share',
    question: 'What information should I never share on ONPay or with support?',
    answer:
      'Never share your UPI PIN, net-banking password, login OTP, transaction handover OTP (before meeting), or debit/credit card details with anyone — including other users or ONPay support. ONPay staff will never ask for your PIN, password, or OTP.',
    tags: ['pin', 'password', 'otp', 'safety', 'security', 'card'],
  },
  {
    id: 'faq-trust-score',
    question: 'How is my ONPay Trust Score calculated?',
    answer:
      'Your Trust Score reflects your verified campus activity, including completed exchanges, peer ratings, and dispute history. Completing exchanges smoothly and confirming handovers promptly keeps your score high.',
    tags: ['trust score', 'rating', 'profile'],
  },
  {
    id: 'faq-location-privacy',
    question: 'Is my exact GPS location shown to other students?',
    answer:
      'No. ONPay shows only an approximate campus area (roughly ±100–200 m) on the discovery map so peers can see general proximity without exposing your exact real-time coordinates.',
    tags: ['location', 'privacy', 'map', 'gps'],
  },
];

export const HELP_CATEGORIES: HelpCategory[] = [
  {
    id: 'authentication',
    title: 'Authentication',
    subtitle: 'Email OTP, login access, and verification',
    articles: [
      {
        id: 'auth-otp-not-received',
        categoryId: 'authentication',
        title: 'Email OTP not received',
        problemDescription:
          'You requested a login verification code on your college email address, but the OTP email has not arrived in your inbox.',
        possibleReasons: [
          'The email was routed to your Spam, Junk, or Promotions folder.',
          'Institutional mail servers sometimes delay automated emails by 1–3 minutes.',
          'There was a typo in your email address or an unsupported domain was entered.',
          'Too many OTP requests were sent in a short window, triggering a temporary cooldown.',
        ],
        stepByStepSolution: [
          'Check your Spam, Junk, and Promotions folders for an email from ONPay.',
          'Confirm your college email address is spelled correctly on the login screen.',
          'Wait 60 seconds for the resend cooldown to finish, then tap Resend OTP once.',
          'If using a college webmail client, refresh the inbox manually.',
        ],
        ifIssueContinues:
          'Wait 5 minutes and try again on a stable internet connection. If it still fails, submit a support request with your college email domain so our team can check mail delivery.',
        suggestedTicketCategory: 'AUTHENTICATION',
      },
      {
        id: 'auth-otp-expired',
        categoryId: 'authentication',
        title: 'OTP expired',
        problemDescription:
          'When entering the 6-digit login OTP, ONPay shows an error that the code has expired.',
        possibleReasons: [
          'Login OTP codes are time-limited for account security.',
          'An older OTP from a previous email was entered after requesting a newer code.',
          'Email delivery took longer than the validity window.',
        ],
        stepByStepSolution: [
          'Return to the login screen and request a fresh OTP.',
          'Open the most recent ONPay OTP email (discard any earlier codes).',
          'Enter the 6-digit code promptly without switching apps for too long.',
        ],
        ifIssueContinues:
          'Request a new code and verify your device clock is set to automatic network time. Contact support if repeated fresh codes expire immediately.',
        suggestedTicketCategory: 'AUTHENTICATION',
      },
      {
        id: 'auth-unable-to-login',
        categoryId: 'authentication',
        title: 'Unable to log in',
        problemDescription:
          'You are unable to sign in to your ONPay account even with a valid college email.',
        possibleReasons: [
          'Browser cookies or site data are blocked, preventing your session from being saved.',
          'Your account has been temporarily restricted due to a safety or moderation review.',
          'Temporary network interruption between the app and ONPay servers.',
        ],
        stepByStepSolution: [
          'Ensure cookies are enabled in your mobile browser (ONPay uses secure HTTP-only session cookies).',
          'Close private/incognito tabs if they block persistent cookies, or try a standard browser tab.',
          'Check your internet connection and reload the page.',
        ],
        ifIssueContinues:
          'If you see an account restriction notice or still cannot sign in, contact ONPay support with your college email address.',
        suggestedTicketCategory: 'AUTHENTICATION',
      },
      {
        id: 'auth-verification-failed',
        categoryId: 'authentication',
        title: 'Verification failed',
        problemDescription:
          'Submitting your OTP returns a "Verification failed" or "Invalid code" message.',
        possibleReasons: [
          'One or more digits were mistyped or had leading/trailing spaces.',
          'You entered an older OTP after tapping Resend.',
          'Too many incorrect attempts locked the current OTP.',
        ],
        stepByStepSolution: [
          'Double-check all 6 digits against the newest email from ONPay.',
          'If you already tried multiple times, request a brand-new OTP.',
          'Type the digits carefully rather than pasting extra whitespace.',
        ],
        ifIssueContinues:
          'Wait for the cooldown timer, request a new OTP, and contact support if verification fails on your first attempt with a fresh code.',
        suggestedTicketCategory: 'AUTHENTICATION',
      },
    ],
  },
  {
    id: 'location',
    title: 'Location and discovery',
    subtitle: 'GPS permissions, campus map, and nearby matches',
    articles: [
      {
        id: 'loc-live-not-working',
        categoryId: 'location',
        title: 'Live location not working',
        problemDescription:
          'Your position on the campus map is stuck, inaccurate, or shows "GPS Currently Unavailable".',
        possibleReasons: [
          'Device GPS / Location Services are turned off.',
          'You are indoors where GPS signal is weak.',
          'Browser location access is set to "Ask" or "Block".',
        ],
        stepByStepSolution: [
          'Turn on Location / GPS in your phone’s quick settings.',
          'Tap "Retry GPS" on the ONPay map banner.',
          'Move near a window or open campus area for a faster GPS fix.',
          'If you only want to browse the campus map, tap "Preview Campus Map" while fixing GPS.',
        ],
        ifIssueContinues:
          'Restart your mobile browser and confirm location services are enabled for the browser app in your OS settings.',
        suggestedTicketCategory: 'LOCATION_DISCOVERY',
      },
      {
        id: 'loc-nearby-not-appearing',
        categoryId: 'location',
        title: 'Nearby users not appearing',
        problemDescription:
          'The campus map loads, but no nearby students or exchange listings appear.',
        possibleReasons: [
          'Your search radius is too small (e.g. 1 km).',
          'No verified students currently have active listings in your area.',
          'An active filter (Need Cash / Have Cash) is hiding opposite listings.',
        ],
        stepByStepSolution: [
          'Increase the search radius slider on the map (for example, from 1 km to 3–5 km).',
          'Clear any active exchange type filter so both Need Cash and Have Cash listings show.',
          'Pull or tap refresh to fetch the latest campus activity.',
        ],
        ifIssueContinues:
          'Post your own cash request from the Home tab so nearby students can discover and match with you.',
        suggestedTicketCategory: 'LOCATION_DISCOVERY',
      },
      {
        id: 'loc-permission-denied',
        categoryId: 'location',
        title: 'Location permission denied',
        problemDescription:
          'ONPay displays a "Location Permission Needed" message because browser access was blocked.',
        possibleReasons: [
          'You tapped "Block" or "Don’t Allow" on the browser location prompt.',
          'Your phone’s system settings restrict location access for your browser.',
        ],
        stepByStepSolution: [
          'Tap the lock/site-settings icon in your browser address bar.',
          'Change Location permission from "Block" to "Allow".',
          'Reload ONPay and tap "Retry GPS".',
          'On iOS/Android, also verify Settings → Privacy/Location → Browser is set to "While Using the App".',
        ],
        ifIssueContinues:
          'Contact support with your device and browser name if the permission prompt never appears.',
        suggestedTicketCategory: 'LOCATION_DISCOVERY',
      },
      {
        id: 'loc-no-matching-opportunities',
        categoryId: 'location',
        title: 'No matching opportunities found',
        problemDescription:
          'After submitting a Need Cash or Have Cash request, no immediate match suggestions appear.',
        possibleReasons: [
          'No opposite-side request matches your amount and time window right now.',
          'Your selected campus radius or availability window is narrow.',
        ],
        stepByStepSolution: [
          'Keep your request active—ONPay checks for new matches automatically.',
          'Widen your search radius on the Maps tab to see more campus peers.',
          'Check that your amount is a standard denomination (e.g. ₹200, ₹500, ₹1000) that peers commonly carry.',
        ],
        ifIssueContinues:
          'Cancel and re-submit with a broader time window, or contact support if you suspect listings are not updating.',
        suggestedTicketCategory: 'LOCATION_DISCOVERY',
      },
    ],
  },
  {
    id: 'transactions',
    title: 'Transactions',
    subtitle: 'Requests, matching, OTP handover, cancellations & disputes',
    articles: [
      {
        id: 'tx-request-not-appearing',
        categoryId: 'transactions',
        title: 'Transaction request not appearing',
        problemDescription:
          'You created a Need Cash or Have Cash request, but it is not visible under your active requests.',
        possibleReasons: [
          'The request expired after its time window ended.',
          'The request was already matched and moved into an active Transaction.',
          'The page has not refreshed since submission.',
        ],
        stepByStepSolution: [
          'Open the Transactions tab and check both Active Exchanges and Pending Requests.',
          'Tap the refresh button to sync the latest status from the server.',
          'Verify whether you received a match notification.',
        ],
        ifIssueContinues:
          'Submit a support ticket with the approximate time and amount of your request.',
        suggestedTicketCategory: 'TRANSACTIONS',
      },
      {
        id: 'tx-match-acceptance-failed',
        categoryId: 'transactions',
        title: 'Match acceptance failed',
        problemDescription:
          'Tapping Accept on a match suggestion or exchange fails with an error.',
        possibleReasons: [
          'The other student cancelled or matched with someone else seconds earlier.',
          'Your account already has an active overlapping exchange.',
          'You have not set a valid UPI ID (required when providing cash).',
        ],
        stepByStepSolution: [
          'Refresh your Transactions tab to see if the listing is still open.',
          'If you are providing cash, open Profile and verify your UPI ID is saved.',
          'Complete or cancel any existing conflicting request before accepting a new match.',
        ],
        ifIssueContinues:
          'Contact support and include the error message shown on screen.',
        suggestedTicketCategory: 'TRANSACTIONS',
      },
      {
        id: 'tx-stuck-in-pending',
        categoryId: 'transactions',
        title: 'Transaction stuck in pending',
        problemDescription:
          'An exchange remains in Pending / Matched / Accepted state without progressing.',
        possibleReasons: [
          'The other participant has not yet accepted or confirmed their step.',
          'One participant has not marked "UPI Sent" or "Cash Handed Over".',
          'The peer is unresponsive in chat.',
        ],
        stepByStepSolution: [
          'Open the Chats tab to message your exchange peer and confirm meeting details.',
          'Check the exchange timeline in Transactions to see which participant’s action is awaited.',
          'If the peer is unresponsive and no cash or UPI has been exchanged, cancel the transaction.',
        ],
        ifIssueContinues:
          'If money or cash has already been exchanged and the peer is unresponsive, open an Urgent Safety / Dispute report immediately.',
        suggestedTicketCategory: 'TRANSACTIONS',
      },
      {
        id: 'tx-otp-problems',
        categoryId: 'transactions',
        title: 'Transaction OTP problems',
        problemDescription:
          'The exchange handover OTP is missing, expired, or rejected during confirmation.',
        possibleReasons: [
          'The handover OTP was not yet generated or has expired.',
          'The code entered belongs to the wrong participant or has a typo.',
          'Too many invalid OTP attempts locked the verification.',
        ],
        stepByStepSolution: [
          'Only share or enter the handover OTP when you are physically meeting your peer.',
          'Tap "Generate / Regenerate My OTP" inside the active transaction card to get a fresh code.',
          'Verify the 6-digit code carefully with your peer.',
        ],
        ifIssueContinues:
          'Do not hand over cash or leave the meeting spot without confirmation. Raise a dispute on the transaction or contact support.',
        suggestedTicketCategory: 'TRANSACTIONS',
      },
      {
        id: 'tx-cash-handover-issues',
        categoryId: 'transactions',
        title: 'Cash handover confirmation issues',
        problemDescription:
          'Cash was handed over, but the exchange is not completing or the peer has not confirmed.',
        possibleReasons: [
          'Both participants must complete their respective confirmations (UPI sent + cash handover).',
          'The other participant has not tapped Confirm yet.',
        ],
        stepByStepSolution: [
          'Ensure you have tapped your confirmation button in the Transactions tab.',
          'Ask your peer in person (or via ONPay Chat) to complete their confirmation.',
          'Verify the cash count before marking handover complete.',
        ],
        ifIssueContinues:
          'If your peer refuses to confirm after receiving cash or UPI, tap Raise Dispute on the transaction and submit an urgent support ticket.',
        suggestedTicketCategory: 'CASH_HANDOVER',
      },
      {
        id: 'tx-cancellation',
        categoryId: 'transactions',
        title: 'Transaction cancellation',
        problemDescription:
          'You need to cancel an exchange or want to know when cancellation is allowed.',
        possibleReasons: [
          'Plans changed before meeting your peer.',
          'The other student is unavailable or delayed.',
          'Note: Exchanges cannot be cancelled once completed or disputed.',
        ],
        stepByStepSolution: [
          'Open the Transactions tab and select the active exchange.',
          'Tap Cancel Transaction before any cash or UPI transfer takes place.',
          'Let your peer know politely in ONPay Chat.',
        ],
        ifIssueContinues:
          'If a cancellation fails because the exchange already progressed, raise a dispute or contact support with the transaction ID.',
        suggestedTicketCategory: 'TRANSACTIONS',
      },
      {
        id: 'tx-dispute-problems',
        categoryId: 'transactions',
        title: 'Dispute-related problems',
        problemDescription:
          'There is a disagreement about cash handover, UPI payment, or an unresponsive peer.',
        possibleReasons: [
          'UPI payment shows pending/debited while the receiver has not seen it.',
          'Cash amount mismatch or peer left before confirming.',
        ],
        stepByStepSolution: [
          'Tap "Raise Dispute" directly on the transaction card in Transactions.',
          'Describe clearly what happened and include your UPI reference (UTR) note—never your PIN or OTP.',
          'Submit an Urgent Safety / Dispute ticket in Help & Support with the transaction attached.',
        ],
        ifIssueContinues:
          'Our admin team reviews disputed transactions and support tickets. Remember that ONPay cannot reverse UPI transfers directly—also contact your bank/UPI app if a bank-level reversal is needed.',
        suggestedTicketCategory: 'SAFETY_DISPUTE',
      },
    ],
  },
  {
    id: 'upi',
    title: 'UPI',
    subtitle: 'UPI apps, payment confirmation, UPI IDs & QR codes',
    articles: [
      {
        id: 'upi-app-not-opening',
        categoryId: 'upi',
        title: 'UPI application not opening',
        problemDescription:
          'Tapping the Pay via UPI link does not launch your UPI app (GPay, PhonePe, Paytm, BHIM).',
        possibleReasons: [
          'No UPI app is installed on the device you are using.',
          'Your mobile browser blocks deep-link `upi://` intents inside an in-app webview.',
        ],
        stepByStepSolution: [
          'Open ONPay in your main mobile browser (Chrome or Safari) rather than an in-app browser.',
          'Copy the recipient’s UPI ID or scan their QR code directly inside your UPI app.',
          'Confirm the recipient’s name in your UPI app before sending.',
        ],
        ifIssueContinues:
          'Use manual UPI ID entry or QR scan in your UPI app, then return to ONPay to mark UPI Sent.',
        suggestedTicketCategory: 'UPI_COORDINATION',
      },
      {
        id: 'upi-payment-sent-not-confirmed',
        categoryId: 'upi',
        title: 'Payment sent but not confirmed',
        problemDescription:
          'Your UPI app shows the payment as Sent or Processing, but the exchange is not confirmed.',
        possibleReasons: [
          'NPCI / bank servers can occasionally delay settlement by a few minutes.',
          'You did not tap "Mark UPI Sent" inside ONPay after paying in your UPI app.',
          'The peer has not yet verified receipt in their bank app.',
        ],
        stepByStepSolution: [
          'Check your UPI app transaction status—wait 2–3 minutes if it says "Processing".',
          'Return to ONPay Transactions and tap "Mark UPI Sent".',
          'Show your peer the UPI confirmation screen with the UTR/reference number (never share your UPI PIN).',
        ],
        ifIssueContinues:
          'If your bank debited the amount and the peer denies receiving it, raise a dispute in ONPay and contact your UPI app’s bank support with the UTR number. ONPay cannot directly process or reverse UPI payments.',
        suggestedTicketCategory: 'UPI_COORDINATION',
      },
      {
        id: 'upi-incorrect-id',
        categoryId: 'upi',
        title: 'Incorrect UPI ID',
        problemDescription:
          'Your saved UPI ID is wrong, or a peer’s UPI ID appears invalid in your UPI app.',
        possibleReasons: [
          'A typo was made when entering the handle (e.g. `@okicici`, `@ybl`, `@oksbi`).',
          'The bank handle was deactivated or changed.',
        ],
        stepByStepSolution: [
          'To fix your own UPI ID: open Profile → Edit Profile → update UPI ID → Save Profile.',
          'Always verify the recipient’s name shown in your UPI app before entering your PIN.',
          'If a peer’s UPI ID fails in your UPI app, pause the payment and ask them to update it in Profile.',
        ],
        ifIssueContinues:
          'Cancel the exchange before sending money if the UPI ID cannot be verified, and report the issue to support.',
        suggestedTicketCategory: 'UPI',
      },
      {
        id: 'upi-qr-problems',
        categoryId: 'upi',
        title: 'QR code problems',
        problemDescription:
          'The UPI QR code will not scan or fails to load in your UPI app.',
        possibleReasons: [
          'Screen brightness is too low or there is glare on the screen.',
          'The cash provider has not saved a valid UPI ID in their Profile.',
        ],
        stepByStepSolution: [
          'Increase screen brightness and hold the camera steady 15–20 cm away.',
          'Ask the cash provider to verify their UPI ID in Profile.',
          'Alternatively, copy their UPI ID from the transaction card and pay directly in your UPI app.',
        ],
        ifIssueContinues:
          'Contact support if QR codes fail to render across multiple exchanges.',
        suggestedTicketCategory: 'UPI',
      },
    ],
  },
  {
    id: 'account',
    title: 'Account',
    subtitle: 'Profile details, UPI ID updates, and privacy',
    articles: [
      {
        id: 'acc-update-profile',
        categoryId: 'account',
        title: 'Update profile',
        problemDescription:
          'You want to change your display name, username, or profile information.',
        possibleReasons: [
          'You recently joined and want to set a custom `@username`.',
          'Your display name needs a correction.',
        ],
        stepByStepSolution: [
          'Open the Profile tab from the bottom navigation bar.',
          'Tap "Edit Profile" in the top-right of your identity card.',
          'Update your Full Name or Username (3–24 letters, numbers, or underscores).',
          'Tap "Save Profile" to apply your changes.',
        ],
        ifIssueContinues:
          'If a username is already taken or fails to save, choose a different username or contact support.',
        suggestedTicketCategory: 'ACCOUNT',
      },
      {
        id: 'acc-change-upi-id',
        categoryId: 'account',
        title: 'Change UPI ID',
        problemDescription:
          'You need to add or update the UPI ID used when you provide physical cash.',
        possibleReasons: [
          'You switched banks or primary UPI apps.',
          'You skipped setting a UPI ID during onboarding.',
        ],
        stepByStepSolution: [
          'Go to Profile → tap "Edit Profile".',
          'Enter your active UPI ID (e.g. `yourname@okicici`) in the UPI ID field.',
          'Tap "Save Profile". Your UPI ID is masked by default for privacy.',
        ],
        ifIssueContinues:
          'Double-check there are no spaces and that your `@handle` is valid. Contact support if updates fail.',
        suggestedTicketCategory: 'ACCOUNT',
      },
      {
        id: 'acc-privacy-questions',
        categoryId: 'account',
        title: 'Account and privacy questions',
        problemDescription:
          'Questions about what personal data other ONPay users can see.',
        possibleReasons: [
          'You want to know how your UPI ID, email, and location are protected.',
        ],
        stepByStepSolution: [
          'Your UPI ID is masked on your profile and only shared with matched exchange participants when needed.',
          'Your map location is approximated (±100–200 m) rather than showing your exact pinpoint.',
          'Your college email is never displayed publicly on discovery listings.',
        ],
        ifIssueContinues:
          'If you have a privacy concern or suspect unauthorized access, submit an Account support ticket immediately.',
        suggestedTicketCategory: 'ACCOUNT',
      },
    ],
  },
];
