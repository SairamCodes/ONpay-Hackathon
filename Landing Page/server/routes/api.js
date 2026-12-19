import { Router } from 'express';
import { checkDbHealth } from '../config/db.js';
import {
  getMe,
  logout,
  requestOtp,
  saveProfileUpi,
  verifyOtp,
} from '../controllers/authController.js';
import {
  getDashboardStats,
  getNearbyUsers,
  getNotifications,
  getOpportunities,
} from '../controllers/discoveryController.js';
import {
  getModeratorOverview,
  resolveDispute,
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
  listTransactions,
  markCashHandedOver,
  markUpiSent,
  raiseDispute,
} from '../controllers/transactionsController.js';
import { requireAuth, requireModerator } from '../middleware/auth.js';

export const apiRouter = Router();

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
apiRouter.post('/auth/request-otp', requestOtp);
apiRouter.post('/auth/verify-otp', verifyOtp);
apiRouter.post('/auth/logout', logout);

// Profile
apiRouter.post('/profile/upi', requireAuth, saveProfileUpi);

// Discovery & Stats
apiRouter.get('/nearby-users', getNearbyUsers);
apiRouter.get('/opportunities', getOpportunities);
apiRouter.get('/stats', getDashboardStats);
apiRouter.get('/notifications', requireAuth, getNotifications);

// Transaction Requests & Matching
apiRouter.get('/transaction-requests/mine', requireAuth, getMyRequests);
apiRouter.post('/transaction-requests', requireAuth, createRequest);
apiRouter.post('/transaction-requests/:id/cancel', requireAuth, cancelRequest);
apiRouter.get('/matches/suggestions', requireAuth, getMatchSuggestions);
apiRouter.post('/matches/accept', requireAuth, acceptMatch);

// Transactions State Machine
apiRouter.get('/transactions', requireAuth, listTransactions);
apiRouter.post('/transactions/:id/accept', requireAuth, acceptTransaction);
apiRouter.post('/transactions/:id/my-otp', requireAuth, generateMyOtp);
apiRouter.post('/transactions/:id/upi-sent', requireAuth, markUpiSent);
apiRouter.post('/transactions/:id/cash-handed-over', requireAuth, markCashHandedOver);
apiRouter.post('/transactions/:id/confirm', requireAuth, confirmCompletion);
apiRouter.post('/transactions/:id/cancel', requireAuth, cancelTransaction);
apiRouter.post('/transactions/:id/dispute', requireAuth, raiseDispute);

// Moderator
apiRouter.get('/moderator/overview', requireModerator, getModeratorOverview);
apiRouter.post('/disputes/:id/resolve', requireModerator, resolveDispute);
