import { Router } from 'express';
import { checkDbHealth } from '../config/db.js';
import { config } from '../config/env.js';
import {
  changeUserRole,
  getAuditLogs,
  getUserDetails,
  listUsers,
} from '../controllers/adminController.js';
import {
  adminLogin,
  getMe,
  getProfile,
  logout,
  requestOtp,
  revealOwnUpiId,
  saveProfileContact,
  saveProfileUpi,
  updateProfile,
  verifyOtp,
} from '../controllers/authController.js';
import {
  getConversationMessages,
  getOrCreateConversationForExchange,
  getOrCreateConversationForPeer,
  listConversations,
  markConversationRead,
  sendMessage,
} from '../controllers/chatController.js';
import {
  addStudentFollowup,
  addSupportTicketReply,
  adminListSupportTickets,
  adminUpdateSupportTicket,
  createSupportTicket,
  getMySupportTicketDetails,
  getMySupportTickets,
} from '../controllers/supportController.js';
import {
  getDashboardStats,
  getNearbyUsers,
  getNotifications,
  getOpportunities,
} from '../controllers/discoveryController.js';
import {
  blockUser,
  evaluateMisuse,
  getMisuseFlags,
  getModeratorOverview,
  removeListing,
  resolveDispute,
  reviewMisuseFlag,
} from '../controllers/moderatorController.js';
import {
  acceptMatch,
  cancelRequest,
  createRequest,
  getMatchSuggestions,
  getMyRequests,
} from '../controllers/requestsController.js';
import {
  acceptTransaction,
  cancelTransaction,
  confirmCompletion,
  generateMyOtp,
  getTransactionContact,
  listTransactions,
  markCashHandedOver,
  markUpiSent,
  raiseDispute,
} from '../controllers/transactionsController.js';
import {
  exportExchangesCsv,
  exportExchangesPdf,
  getAdminExchangeAnalytics,
  getStudentExchangeHistory,
} from '../controllers/analyticsController.js';
import {
  getExchangeRatings,
  getStudentTrustScore,
  submitExchangeRating,
} from '../controllers/ratingsController.js';
import {
  requireAdmin,
  requireAuth,
  requireNotBlocked,
} from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

export const apiRouter = Router();

const otpRequestLimiter = createRateLimiter({
  name: 'otp_request',
  windowMs: config.rateLimits.otpRequestWindowMs,
  maxRequests: config.rateLimits.otpRequestMax,
  keyGenerator: (req) => `ip:${req.ip || 'unknown'}:email:${String(req.body?.email ?? '').trim().toLowerCase()}`,
  message: 'Too many OTP requests.',
});

const otpVerifyLimiter = createRateLimiter({
  name: 'otp_verify',
  windowMs: config.rateLimits.otpVerifyWindowMs,
  maxRequests: config.rateLimits.otpVerifyMax,
  keyGenerator: (req) => `ip:${req.ip || 'unknown'}:email:${String(req.body?.email ?? '').trim().toLowerCase()}`,
  message: 'Too many verification attempts.',
});

const requestCreateLimiter = createRateLimiter({
  name: 'request_create',
  windowMs: config.rateLimits.requestCreateWindowMs,
  maxRequests: config.rateLimits.requestCreateMax,
  message: 'Too many cash requests created.',
});

const matchAcceptLimiter = createRateLimiter({
  name: 'match_accept',
  windowMs: config.rateLimits.matchAcceptWindowMs,
  maxRequests: config.rateLimits.matchAcceptMax,
  message: 'Too many match acceptance attempts.',
});

const disputeCreateLimiter = createRateLimiter({
  name: 'dispute_create',
  windowMs: config.rateLimits.disputeCreateWindowMs,
  maxRequests: config.rateLimits.disputeCreateMax,
  message: 'Too many disputes submitted.',
});

const moderatorActionLimiter = createRateLimiter({
  name: 'moderator_action',
  windowMs: config.rateLimits.moderatorActionWindowMs,
  maxRequests: config.rateLimits.moderatorActionMax,
  message: 'Too many moderator/admin actions.',
});

const adminLoginLimiter = createRateLimiter({
  name: 'admin_login',
  windowMs: config.rateLimits.otpVerifyWindowMs,
  maxRequests: 5,
  keyGenerator: (req) => `ip:${req.ip || 'unknown'}:email:${String(req.body?.email ?? '').trim().toLowerCase()}`,
  message: 'Too many administrator login attempts.',
});

const chatPeerOpenLimiter = createRateLimiter({
  name: 'chat_peer_open',
  windowMs: config.rateLimits.chatPeerOpenWindowMs,
  maxRequests: config.rateLimits.chatPeerOpenMax,
  message: 'Too many chat requests.',
});

const chatMessageLimiter = createRateLimiter({
  name: 'chat_message_send',
  windowMs: config.rateLimits.chatMessageWindowMs,
  maxRequests: config.rateLimits.chatMessageMax,
  message: 'Too many messages sent.',
});

