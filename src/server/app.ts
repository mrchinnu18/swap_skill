import cors from 'cors';
import express, { type Request, type Response, type NextFunction } from 'express';
import { rateLimit } from 'express-rate-limit';
import { sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { ensureSeeded, resetDemoData } from '../db/seed.ts';
import {
  isDemoModeEnabled,
  requireFirebaseAuth,
  resolveActiveMember,
  type AuthRequest,
} from '../middleware/auth.ts';
import { BadRequestError, ForbiddenError, errorHandler } from './errors.ts';
import {
  createBookingSchema,
  createOfferSchema,
  createReviewSchema,
  offersQuerySchema,
  uuidSchema,
} from './validation.ts';
import {
  getAllMembersWithBalances,
  getMemberById,
  getMemberWallet,
  getMentorLeaderboard,
} from './services/wallet.service.ts';
import {
  createOffer,
  getMemberOffers,
  getOfferById,
  getOfferReviews,
  listOffers,
} from './services/offers.service.ts';
import {
  cancelBooking,
  completeBooking,
  createBooking,
  getLearnerBookings,
  getMentorBookings,
  submitReview,
} from './services/bookings.service.ts';

function asyncHandler(
  fn: (req: AuthRequest, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function parseUuidParam(value: string | string[] | undefined, label = 'ID'): string {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = uuidSchema.safeParse(raw);
  if (!parsed.success) {
    throw new BadRequestError(`Invalid ${label} format.`, 'INVALID_UUID');
  }
  return parsed.data;
}

export function createApiRouter() {
  const router = express.Router();

  const mutationLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env['NODE_ENV'] === 'test',
    message: {
      error: 'Too many requests. Please wait a moment and try again.',
      code: 'RATE_LIMITED',
    },
  });

  // Health Check
  router.get(
    '/health',
    asyncHandler(async (_req, res) => {
      try {
        await db.execute(sql`SELECT 1`);
        res.json({
          status: 'ok',
          database: 'connected',
          demoMode: isDemoModeEnabled(),
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        console.error('Health check DB connectivity failed:', error);
        res.status(503).json({
          status: 'degraded',
          database: 'disconnected',
          timestamp: new Date().toISOString(),
        });
      }
    }),
  );

  // Firebase Auth identity verification endpoint
  router.get(
    '/auth/me',
    requireFirebaseAuth,
    asyncHandler(async (req, res) => {
      res.json({
        uid: req.firebaseUser!.uid,
        email: req.firebaseUser!.email ?? null,
        name: req.firebaseUser!.name ?? null,
      });
    }),
  );

  // MEMBERS
  router.get(
    '/members',
    asyncHandler(async (_req, res) => {
      await ensureSeeded();
      const membersList = await getAllMembersWithBalances();
      res.json({
        members: membersList,
        demoMode: isDemoModeEnabled(),
      });
    }),
  );

  router.get(
    '/members/:id',
    asyncHandler(async (req, res) => {
      await ensureSeeded();
      const memberId = parseUuidParam(req.params['id'], 'member ID');
      const [member, wallet] = await Promise.all([
        getMemberById(memberId),
        getMemberWallet(memberId),
      ]);
      res.json({ member, wallet });
    }),
  );

  // LEADERBOARD (Bonus)
  router.get(
    '/leaderboard',
    asyncHandler(async (_req, res) => {
      await ensureSeeded();
      const leaderboard = await getMentorLeaderboard();
      res.json({ leaderboard });
    }),
  );

  // OFFERS
  router.get(
    '/offers',
    asyncHandler(async (req, res) => {
      await ensureSeeded();
      const query = offersQuerySchema.parse(req.query);
      const data = await listOffers(query);
      res.json(data);
    }),
  );

  router.get(
    '/offers/:id',
    asyncHandler(async (req, res) => {
      await ensureSeeded();
      const offerId = parseUuidParam(req.params['id'], 'offer ID');
      const offer = await getOfferById(offerId);
      res.json({ offer });
    }),
  );

  router.post(
    '/offers',
    mutationLimiter,
    resolveActiveMember,
    asyncHandler(async (req, res) => {
      const payload = createOfferSchema.parse(req.body);
      const offer = await createOffer(req.activeMember!.id, payload);
      res.status(201).json({
        offer,
        message: 'Skill offer published successfully!',
      });
    }),
  );

  router.get(
    '/members/:id/offers',
    asyncHandler(async (req, res) => {
      await ensureSeeded();
      const memberId = parseUuidParam(req.params['id'], 'member ID');
      const memberOffers = await getMemberOffers(memberId);
      res.json({ offers: memberOffers });
    }),
  );

  router.get(
    '/offers/:id/reviews',
    asyncHandler(async (req, res) => {
      await ensureSeeded();
      const offerId = parseUuidParam(req.params['id'], 'offer ID');
      const offerReviews = await getOfferReviews(offerId);
      res.json({ reviews: offerReviews });
    }),
  );

  // BOOKINGS
  router.post(
    '/bookings',
    mutationLimiter,
    resolveActiveMember,
    asyncHandler(async (req, res) => {
      const payload = createBookingSchema.parse(req.body);
      const booking = await createBooking(req.activeMember!.id, payload);
      res.status(201).json({
        booking,
        message: 'Booking confirmed successfully!',
      });
    }),
  );

  router.get(
    '/members/:id/bookings',
    asyncHandler(async (req, res) => {
      await ensureSeeded();
      const memberId = parseUuidParam(req.params['id'], 'member ID');
      const memberBookings = await getLearnerBookings(memberId);
      res.json({ bookings: memberBookings });
    }),
  );

  router.get(
    '/mentor/bookings',
    resolveActiveMember,
    asyncHandler(async (req, res) => {
      await ensureSeeded();
      const incomingBookings = await getMentorBookings(req.activeMember!.id);
      res.json({ bookings: incomingBookings });
    }),
  );

  router.post(
    '/bookings/:id/cancel',
    mutationLimiter,
    resolveActiveMember,
    asyncHandler(async (req, res) => {
      const bookingId = parseUuidParam(req.params['id'], 'booking ID');
      const result = await cancelBooking(bookingId, req.activeMember!.id);
      res.json(result);
    }),
  );

  router.post(
    '/bookings/:id/complete',
    mutationLimiter,
    resolveActiveMember,
    asyncHandler(async (req, res) => {
      const bookingId = parseUuidParam(req.params['id'], 'booking ID');
      const result = await completeBooking(bookingId, req.activeMember!.id);
      res.json(result);
    }),
  );

  router.post(
    '/bookings/:id/review',
    mutationLimiter,
    resolveActiveMember,
    asyncHandler(async (req, res) => {
      const bookingId = parseUuidParam(req.params['id'], 'booking ID');
      const payload = createReviewSchema.parse(req.body);
      const result = await submitReview(bookingId, req.activeMember!.id, payload);
      res.status(201).json(result);
    }),
  );

  // WALLET
  router.get(
    '/wallet/:memberId',
    asyncHandler(async (req, res) => {
      await ensureSeeded();
      const memberId = parseUuidParam(req.params['memberId'], 'member ID');
      const wallet = await getMemberWallet(memberId);
      res.json(wallet);
    }),
  );

  router.get(
    '/wallet/:memberId/transactions',
    asyncHandler(async (req, res) => {
      await ensureSeeded();
      const memberId = parseUuidParam(req.params['memberId'], 'member ID');
      const wallet = await getMemberWallet(memberId);
      res.json({
        memberId: wallet.memberId,
        currentBalance: wallet.currentBalance,
        transactions: wallet.transactions,
      });
    }),
  );

  // DEMO MANAGEMENT
  router.post(
    '/demo/reset',
    mutationLimiter,
    asyncHandler(async (_req, res) => {
      if (!isDemoModeEnabled()) {
        throw new ForbiddenError('Demo reset is disabled in production mode.');
      }
      const result = await resetDemoData();
      res.json({
        message: 'Demo data restored to initial state.',
        ...result,
      });
    }),
  );

  return router;
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = [
    process.env['CORS_ORIGIN'],
    process.env['APP_URL'],
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ].filter((origin): origin is string => Boolean(origin));

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow same-origin requests (no Origin header) and explicitly allowed origins
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        // In preview environments on run.app, allow same host origins
        if (origin.endsWith('.run.app')) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: false,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-member-id'],
    }),
  );

  app.use(express.json({ limit: '1mb' }));

  app.use('/api', createApiRouter());

  // 404 handler for unknown API routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
  });

  app.use(errorHandler);

  return app;
}
