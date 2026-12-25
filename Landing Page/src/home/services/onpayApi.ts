import type {
  AcceptMatchResponse,
  AdminExchangeAnalyticsResponse,
  AdminUserRecord,
  AuditLogRecord,
  AuthUser,
  ChatConversation,
  ChatMessage,
  ConfirmCompletionResponse,
  Coordinates,
  DashboardStats,
  ExchangeOpportunity,
  ExchangeRatingItem,
  MatchSuggestion,
  ModeratorOverviewResponse,
  MyOtpResponse,
  NearbyUser,
  NotificationItem,
  SubmitTransactionRequestPayload,
  SubmitTransactionRequestResponse,
  SupportTicketCategory,
  SupportTicketRecord,
  SupportTicketReply,
  SupportTicketStatus,
  TransactionRecord,
  TransactionRequestRecord,
  UserRole,
} from '../types/onpay';
import { calculateDistanceMeters, fuzzCoordinateForPrivacy } from '../utils/geo';

const RAW_API_BASE_URL = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '').trim();
const API_BASE_URL = RAW_API_BASE_URL.replace(/\/+$/, '').replace(/\/api$/i, '');

function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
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

export async function requestEmailOtp(
  email: string,
  portal?: UserRole
): Promise<RequestOtpResponse> {
  const res = await fetch(apiUrl('/api/auth/request-otp'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(portal ? { email, portal } : { email }),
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

export async function verifyEmailOtp(
  email: string,
  otp: string,
  portal?: UserRole
): Promise<AuthUser> {
  const res = await fetch(apiUrl('/api/auth/verify-otp'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(portal ? { email, otp, portal } : { email, otp }),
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

export async function runModeratorMisuseScan(): Promise<{
  evaluatedUsers: number;
  flaggedUsers: number;
}> {
  const res = await fetch(apiUrl('/api/moderator/misuse-flags/evaluate'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({}),
  });
  const data = (await res.json().catch(() => ({}))) as {
    evaluatedUsers?: number;
    flaggedUsers?: number;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to run misuse detection scan.');
  }
  return {
    evaluatedUsers: data.evaluatedUsers ?? 0,
    flaggedUsers: data.flaggedUsers ?? 0,
  };
}

export async function reviewModeratorMisuseFlag(
  flagId: string,
  reviewStatus: 'REVIEWED' | 'DISMISSED'
): Promise<void> {
  const res = await fetch(apiUrl(`/api/moderator/misuse-flags/${encodeURIComponent(flagId)}/review`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ reviewStatus }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to update misuse flag.');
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

export async function loginAdmin(email: string, password: string): Promise<AuthUser> {
  const res = await fetch(apiUrl('/api/admin/auth/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password }),
  });
  const data = (await res.json().catch(() => ({}))) as { user?: AuthUser; error?: string };
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Administrator authentication failed.');
  }
  return data.user;
}

export async function fetchAdminUsers(search: string = ''): Promise<AdminUserRecord[]> {
  const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  const res = await fetch(apiUrl(`/api/admin/users${q}`), {
    credentials: 'include',
  });
  const data = (await res.json().catch(() => ({}))) as {
    users?: AdminUserRecord[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Access denied (${res.status})`);
  }
  return data.users ?? [];
}

export async function fetchMySupportTickets(): Promise<SupportTicketRecord[]> {
  const res = await fetch(apiUrl('/api/support/tickets/mine'), {
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error('Failed to load your support tickets.');
  }
  const data = (await res.json()) as { tickets?: SupportTicketRecord[] };
  return data.tickets ?? [];
}

export async function createSupportTicket(payload: {
  category: SupportTicketCategory;
  subject?: string;
  transactionId?: string;
  description: string;
  evidenceNote?: string;
  isUrgent?: boolean;
}): Promise<SupportTicketRecord> {
  const res = await fetch(apiUrl('/api/support/tickets'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ticket?: SupportTicketRecord;
    error?: string;
  };
  if (!res.ok || !data.ticket) {
    throw new Error(data.error || 'Failed to submit issue report.');
  }
  return data.ticket;
}

export async function fetchSupportTicketDetails(ticketId: string): Promise<{
  ticket: SupportTicketRecord;
  replies: SupportTicketReply[];
}> {
  const res = await fetch(
    apiUrl(`/api/support/tickets/${encodeURIComponent(ticketId)}`),
    { credentials: 'include' }
  );
  const data = (await res.json().catch(() => ({}))) as {
    ticket?: SupportTicketRecord;
    replies?: SupportTicketReply[];
    error?: string;
  };
  if (!res.ok || !data.ticket) {
    throw new Error(data.error || 'Failed to load support ticket details.');
  }
  return { ticket: data.ticket, replies: data.replies ?? [] };
}

export async function replyToSupportTicket(
  ticketId: string,
  message: string
): Promise<{ reply: SupportTicketReply; ticket: SupportTicketRecord }> {
  const res = await fetch(
    apiUrl(`/api/support/tickets/${encodeURIComponent(ticketId)}/replies`),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ message }),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    reply?: SupportTicketReply;
    ticket?: SupportTicketRecord;
    error?: string;
  };
  if (!res.ok || !data.reply || !data.ticket) {
    throw new Error(data.error || 'Failed to send reply.');
  }
  return { reply: data.reply, ticket: data.ticket };
}

export async function addSupportTicketFollowup(
  ticketId: string,
  followup: string
): Promise<SupportTicketRecord> {
  const res = await fetch(
    apiUrl(`/api/support/tickets/${encodeURIComponent(ticketId)}/followup`),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ followup }),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    ticket?: SupportTicketRecord;
    error?: string;
  };
  if (!res.ok || !data.ticket) {
    throw new Error(data.error || 'Failed to add follow-up.');
  }
  return data.ticket;
}

export async function fetchAdminSupportTickets(): Promise<SupportTicketRecord[]> {
  const res = await fetch(apiUrl('/api/admin/support-tickets'), {
    credentials: 'include',
  });
  const data = (await res.json().catch(() => ({}))) as {
    tickets?: SupportTicketRecord[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Failed to load support tickets (${res.status})`);
  }
  return data.tickets ?? [];
}

export async function respondToSupportTicket(
  ticketId: string,
  payload: {
    status: SupportTicketStatus;
    adminResponse?: string;
    internalNote?: string;
  }
): Promise<SupportTicketRecord> {
  const res = await fetch(
    apiUrl(`/api/admin/support-tickets/${encodeURIComponent(ticketId)}/respond`),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    ticket?: SupportTicketRecord;
    error?: string;
  };
  if (!res.ok || !data.ticket) {
    throw new Error(data.error || 'Failed to update support ticket.');
  }
  return data.ticket;
}

export async function submitExchangeRating(
  exchangeId: string,
  rating: number,
  comment?: string
): Promise<ExchangeRatingItem> {
  const res = await fetch(
    apiUrl(`/api/exchanges/${encodeURIComponent(exchangeId)}/ratings`),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ rating, comment }),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    rating?: ExchangeRatingItem;
    error?: string;
  };
  if (!res.ok || !data.rating) {
    throw new Error(data.error || 'Failed to submit rating.');
  }
  return data.rating;
}

export async function fetchStudentExchangeHistory(status: string = 'ALL'): Promise<{
  exchanges: TransactionRecord[];
  pendingRequests: Array<{
    id: string;
    transactionType: string;
    amountInr: number;
    campusLocation: string;
    remarks: string;
    status: string;
    createdAt: string;
    expiresAt: string;
  }>;
}> {
  const res = await fetch(
    apiUrl(`/api/students/me/exchange-history?status=${encodeURIComponent(status)}`),
    { credentials: 'include' }
  );
  if (!res.ok) {
    throw new Error('Failed to load exchange history.');
  }
  return (await res.json()) as {
    exchanges: TransactionRecord[];
    pendingRequests: Array<{
      id: string;
      transactionType: string;
      amountInr: number;
      campusLocation: string;
      remarks: string;
      status: string;
      createdAt: string;
      expiresAt: string;
    }>;
  };
}

export async function fetchAdminExchangeAnalytics(filters: {
  startDate?: string;
  endDate?: string;
  status?: string;
  campus?: string;
}): Promise<AdminExchangeAnalyticsResponse> {
  const params = new URLSearchParams();
  if (filters.startDate) params.set('startDate', filters.startDate);
  if (filters.endDate) params.set('endDate', filters.endDate);
  if (filters.status && filters.status !== 'ALL') params.set('status', filters.status);
  if (filters.campus && filters.campus !== 'ALL') params.set('campus', filters.campus);
  const qs = params.toString();
  const res = await fetch(apiUrl(`/api/admin/analytics/exchanges${qs ? `?${qs}` : ''}`), {
    credentials: 'include',
  });
  const data = (await res.json().catch(() => ({}))) as AdminExchangeAnalyticsResponse & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Failed to load exchange analytics (${res.status})`);
  }
  return data;
}

export function getAdminExportUrl(
  format: 'csv' | 'pdf',
  filters: { startDate?: string; endDate?: string; status?: string }
): string {
  const params = new URLSearchParams();
  if (filters.startDate) params.set('startDate', filters.startDate);
  if (filters.endDate) params.set('endDate', filters.endDate);
  if (filters.status && filters.status !== 'ALL') params.set('status', filters.status);
  const qs = params.toString();
  return apiUrl(`/api/admin/exports/exchanges.${format}${qs ? `?${qs}` : ''}`);
}

export async function downloadAdminExport(
  format: 'csv' | 'pdf',
  filters: { startDate?: string; endDate?: string; status?: string }
): Promise<void> {
  const url = getAdminExportUrl(format, filters);
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || `Failed to export ${format.toUpperCase()} (${res.status}).`);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `onpay-exchanges-report.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export async function changeAdminUserRole(userId: string, role: UserRole): Promise<void> {
  const res = await fetch(apiUrl(`/api/admin/users/${encodeURIComponent(userId)}/role`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ role }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Failed to change user role (${res.status})`);
  }
}

export async function fetchAdminAuditLogs(page: number = 1): Promise<{
  logs: AuditLogRecord[];
  total: number;
}> {
  const res = await fetch(apiUrl(`/api/admin/audit-logs?page=${page}&limit=20`), {
    credentials: 'include',
  });
  const data = (await res.json().catch(() => ({}))) as {
    logs?: AuditLogRecord[];
    total?: number;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Access denied (${res.status})`);
  }
  return { logs: data.logs ?? [], total: data.total ?? 0 };
}

export async function blockUserAsModerator(
  userId: string,
  blocked: boolean,
  reason: string
): Promise<void> {
  const res = await fetch(apiUrl(`/api/moderator/users/${encodeURIComponent(userId)}/block`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ blocked, reason }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Failed to update user block status (${res.status})`);
  }
}

export async function removeListingAsModerator(
  listingId: string,
  reason: string
): Promise<void> {
  const res = await fetch(
    apiUrl(`/api/moderator/listings/${encodeURIComponent(listingId)}/remove`),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ reason }),
    }
  );
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Failed to remove listing (${res.status})`);
  }
}

export async function updateStudentProfile(payload: {
  fullName?: string;
  username?: string;
  upiId?: string;
}): Promise<AuthUser> {
  const res = await fetch(apiUrl('/api/profile'), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { user?: AuthUser; error?: string };
  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Failed to update profile.');
  }
  return data.user;
}

export async function revealOwnUpiId(): Promise<string | null> {
  const res = await fetch(apiUrl('/api/profile/reveal-upi'), {
    credentials: 'include',
  });
  const data = (await res.json().catch(() => ({}))) as { upiId?: string | null; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to reveal UPI ID.');
  }
  return data.upiId ?? null;
}

export async function fetchConversations(): Promise<ChatConversation[]> {
  const res = await fetch(apiUrl('/api/chats/conversations'), {
    credentials: 'include',
  });
  const data = (await res.json().catch(() => ({}))) as {
    conversations?: ChatConversation[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load conversations.');
  }
  return data.conversations ?? [];
}

export async function openConversationForExchange(exchangeId: string): Promise<string> {
  const res = await fetch(
    apiUrl(`/api/chats/conversations/for-exchange/${encodeURIComponent(exchangeId)}`),
    {
      method: 'POST',
      credentials: 'include',
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    conversationId?: string;
    error?: string;
  };
  if (!res.ok || !data.conversationId) {
    throw new Error(data.error || 'Failed to open exchange chat.');
  }
  return data.conversationId;
}

export async function openConversationForPeer(peerUserId: string): Promise<string> {
  const res = await fetch(
    apiUrl(`/api/chats/conversations/for-peer/${encodeURIComponent(peerUserId)}`),
    {
      method: 'POST',
      credentials: 'include',
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    conversationId?: string;
    error?: string;
  };
  if (!res.ok || !data.conversationId) {
    throw new Error(data.error || 'Failed to open peer chat.');
  }
  return data.conversationId;
}

export async function fetchConversationMessages(conversationId: string): Promise<{
  conversationId: string;
  exchangeId: string;
  exchangeStatus: string;
  exchanges: Array<{ id: string; status: string; amountInr: number; createdAt: string }>;
  canSend: boolean;
  messages: ChatMessage[];
}> {
  const res = await fetch(
    apiUrl(`/api/chats/conversations/${encodeURIComponent(conversationId)}/messages`),
    { credentials: 'include' }
  );
  const data = (await res.json().catch(() => ({}))) as {
    conversationId?: string;
    exchangeId?: string;
    exchangeStatus?: string;
    exchanges?: Array<{ id: string; status: string; amountInr: number; createdAt: string }>;
    canSend?: boolean;
    messages?: ChatMessage[];
    error?: string;
  };
  if (!res.ok || !data.conversationId) {
    throw new Error(data.error || 'Failed to load messages.');
  }
  return {
    conversationId: data.conversationId,
    exchangeId: data.exchangeId ?? '',
    exchangeStatus: data.exchangeStatus ?? '',
    exchanges: data.exchanges ?? [],
    canSend: Boolean(data.canSend),
    messages: data.messages ?? [],
  };
}

export async function sendConversationMessage(
  conversationId: string,
  content: string
): Promise<ChatMessage> {
  const res = await fetch(
    apiUrl(`/api/chats/conversations/${encodeURIComponent(conversationId)}/messages`),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ content }),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    message?: ChatMessage;
    error?: string;
  };
  if (!res.ok || !data.message) {
    throw new Error(data.error || 'Failed to send message.');
  }
  return data.message;
}
