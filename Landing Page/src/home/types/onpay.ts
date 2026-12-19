export type AvatarPreference = 'male' | 'female';

export type ExchangeType = 'need_cash' | 'have_cash';

export type AvailabilityStatus = 'available' | 'in_10_min' | 'active';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface AuthUser {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  campus: string;
  avatarPreference: AvatarPreference;
  nearbyVisibility: boolean;
  verifiedStudent: boolean;
  isModerator?: boolean;
  upiId?: string | null;
}

export interface NearbyUser {
  id: string;
  firstName: string;
  displayName: string;
  avatarPreference: AvatarPreference;
  approximateLocation: Coordinates;
  distanceMeters: number;
  exchangeType: ExchangeType;
  amountInr: number;
  availability: AvailabilityStatus;
  campusArea: string;
  rating: number;
  completedExchanges: number;
  nearbyVisibility: boolean;
  lastUpdatedIso: string;
}

export interface ExchangeOpportunity {
  id: string;
  userId: string;
  firstName: string;
  displayName: string;
  avatarPreference: AvatarPreference;
  distanceMeters: number;
  amountInr: number;
  exchangeType: ExchangeType;
  availability: AvailabilityStatus;
  campusArea: string;
  note: string;
  createdAtIso: string;
  expiresAtIso?: string;
  timeWindowStart?: string;
  timeWindowEnd?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timeAgo: string;
  unread: boolean;
}

export type TransactionRequestType = 'NEED_CASH' | 'HAVE_CASH';

export type TransactionRequestStatus = 'PENDING' | 'MATCHED' | 'CANCELLED' | 'EXPIRED';

export interface TransactionRequestRecord {
  id: string;
  user_id: string;
  transaction_type: TransactionRequestType;
  amount: number;
  location_label?: string;
  remarks: string;
  status: TransactionRequestStatus;
  created_at: string;
  updated_at: string;
  expires_at: string;
  cancelled_at?: string | null;
  time_window_start?: string;
  time_window_end?: string;
}

export interface MatchScoreBreakdown {
  totalScore: number;
  distanceScore: number;
  amountScore: number;
  timeOverlapScore: number;
  overlapMinutes: number;
}

export interface MatchSuggestion {
  requestId: string;
  userId: string;
  firstName: string;
  displayName: string;
  avatarPreference: AvatarPreference;
  approximateLocation: Coordinates;
  distanceMeters: number;
  exchangeType: ExchangeType;
  amountInr: number;
  campusArea: string;
  note: string;
  timeWindowStart: string;
  timeWindowEnd: string;
  createdAtIso: string;
  scoreBreakdown: MatchScoreBreakdown;
}

export interface ParticipantSummary {
  id: string;
  firstName: string;
  fullName: string;
  avatarPreference: AvatarPreference;
  campus: string;
}

export interface ConfirmationState {
  cashHandoverConfirmed: boolean;
  cashHandoverConfirmedAt: string | null;
  upiPaymentConfirmed: boolean;
  upiPaymentConfirmedAt: string | null;
  crossVerified?: boolean;
  crossVerifiedAt?: string | null;
  termsVersion?: string | null;
  termsAcknowledgedAt?: string | null;
}

export type TransactionStatus =
  | 'MATCHED'
  | 'ACCEPTED'
  | 'UPI_SENT'
  | 'CASH_HANDED_OVER'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'DISPUTED'
  | 'ACTIVE';

export interface DisputeRecord {
  id: string;
  raisedBy: string;
  reason: string;
  status: 'OPEN' | 'RESOLVED';
  resolutionOutcome: 'COMPLETED' | 'CANCELLED' | null;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface TransactionRecord {
  id: string;
  needCashRequestId: string;
  haveCashRequestId: string;
  myRole: TransactionRequestType;
  amountInr: number;
  distanceMeters: number;
  status: TransactionStatus;
  termsVersion?: string;
  otherParticipant: ParticipantSummary;
  cashProviderHasUpi: boolean;
  testUpiUri: string | null;
  testUpiId: string | null;
  myOtpStatus?: {
    generated: boolean;
    used: boolean;
    expiresAt: string | null;
  };
  otherOtpStatus?: {
    generated: boolean;
    used: boolean;
    attemptsRemaining: number;
  };
  myConfirmation: ConfirmationState;
  otherConfirmation: ConfirmationState;
  dispute: DisputeRecord | null;
  createdAt: string;
  updatedAt: string;
  matchedAt?: string;
  acceptedAt?: string | null;
  upiSentAt?: string | null;
  cashHandedOverAt?: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  expiredAt?: string | null;
  disputedAt?: string | null;
  expiresAt?: string | null;
}

export interface DashboardStats {
  active_transactions: number;
  completed_transactions: number;
  completed_volume_inr: number;
  open_campus_requests: number;
}

export interface SubmitTransactionRequestPayload {
  transaction_type: TransactionRequestType;
  amount: number;
  latitude: number;
  longitude: number;
  locationLabel?: string;
  remarks?: string;
  timeWindowStart?: string;
  timeWindowEnd?: string;
  clientRequestId: string;
}

export interface SubmitTransactionRequestResponse {
  request: TransactionRequestRecord;
  suggestions?: MatchSuggestion[];
  matches: MatchSuggestion[] | ExchangeOpportunity[];
  transaction?: TransactionRecord | null;
  message: string;
}

export interface AcceptMatchResponse {
  transaction: TransactionRecord;
  myOtp: string;
  message: string;
}

export interface MyOtpResponse {
  myOtp: string;
  expiresAt: string;
  action: 'GENERATED' | 'REGENERATED';
}

export interface ConfirmCompletionResponse {
  transaction: TransactionRecord;
  pendingOtherParticipant: boolean;
  message: string;
}

export interface ModeratorOverviewResponse {
  disputes: Array<{
    id: string;
    transaction_id: string;
    raised_by: string;
    raised_by_name: string;
    reason: string;
    status: 'OPEN' | 'RESOLVED';
    amount: number;
    transaction_status: TransactionStatus;
    resolution_outcome: string | null;
    resolution_note: string | null;
    created_at: string;
  }>;
  misuseFlags: Array<{
    id: string;
    user_id: string;
    user_name: string;
    user_email: string;
    rule_code: string;
    reason: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH';
    review_status: 'OPEN' | 'REVIEWED' | 'DISMISSED';
    created_at: string;
  }>;
}