// Health check
apiRouter.get('/health', async (_req, res) => {
  try {
    const dbOk = await checkDbHealth();
    return res.json({
      ok: dbOk,
      status: dbOk ? 'healthy' : 'degraded',
      db: dbOk ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(503).json({
      ok: false,
      status: 'unhealthy',
      db: 'error',
      error: err instanceof Error ? err.message : 'Database check failed',
      timestamp: new Date().toISOString(),
    });
  }
});

// Authentication
apiRouter.get('/auth/me', getMe);
apiRouter.post('/auth/request-otp', otpRequestLimiter, requestOtp);
apiRouter.post('/auth/verify-otp', otpVerifyLimiter, verifyOtp);
apiRouter.post('/auth/admin-login', adminLoginLimiter, adminLogin);
apiRouter.post('/admin/auth/login', adminLoginLimiter, adminLogin);
apiRouter.post('/auth/logout', logout);

// Profile
apiRouter.get('/profile', requireAuth, getProfile);
apiRouter.patch('/profile', requireAuth, updateProfile);
apiRouter.get('/profile/reveal-upi', requireAuth, revealOwnUpiId);
apiRouter.post('/profile/upi', requireAuth, saveProfileUpi);
apiRouter.post('/profile/contact', requireAuth, saveProfileContact);

// Real-Time Exchange Chat
apiRouter.get('/chats/conversations', requireAuth, listConversations);
apiRouter.post('/chats/conversations/for-exchange/:exchangeId', requireAuth, getOrCreateConversationForExchange);
apiRouter.post('/chats/conversations/for-peer/:peerUserId', requireNotBlocked, chatPeerOpenLimiter, getOrCreateConversationForPeer);
apiRouter.get('/chats/conversations/:id/messages', requireAuth, getConversationMessages);
apiRouter.post('/chats/conversations/:id/messages', requireNotBlocked, chatMessageLimiter, sendMessage);
apiRouter.post('/chats/conversations/:id/read', requireAuth, markConversationRead);

// Discovery & Stats (contact details masked)
apiRouter.get('/nearby-users', getNearbyUsers);
apiRouter.get('/opportunities', getOpportunities);
apiRouter.get('/stats', getDashboardStats);
apiRouter.get('/notifications', requireAuth, getNotifications);

// Transaction Requests & Matching
apiRouter.get('/transaction-requests/mine', requireAuth, getMyRequests);
apiRouter.post('/transaction-requests', requireNotBlocked, requestCreateLimiter, createRequest);
apiRouter.post('/transaction-requests/:id/cancel', requireAuth, cancelRequest);
apiRouter.get('/matches/suggestions', requireAuth, getMatchSuggestions);
apiRouter.post('/matches/accept', requireNotBlocked, matchAcceptLimiter, acceptMatch);

// Transactions State Machine & Contact Privacy
apiRouter.get('/transactions', requireAuth, listTransactions);
apiRouter.get('/transactions/:id/contact', requireAuth, getTransactionContact);
apiRouter.post('/transactions/:id/accept', requireAuth, acceptTransaction);
apiRouter.post('/transactions/:id/my-otp', requireAuth, generateMyOtp);
apiRouter.post('/transactions/:id/upi-sent', requireAuth, markUpiSent);
apiRouter.post('/transactions/:id/cash-handed-over', requireAuth, markCashHandedOver);
apiRouter.post('/transactions/:id/confirm', requireAuth, confirmCompletion);
apiRouter.post('/transactions/:id/cancel', requireAuth, cancelTransaction);
apiRouter.post('/transactions/:id/dispute', requireAuth, disputeCreateLimiter, raiseDispute);

// Student Support & Issue Reporting
apiRouter.get('/support/tickets/mine', requireAuth, getMySupportTickets);
apiRouter.get('/support/tickets/:id', requireAuth, getMySupportTicketDetails);
apiRouter.post('/support/tickets', requireNotBlocked, disputeCreateLimiter, createSupportTicket);
apiRouter.post('/support/tickets/:id/replies', requireAuth, addSupportTicketReply);
apiRouter.post('/support/tickets/:id/followup', requireAuth, addStudentFollowup);

// Admin-Only Operations (all moderation, user management, support & audit)
apiRouter.get('/moderator/overview', requireAdmin, getModeratorOverview);
apiRouter.get('/moderator/misuse-flags', requireAdmin, getMisuseFlags);
apiRouter.post('/moderator/misuse-flags/evaluate', requireAdmin, moderatorActionLimiter, evaluateMisuse);
apiRouter.post('/moderator/misuse-flags/:id/review', requireAdmin, moderatorActionLimiter, reviewMisuseFlag);
apiRouter.post('/moderator/users/:id/block', requireAdmin, moderatorActionLimiter, blockUser);
apiRouter.post('/moderator/listings/:id/remove', requireAdmin, moderatorActionLimiter, removeListing);
apiRouter.post('/disputes/:id/resolve', requireAdmin, moderatorActionLimiter, resolveDispute);

apiRouter.get('/admin/users', requireAdmin, listUsers);
apiRouter.get('/admin/users/:id/details', requireAdmin, getUserDetails);
apiRouter.post('/admin/users/:id/role', requireAdmin, moderatorActionLimiter, changeUserRole);
apiRouter.get('/admin/audit-logs', requireAdmin, getAuditLogs);
apiRouter.get('/admin/support-tickets', requireAdmin, adminListSupportTickets);
apiRouter.post('/admin/support-tickets/:id/respond', requireAdmin, moderatorActionLimiter, adminUpdateSupportTicket);

// R3: Exchange Ratings, Trust Scores, Student History, Admin Analytics & Exports
apiRouter.post('/exchanges/:id/ratings', requireAuth, submitExchangeRating);
apiRouter.get('/exchanges/:id/ratings', requireAuth, getExchangeRatings);
apiRouter.get('/students/me/exchange-history', requireAuth, getStudentExchangeHistory);
apiRouter.get('/students/:id/trust-score', requireAuth, getStudentTrustScore);

apiRouter.get('/admin/analytics/exchanges', requireAdmin, getAdminExchangeAnalytics);
apiRouter.get('/admin/exports/exchanges.csv', requireAdmin, exportExchangesCsv);
apiRouter.get('/admin/exports/exchanges.pdf', requireAdmin, exportExchangesPdf);
