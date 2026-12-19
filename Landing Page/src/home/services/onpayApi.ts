import type {
  AcceptMatchResponse,
  AuthUser,
  ConfirmCompletionResponse,
  Coordinates,
  DashboardStats,
  ExchangeOpportunity,
  MatchSuggestion,
  ModeratorOverviewResponse,
  MyOtpResponse,
  NearbyUser,
  NotificationItem,
  SubmitTransactionRequestPayload,
  SubmitTransactionRequestResponse,
  TransactionRecord,
  TransactionRequestRecord,
} from '../types/onpay';
import { calculateDistanceMeters, fuzzCoordinateForPrivacy } from '../utils/geo';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

export async function fetchAuthenticatedUser(): Promise<AuthUser | null> {
  const res = await fetch(apiUrl('/api/auth/me'), {
    credentials: 'include',
  });
  if (res.status === 401) {
    return null;
  }
  if (!res.ok) {
    throw new Error('Unable to load authenticated user profile');
  }
  return (await res.json()) as AuthUser;
}

export interface RequestOtpResponse {
  message: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
}

export async function requestEmailOtp(email: string): Promise<RequestOtpResponse> {
  const res = await fetch(apiUrl('/api/auth/request-otp'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email }),
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? ((await res.json().catch(() => ({}))) as RequestOtpResponse & {
        error?: string;
        retryAfterSeconds?: number;
      })
    : ({} as RequestOtpResponse & { error?: string; retryAfterSeconds?: number });

  if (!res.ok) {
    const fallbackMsg =
      res.status >= 502 && res.status <= 504 && !contentType.includes('application/json')
        ? 'Authentication server is unreachable (port 3001). Please ensure the backend server is running.'
        : 'Failed to send verification code.';
    const err = new Error(data.error || fallbackMsg) as Error & {
      retryAfterSeconds?: number;
    };
    if (typeof data.retryAfterSeconds === 'number') {
      err.retryAfterSeconds = data.retryAfterSeconds;
    }
    throw err;
  }

  return data;
}

export async function verifyEmailOtp(email: string, otp: string): Promise<AuthUser> {
  const res = await fetch(apiUrl('/api/auth/verify-otp'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, otp }),
  });

  const data = (await res.json().catch(() => ({}))) as { user?: AuthUser; error?: string };
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Failed to verify code.');
  }

  return data.user;
}

export async function logoutSession(): Promise<void> {
  await fetch(apiUrl('/api/auth/logout'), {
    method: 'POST',
    credentials: 'include',
  });
}

export async function fetchNearbyUsers(
  userLocation: Coordinates,
  radiusKm: number
): Promise<NearbyUser[]> {
  const clampedRadiusKm = Math.max(0.1, Math.min(2, radiusKm));
  const radiusMeters = clampedRadiusKm * 1000;
  const approx = fuzzCoordinateForPrivacy(userLocation);

  const params = new URLSearchParams({
    lat: approx.lat.toString(),
    lng: approx.lng.toString(),
    radiusKm: clampedRadiusKm.toString(),
  });

  const res = await fetch(apiUrl(`/api/nearby-users?${params.toString()}`), {
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error('Failed to fetch nearby users');
  }

  const users = (await res.json()) as NearbyUser[];
  return users
    .filter((u) => u.nearbyVisibility === true)
    .map((u) => ({
      ...u,
      distanceMeters: calculateDistanceMeters(userLocation, u.approximateLocation),
    }))
    .filter((u) => u.distanceMeters <= radiusMeters)
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}

export async function fetchAvailableOpportunities(
  userLocation: Coordinates,
  radiusKm: number
): Promise<ExchangeOpportunity[]> {
  const clampedRadiusKm = Math.max(0.1, Math.min(2, radiusKm));
  const approx = fuzzCoordinateForPrivacy(userLocation);

  const params = new URLSearchParams({
    lat: approx.lat.toString(),
    lng: approx.lng.toString(),
    radiusKm: clampedRadiusKm.toString(),
  });

  const res = await fetch(apiUrl(`/api/opportunities?${params.toString()}`), {
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error('Failed to fetch exchange opportunities');
  }

  return (await res.json()) as ExchangeOpportunity[];
}

export async function fetchMyRequests(): Promise<TransactionRequestRecord[]> {
  const res = await fetch(apiUrl('/api/transaction-requests/mine'), {
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error('Failed to load your requests');
  }
  const data = (await res.json()) as { requests: TransactionRequestRecord[] };
  return data.requests ?? [];
}

export async function submitTransactionRequest(
  payload: SubmitTransactionRequestPayload
): Promise<SubmitTransactionRequestResponse> {
  const res = await fetch(apiUrl('/api/transaction-requests'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as
    | SubmitTransactionRequestResponse
    | { error?: string };

  if (!res.ok) {
    throw new Error(
      'error' in data && data.error
        ? data.error
        : 'Failed to submit transaction request.'
    );
  }

  return data as SubmitTransactionRequestResponse;
}

export async function fetchMatchSuggestions(): Promise<MatchSuggestion[]> {
  const res = await fetch(apiUrl('/api/matches/suggestions'), {
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error('Failed to load match suggestions');
  }
  const data = (await res.json()) as { suggestions: MatchSuggestion[] };
  return data.suggestions ?? [];
}

export async function saveProfileUpiId(upiId: string): Promise<AuthUser> {
  const res = await fetch(apiUrl('/api/profile/upi'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ upiId }),
  });
  const data = (await res.json().catch(() => ({}))) as { user?: AuthUser; error?: string };
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Failed to save UPI ID.');
  }
  return data.user;
}

export async function acceptMatch(
  targetRequestId: string,
  termsAcknowledged: boolean = true
): Promise<AcceptMatchResponse> {
  const res = await fetch(apiUrl('/api/matches/accept'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ targetRequestId, termsAcknowledged }),
  });
  const data = (await res.json().catch(() => ({}))) as AcceptMatchResponse & { error?: string };
  if (!res.ok || !data.transaction) {
    throw new Error(data.error || 'Failed to accept match.');
  }
  return data;
}

export async function generateMyExchangeOtp(transactionId: string): Promise<MyOtpResponse> {
  const res = await fetch(apiUrl(`/api/transactions/${encodeURIComponent(transactionId)}/my-otp`), {
    method: 'POST',
    credentials: 'include',
  });
  const data = (await res.json().catch(() => ({}))) as MyOtpResponse & { error?: string };
  if (!res.ok || !data.myOtp) {
    throw new Error(data.error || 'Failed to generate private OTP.');
  }
  return data;
}

export async function cancelTransactionRequest(requestId: string): Promise<TransactionRequestRecord> {
  const res = await fetch(apiUrl(`/api/transaction-requests/${encodeURIComponent(requestId)}/cancel`), {
    method: 'POST',
    credentials: 'include',
  });
  const data = (await res.json().catch(() => ({}))) as {
    request?: TransactionRequestRecord;
    error?: string;
  };
  if (!res.ok || !data.request) {
    throw new Error(data.error || 'Failed to cancel request.');
  }
  return data.request;
}

export async function fetchTransactions(): Promise<TransactionRecord[]> {
  const res = await fetch(apiUrl('/api/transactions'), {
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error('Failed to load transactions');
  }
  const data = (await res.json()) as { transactions: TransactionRecord[] };
  return data.transactions ?? [];
}

async function postTxAction(path: string, body?: Record<string, unknown>): Promise<TransactionRecord> {
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    credentials: 'include',
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as {
    transaction?: TransactionRecord;
    error?: string;
  };
  if (!res.ok || !data.transaction) {
    throw new Error(data.error || 'Transaction update failed.');
  }
  return data.transaction;
}

export function acceptTransaction(
  transactionId: string,
  termsAcknowledged: boolean = true
): Promise<TransactionRecord> {
  return postTxAction(`/api/transactions/${encodeURIComponent(transactionId)}/accept`, {
    termsAcknowledged,
  });
}

export function markUpiSent(transactionId: string): Promise<TransactionRecord> {
  return postTxAction(`/api/transactions/${encodeURIComponent(transactionId)}/upi-sent`);
}

export function markCashHandedOver(transactionId: string): Promise<TransactionRecord> {
  return postTxAction(`/api/transactions/${encodeURIComponent(transactionId)}/cash-handed-over`);
}

export async function confirmTransactionCompletion(
  transactionId: string,
  otp: string
): Promise<ConfirmCompletionResponse> {
  const res = await fetch(
    apiUrl(`/api/transactions/${encodeURIComponent(transactionId)}/confirm`),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ otp }),
    }
  );
  const data = (await res.json().catch(() => ({}))) as ConfirmCompletionResponse & {
    error?: string;
  };
  if (!res.ok || !data.transaction) {
    throw new Error(data.error || 'Cross-verification failed.');
  }
  return data;
}

export function cancelTransaction(transactionId: string): Promise<TransactionRecord> {
  return postTxAction(`/api/transactions/${encodeURIComponent(transactionId)}/cancel`);
}

export function raiseDispute(transactionId: string, reason: string): Promise<TransactionRecord> {
  return postTxAction(`/api/transactions/${encodeURIComponent(transactionId)}/dispute`, {
    reason,
  });
}

export async function fetchModeratorOverview(): Promise<ModeratorOverviewResponse> {
  const res = await fetch(apiUrl('/api/moderator/overview'), {
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error('Failed to load moderator overview');
  }
  return (await res.json()) as ModeratorOverviewResponse;
}

export async function resolveDispute(
  disputeId: string,
  outcome: 'COMPLETED' | 'CANCELLED',
  resolutionNote: string
): Promise<void> {
  const res = await fetch(apiUrl(`/api/disputes/${encodeURIComponent(disputeId)}/resolve`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ outcome, resolutionNote }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to resolve dispute.');
  }
}

export async function fetchDashboardStats(): Promise<DashboardStats> {
  const res = await fetch(apiUrl('/api/stats'), {
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error('Failed to load dashboard stats');
  }
  return (await res.json()) as DashboardStats;
}

export async function fetchNotifications(): Promise<NotificationItem[]> {
  const res = await fetch(apiUrl('/api/notifications'), {
    credentials: 'include',
  });
  if (!res.ok) {
    return [];
  }
  return (await res.json()) as NotificationItem[];
}
