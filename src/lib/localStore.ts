import {
  DEMO_MEMBER_AVATARS,
  FULL_REFUND_WINDOW_HOURS,
  MAX_ACTIVE_BOOKINGS,
  SKILL_CATEGORIES,
  SKILL_LEVELS,
  STARTING_CREDITS,
  type BookingStatus,
  type SessionDuration,
  type SkillCategory,
  type SkillLevel,
  type TransactionType,
} from '../shared/constants.ts';
import type {
  LeaderboardEntryDTO,
  LearnerBookingDTO,
  MemberDTO,
  MemberOfferDTO,
  MentorBookingDTO,
  OfferCardDTO,
  OfferDetailDTO,
  WalletDTO,
} from './api.ts';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Array<{ path: string; message: string }>;

  constructor(
    message: string,
    status: number,
    code = 'API_ERROR',
    details?: Array<{ path: string; message: string }>,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const STORAGE_KEY = 'skillswap_data_v1';

interface StoredMember {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  bio: string | null;
  startingCredits: number;
  isActive: boolean;
  createdAt: string;
}

interface StoredOffer {
  id: string;
  mentorId: string;
  title: string;
  description: string;
  category: SkillCategory;
  level: SkillLevel;
  durationMinutes: SessionDuration;
  creditCost: number;
  seedRatingSum: number;
  seedRatingCount: number;
  averageRating: number;
  ratingCount: number;
  createdAt: string;
  updatedAt: string;
}

interface StoredSlot {
  id: string;
  offerId: string;
  startTime: string;
  isBooked: boolean;
  createdAt: string;
}

interface StoredBooking {
  id: string;
  bookingCode: string;
  offerId: string;
  slotId: string;
  learnerId: string;
  mentorId: string;
  creditCost: number;
  status: BookingStatus;
  bookedAt: string;
  completedAt: string | null;
  cancelledAt: string | null;
  refundAmount: number;
}

interface StoredTransaction {
  id: string;
  memberId: string;
  bookingId: string | null;
  transactionType: TransactionType;
  amount: number;
  description: string;
  idempotencyKey: string;
  createdAt: string;
}

interface StoredReview {
  id: string;
  bookingId: string;
  offerId: string;
  learnerId: string;
  mentorId: string;
  rating: number;
  comment: string | null;
  createdAt: string;
}

export interface SkillSwapDatabase {
  version: number;
  members: StoredMember[];
  offers: StoredOffer[];
  slots: StoredSlot[];
  bookings: StoredBooking[];
  transactions: StoredTransaction[];
  reviews: StoredReview[];
}

// Fallback in-memory storage for non-browser / restricted environments
let memoryFallback: string | null = null;

function readRawStorage(): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(STORAGE_KEY);
    }
  } catch {
    // Fall back to in-memory storage if localStorage is blocked
  }
  return memoryFallback;
}

function writeRawStorage(serialized: string): void {
  memoryFallback = serialized;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, serialized);
    }
  } catch {
    // Ignore quota/private-mode storage exceptions
  }
}

function removeRawStorage(): void {
  memoryFallback = null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage exceptions
  }
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function generateBookingCode(): string {
  const chars = '0123456789ABCDEF';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SS-${new Date().getUTCFullYear()}-${suffix}`;
}

interface SeedMemberSpec {
  id: string;
  key: 'aarav' | 'priya' | 'rohan' | 'ananya' | 'kabir';
  name: string;
  email: string;
  bio: string;
}

interface SeedSlotSpec {
  offsetMinutes: number;
  isBooked?: boolean;
  prebookKey?: 'past_ready_to_complete';
}

interface SeedOfferSpec {
  id: string;
  mentorKey: SeedMemberSpec['key'];
  title: string;
  description: string;
  category: SkillCategory;
  level: SkillLevel;
  durationMinutes: SessionDuration;
  creditCost: number;
  seedRatingCount: number;
  seedRatingSum: number;
  slots: SeedSlotSpec[];
}

const SEED_MEMBERS: SeedMemberSpec[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    key: 'aarav',
    name: 'Aarav Sharma',
    email: 'aarav.sharma@skillswap.edu',
    bio: 'Final-year Computer Science student specializing in TypeScript, relational systems, and backend architecture.',
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    key: 'priya',
    name: 'Priya Nair',
    email: 'priya.nair@skillswap.edu',
    bio: 'Product designer and visual communication mentor focused on design systems, typography, and crisp storytelling.',
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    key: 'rohan',
    name: 'Rohan Verma',
    email: 'rohan.verma@skillswap.edu',
    bio: 'Acoustic guitarist, Ableton producer, and data science enthusiast who loves breaking down complex topics simply.',
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    key: 'ananya',
    name: 'Ananya Iyer',
    email: 'ananya.iyer@skillswap.edu',
    bio: 'Applied mathematics researcher, JLPT N2 Japanese speaker, and academic writing coach.',
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    key: 'kabir',
    name: 'Kabir Das',
    email: 'kabir.das@skillswap.edu',
    bio: 'Student founder, product strategist, and certified bodyweight mobility coach.',
  },
];

const SEED_OFFERS: SeedOfferSpec[] = [
  // Aarav Sharma
  {
    id: '22222222-2222-4222-8222-222222222201',
    mentorKey: 'aarav',
    title: 'Full-Stack TypeScript & API Design Fundamentals',
    description:
      'Hands-on walkthrough of strict TypeScript modeling, clean state architecture, and resilient REST API patterns.',
    category: 'Programming',
    level: 'Beginner',
    durationMinutes: 60,
    creditCost: 3,
    seedRatingCount: 8,
    seedRatingSum: 39, // 4.88 -> 4.9
    slots: [
      { offsetMinutes: 45 }, // < 1 hour away (tests 50% rounded-down refund: 3 -> 1)
      { offsetMinutes: 6 * 60 }, // > 5 hours away (tests 100% refund)
      { offsetMinutes: 26 * 60 },
      { offsetMinutes: 52 * 60 },
      { offsetMinutes: 100 * 60 },
    ],
  },
  {
    id: '22222222-2222-4222-8222-222222222202',
    mentorKey: 'aarav',
    title: 'System Design & Scalable Microservices',
    description:
      'Deep dive into load balancing, idempotency keys, caching strategies, and concurrency control for high-traffic applications.',
    category: 'Programming',
    level: 'Advanced',
    durationMinutes: 60,
    creditCost: 5,
    seedRatingCount: 6,
    seedRatingSum: 29, // 4.83 -> 4.8
    slots: [
      // Fully Booked offer: 0 open slots
      { offsetMinutes: 12 * 60, isBooked: true },
      { offsetMinutes: 36 * 60, isBooked: true },
    ],
  },
  {
    id: '22222222-2222-4222-8222-222222222203',
    mentorKey: 'aarav',
    title: 'Technical Interview & DSA Whiteboard Practice',
    description:
      'Focused 30-minute mock coding round covering graphs, dynamic programming, and clear verbal problem decomposition.',
    category: 'Academics',
    level: 'Intermediate',
    durationMinutes: 30,
    creditCost: 2,
    seedRatingCount: 4,
    seedRatingSum: 19, // 4.75 -> 4.8
    slots: [
      { offsetMinutes: -45, isBooked: true, prebookKey: 'past_ready_to_complete' }, // Pre-booked by Priya, start time passed -> ready for Aarav to Mark Completed!
      { offsetMinutes: 7 * 60 },
      { offsetMinutes: 30 * 60 },
      { offsetMinutes: 76 * 60 },
      { offsetMinutes: 124 * 60 },
    ],
  },

  // Priya Nair
  {
    id: '22222222-2222-4222-8222-222222222204',
    mentorKey: 'priya',
    title: 'Figma Design Systems & Component Architecture',
    description:
      'Build reusable Figma variables, auto-layout tokens, and accessible UI component libraries that hand off seamlessly to engineers.',
    category: 'Design',
    level: 'Intermediate',
    durationMinutes: 60,
    creditCost: 4,
    seedRatingCount: 9,
    seedRatingSum: 44, // 4.89 -> 4.9
    slots: [
      { offsetMinutes: 50 }, // < 1 hour away (50% refund: 4 -> 2)
      { offsetMinutes: 6 * 60 }, // > 5 hours away (100% refund)
      { offsetMinutes: 28 * 60 },
      { offsetMinutes: 54 * 60 },
      { offsetMinutes: 102 * 60 },
    ],
  },
  {
    id: '22222222-2222-4222-8222-222222222205',
    mentorKey: 'priya',
    title: 'UI Typography & Visual Hierarchy Clinic',
    description:
      'Bring your landing page or dashboard for a live critique on type pairing, spacing rhythm, contrast ratios, and layout clarity.',
    category: 'Design',
    level: 'Beginner',
    durationMinutes: 30,
    creditCost: 2,
    seedRatingCount: 5,
    seedRatingSum: 23, // 4.60 -> 4.6
    slots: [
      { offsetMinutes: 8 * 60 },
      { offsetMinutes: 32 * 60 },
      { offsetMinutes: 78 * 60 },
      { offsetMinutes: 126 * 60 },
    ],
  },
  {
    id: '22222222-2222-4222-8222-222222222206',
    mentorKey: 'priya',
    title: 'Public Speaking & Pitch Deck Storytelling',
    description:
      'Structure compelling 5-minute project demos and startup pitches with clear narrative arcs, pacing, and confident stage presence.',
    category: 'Communication',
    level: 'Intermediate',
    durationMinutes: 30,
    creditCost: 3,
    seedRatingCount: 0,
    seedRatingSum: 0,
    slots: [
      { offsetMinutes: 11 * 60 },
      { offsetMinutes: 38 * 60 },
      { offsetMinutes: 84 * 60 },
      { offsetMinutes: 118 * 60 },
    ],
  },

  // Rohan Verma
  {
    id: '22222222-2222-4222-8222-222222222207',
    mentorKey: 'rohan',
    title: 'Acoustic Guitar Fingerstyle Essentials',
    description:
      'Master clean alternating thumb basslines, chord melody transitions, and relaxed fretting technique for beginner acoustic players.',
    category: 'Music',
    level: 'Beginner',
    durationMinutes: 30,
    creditCost: 1,
    seedRatingCount: 7,
    seedRatingSum: 34, // 4.86 -> 4.9
    slots: [
      { offsetMinutes: 40 }, // < 1 hour away
      { offsetMinutes: 6 * 60 },
      { offsetMinutes: 25 * 60 },
      { offsetMinutes: 50 * 60 },
      { offsetMinutes: 98 * 60 },
    ],
  },
  {
    id: '22222222-2222-4222-8222-222222222208',
    mentorKey: 'rohan',
    title: 'Modern Music Production & Mixing in Ableton',
    description:
      'Arrangement workflow, EQ carving, bus compression, and vocal clarity techniques for polished independent tracks.',
    category: 'Music',
    level: 'Advanced',
    durationMinutes: 60,
    creditCost: 4,
    seedRatingCount: 3,
    seedRatingSum: 13, // 4.33 -> 4.3
    slots: [
      { offsetMinutes: 7 * 60 },
      { offsetMinutes: 31 * 60 },
      { offsetMinutes: 75 * 60 },
      { offsetMinutes: 122 * 60 },
    ],
  },
  {
    id: '22222222-2222-4222-8222-222222222209',
    mentorKey: 'rohan',
    title: 'Python Data Analysis & Pandas Workshop',
    description:
      'Clean real-world CSV datasets, write vectorized transformations, and generate clear exploratory summaries using Python and Pandas.',
    category: 'Programming',
    level: 'Beginner',
    durationMinutes: 60,
    creditCost: 3,
    seedRatingCount: 5,
    seedRatingSum: 24, // 4.80 -> 4.8
    slots: [
      { offsetMinutes: -30 }, // Past unbooked slot (demonstrates past-slot rejection)
      { offsetMinutes: 10 * 60 },
      { offsetMinutes: 35 * 60 },
      { offsetMinutes: 82 * 60 },
      { offsetMinutes: 130 * 60 },
    ],
  },

  // Ananya Iyer
  {
    id: '22222222-2222-4222-8222-222222222210',
    mentorKey: 'ananya',
    title: 'Conversational Japanese for Beginners (JLPT N5)',
    description:
      'Practice natural greetings, travel phrases, polite verb forms, and pronunciation drills in an encouraging one-on-one session.',
    category: 'Languages',
    level: 'Beginner',
    durationMinutes: 60,
    creditCost: 3,
    seedRatingCount: 4,
    seedRatingSum: 20, // 5.00
    slots: [
      { offsetMinutes: 45 }, // < 1 hour away (50% refund: 3 -> 1)
      { offsetMinutes: 6 * 60 }, // > 5 hours away (100% refund)
      { offsetMinutes: 27 * 60 },
      { offsetMinutes: 53 * 60 },
      { offsetMinutes: 104 * 60 },
    ],
  },
  {
    id: '22222222-2222-4222-8222-222222222211',
    mentorKey: 'ananya',
    title: 'Linear Algebra & Probability Problem Solving',
    description:
      'Build intuition for eigenvalues, matrix decompositions, Bayes theorem, and random variables tailored for ML and engineering exams.',
    category: 'Academics',
    level: 'Advanced',
    durationMinutes: 60,
    creditCost: 4,
    seedRatingCount: 6,
    seedRatingSum: 28, // 4.67 -> 4.7
    slots: [
      { offsetMinutes: 9 * 60 },
      { offsetMinutes: 33 * 60 },
      { offsetMinutes: 79 * 60 },
      { offsetMinutes: 128 * 60 },
    ],
  },
  {
    id: '22222222-2222-4222-8222-222222222212',
    mentorKey: 'ananya',
    title: 'Executive Writing & Academic Paper Editing',
    description:
      'Tighten structure, sharpen arguments, and eliminate filler in capstone reports, research abstracts, and statement-of-purpose essays.',
    category: 'Communication',
    level: 'Advanced',
    durationMinutes: 30,
    creditCost: 2,
    seedRatingCount: 0,
    seedRatingSum: 0,
    slots: [
      { offsetMinutes: 13 * 60 },
      { offsetMinutes: 39 * 60 },
      { offsetMinutes: 86 * 60 },
      { offsetMinutes: 134 * 60 },
    ],
  },

  // Kabir Das
  {
    id: '22222222-2222-4222-8222-222222222213',
    mentorKey: 'kabir',
    title: 'Startup Financial Modeling & Unit Economics',
    description:
      'Build a clean 24-month SaaS runway model covering CAC, LTV, gross margin, and scenario sensitivity in spreadsheets.',
    category: 'Business',
    level: 'Intermediate',
    durationMinutes: 60,
    creditCost: 5,
    seedRatingCount: 4,
    seedRatingSum: 18, // 4.50 -> 4.5
    slots: [
      { offsetMinutes: 50 }, // < 1 hour away (50% refund: 5 -> 2)
      { offsetMinutes: 6 * 60 }, // > 5 hours away (100% refund)
      { offsetMinutes: 29 * 60 },
      { offsetMinutes: 55 * 60 },
      { offsetMinutes: 106 * 60 },
    ],
  },
  {
    id: '22222222-2222-4222-8222-222222222214',
    mentorKey: 'kabir',
    title: 'Mobility, Posture & Bodyweight Strength Coaching',
    description:
      'Desk-worker shoulder and hip mobility sequence paired with scalable push, pull, and core progressions requiring zero equipment.',
    category: 'Fitness',
    level: 'Beginner',
    durationMinutes: 30,
    creditCost: 1,
    seedRatingCount: 11,
    seedRatingSum: 54, // 4.91 -> 4.9
    slots: [
      { offsetMinutes: 8 * 60 },
      { offsetMinutes: 34 * 60 },
      { offsetMinutes: 80 * 60 },
      { offsetMinutes: 120 * 60 },
    ],
  },
  {
    id: '22222222-2222-4222-8222-222222222215',
    mentorKey: 'kabir',
    title: 'Product Strategy & User Discovery Interviews',
    description:
      'Learn how to design unbiased customer interviews, synthesize pain points, and prioritize high-leverage roadmap bets.',
    category: 'Business',
    level: 'Advanced',
    durationMinutes: 60,
    creditCost: 4,
    seedRatingCount: 0,
    seedRatingSum: 0,
    slots: [
      { offsetMinutes: 11 * 60 },
      { offsetMinutes: 37 * 60 },
      { offsetMinutes: 85 * 60 },
      { offsetMinutes: 132 * 60 },
    ],
  },
];

function buildSeedDatabase(): SkillSwapDatabase {
  const nowMs = Date.now();
  const createdAt = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();

  const membersList: StoredMember[] = SEED_MEMBERS.map((m, idx) => ({
    id: m.id,
    name: m.name,
    email: m.email,
    avatarUrl: DEMO_MEMBER_AVATARS[m.email] ?? null,
    bio: m.bio,
    startingCredits: STARTING_CREDITS,
    isActive: true,
    createdAt: new Date(nowMs - (5 - idx) * 60 * 60 * 1000).toISOString(),
  }));

  const memberIdByKey = new Map<SeedMemberSpec['key'], string>(
    SEED_MEMBERS.map((m) => [m.key, m.id]),
  );

  const offersList: StoredOffer[] = [];
  const slotsList: StoredSlot[] = [];
  const bookingsList: StoredBooking[] = [];
  const transactionsList: StoredTransaction[] = [];

  for (const offerSpec of SEED_OFFERS) {
    const mentorId = memberIdByKey.get(offerSpec.mentorKey)!;
    const avg =
      offerSpec.seedRatingCount > 0
        ? Number((offerSpec.seedRatingSum / offerSpec.seedRatingCount).toFixed(2))
        : 0;

    offersList.push({
      id: offerSpec.id,
      mentorId,
      title: offerSpec.title,
      description: offerSpec.description,
      category: offerSpec.category,
      level: offerSpec.level,
      durationMinutes: offerSpec.durationMinutes,
      creditCost: offerSpec.creditCost,
      seedRatingSum: offerSpec.seedRatingSum,
      seedRatingCount: offerSpec.seedRatingCount,
      averageRating: avg,
      ratingCount: offerSpec.seedRatingCount,
      createdAt,
      updatedAt: createdAt,
    });

    for (let i = 0; i < offerSpec.slots.length; i++) {
      const slotSpec = offerSpec.slots[i];
      const slotId = generateId();
      const slotStartIso = new Date(
        nowMs + slotSpec.offsetMinutes * 60 * 1000,
      ).toISOString();

      slotsList.push({
        id: slotId,
        offerId: offerSpec.id,
        startTime: slotStartIso,
        isBooked: Boolean(slotSpec.isBooked),
        createdAt,
      });

      // Seed 1 pre-booked past-start session so Aarav (mentor) can immediately test Mark Completed!
      if (slotSpec.prebookKey === 'past_ready_to_complete') {
        const priyaId = memberIdByKey.get('priya')!;
        const bookingId = '33333333-3333-4333-8333-333333333301';
        const bookingCode = `SS-${new Date(nowMs).getUTCFullYear()}-DEMO01`;
        const bookedAtIso = new Date(nowMs - 4 * 60 * 60 * 1000).toISOString();

        bookingsList.push({
          id: bookingId,
          bookingCode,
          offerId: offerSpec.id,
          slotId,
          learnerId: priyaId,
          mentorId,
          creditCost: offerSpec.creditCost,
          status: 'Booked',
          bookedAt: bookedAtIso,
          completedAt: null,
          cancelledAt: null,
          refundAmount: 0,
        });

        // Matching ledger entry so Priya's 10 + (-2) === 8 holds mathematically!
        transactionsList.push({
          id: '44444444-4444-4444-8444-444444444401',
          memberId: priyaId,
          bookingId,
          transactionType: 'Booking Deduction',
          amount: -offerSpec.creditCost,
          description: `Booked "${offerSpec.title}" (${bookingCode})`,
          idempotencyKey: `booking:${bookingId}:deduction`,
          createdAt: bookedAtIso,
        });
      }
    }
  }

  return {
    version: 1,
    members: membersList,
    offers: offersList,
    slots: slotsList,
    bookings: bookingsList,
    transactions: transactionsList,
    reviews: [],
  };
}

function loadDb(): SkillSwapDatabase {
  const raw = readRawStorage();
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as SkillSwapDatabase;
      if (
        parsed &&
        Array.isArray(parsed.members) &&
        parsed.members.length > 0 &&
        Array.isArray(parsed.offers) &&
        Array.isArray(parsed.slots) &&
        Array.isArray(parsed.bookings) &&
        Array.isArray(parsed.transactions) &&
        Array.isArray(parsed.reviews)
      ) {
        return parsed;
      }
    } catch {
      // Corrupted JSON -> re-seed cleanly
    }
  }

  const seeded = buildSeedDatabase();
  saveDb(seeded);
  return seeded;
}

function saveDb(state: SkillSwapDatabase): void {
  writeRawStorage(JSON.stringify(state));
}

function computeMemberBalance(state: SkillSwapDatabase, memberId: string): number {
  const member = state.members.find((m) => m.id === memberId);
  const starting = member?.startingCredits ?? STARTING_CREDITS;
  const ledgerSum = state.transactions
    .filter((tx) => tx.memberId === memberId)
    .reduce((acc, tx) => acc + tx.amount, 0);
  return starting + ledgerSum;
}

function requireMember(state: SkillSwapDatabase, memberId: string): StoredMember {
  const member = state.members.find((m) => m.id === memberId && m.isActive);
  if (!member) {
    throw new ApiError('Active member account not found.', 404, 'MEMBER_NOT_FOUND');
  }
  return member;
}

export const localStore = {
  resetDemo(): {
    message: string;
    membersCount: number;
    offersCount: number;
    slotsCount: number;
  } {
    removeRawStorage();
    const seeded = buildSeedDatabase();
    saveDb(seeded);
    return {
      message: 'Demo data restored to initial state.',
      membersCount: seeded.members.length,
      offersCount: seeded.offers.length,
      slotsCount: seeded.slots.length,
    };
  },

  getMembers(): { members: MemberDTO[]; demoMode: boolean } {
    const state = loadDb();
    const members: MemberDTO[] = state.members
      .filter((m) => m.isActive)
      .map((m) => ({
        ...m,
        currentBalance: computeMemberBalance(state, m.id),
        activeBookingsCount: state.bookings.filter(
          (b) => b.learnerId === m.id && b.status === 'Booked',
        ).length,
      }));
    return { members, demoMode: true };
  },

  getOffers(params: {
    search?: string;
    category?: string;
    level?: string;
    sort?: string;
  }): {
    items: OfferCardDTO[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  } {
    const state = loadDb();
    const nowMs = Date.now();
    const searchLower = (params.search ?? '').trim().toLowerCase();
    const category = params.category && params.category !== 'All' ? params.category : null;
    const level = params.level && params.level !== 'All' ? params.level : null;
    const sort = params.sort || 'rating_desc';

    const memberMap = new Map(state.members.map((m) => [m.id, m]));

    let items: OfferCardDTO[] = state.offers
      .map((offer): OfferCardDTO | null => {
        const mentor = memberMap.get(offer.mentorId);
        if (!mentor) return null;

        const offerSlots = state.slots
          .filter((s) => s.offerId === offer.id)
          .sort(
            (a, b) =>
              new Date(a.startTime).getTime() - new Date(b.startTime).getTime(),
          );

        const openFutureSlots = offerSlots.filter(
          (s) => !s.isBooked && new Date(s.startTime).getTime() > nowMs,
        );

        return {
          id: offer.id,
          mentorId: offer.mentorId,
          mentorName: mentor.name,
          mentorEmail: mentor.email,
          mentorAvatarUrl: mentor.avatarUrl,
          title: offer.title,
          description: offer.description,
          category: offer.category,
          level: offer.level,
          durationMinutes: offer.durationMinutes,
          creditCost: offer.creditCost,
          averageRating: offer.averageRating,
          ratingCount: offer.ratingCount,
          availableSlotsCount: openFutureSlots.length,
          totalSlotsCount: offerSlots.length,
          nextAvailableSlot: openFutureSlots[0]?.startTime ?? null,
          isFullyBooked: openFutureSlots.length === 0,
          createdAt: offer.createdAt,
        } satisfies OfferCardDTO;
      })
      .filter((item): item is OfferCardDTO => item !== null);

    if (category) {
      items = items.filter((item) => item.category === category);
    }
    if (level) {
      items = items.filter((item) => item.level === level);
    }
    if (searchLower.length > 0) {
      items = items.filter(
        (item) =>
          item.title.toLowerCase().includes(searchLower) ||
          item.mentorName.toLowerCase().includes(searchLower),
      );
    }

    items.sort((a, b) => {
      if (sort === 'cost_asc') {
        return (
          a.creditCost - b.creditCost ||
          b.averageRating - a.averageRating ||
          a.title.localeCompare(b.title)
        );
      }
      if (sort === 'cost_desc') {
        return (
          b.creditCost - a.creditCost ||
          b.averageRating - a.averageRating ||
          a.title.localeCompare(b.title)
        );
      }
      if (sort === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      return (
        b.averageRating - a.averageRating ||
        b.ratingCount - a.ratingCount ||
        a.creditCost - b.creditCost
      );
    });

    return {
      items,
      pagination: {
        page: 1,
        limit: items.length || 50,
        total: items.length,
        totalPages: 1,
      },
    };
  },

  getOfferById(offerId: string): { offer: OfferDetailDTO } {
    const state = loadDb();
    const offer = state.offers.find((o) => o.id === offerId);
    if (!offer) {
      throw new ApiError('Skill offer not found.', 404, 'NOT_FOUND');
    }
    const mentor = state.members.find((m) => m.id === offer.mentorId);
    if (!mentor) {
      throw new ApiError('Mentor account not found.', 404, 'NOT_FOUND');
    }

    const nowMs = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const memberMap = new Map(state.members.map((m) => [m.id, m]));

    const mappedSlots = state.slots
      .filter((s) => s.offerId === offer.id)
      .sort(
        (a, b) =>
          new Date(a.startTime).getTime() - new Date(b.startTime).getTime(),
      )
      .filter((s) => new Date(s.startTime).getTime() <= nowMs + sevenDaysMs + 60_000)
      .map((s) => {
        const startMs = new Date(s.startTime).getTime();
        const isPast = startMs <= nowMs;
        return {
          id: s.id,
          offerId: s.offerId,
          startTime: s.startTime,
          endTime: new Date(startMs + offer.durationMinutes * 60_000).toISOString(),
          isBooked: s.isBooked,
          isPast,
          isAvailable: !s.isBooked && !isPast,
          minutesUntilStart: Math.round((startMs - nowMs) / 60_000),
        };
      });

    const offerReviews = state.reviews
      .filter((r) => r.offerId === offer.id)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .map((r) => {
        const learner = memberMap.get(r.learnerId);
        return {
          id: r.id,
          bookingId: r.bookingId,
          rating: r.rating,
          comment: r.comment,
          learnerName: learner?.name ?? 'Member',
          learnerAvatarUrl: learner?.avatarUrl ?? null,
          createdAt: r.createdAt,
        };
      });

    const availableSlotsCount = mappedSlots.filter((s) => s.isAvailable).length;

    return {
      offer: {
        id: offer.id,
        mentorId: offer.mentorId,
        mentorName: mentor.name,
        mentorEmail: mentor.email,
        mentorAvatarUrl: mentor.avatarUrl,
        mentorBio: mentor.bio,
        title: offer.title,
        description: offer.description,
        category: offer.category,
        level: offer.level,
        durationMinutes: offer.durationMinutes,
        creditCost: offer.creditCost,
        averageRating: offer.averageRating,
        ratingCount: offer.ratingCount,
        availableSlotsCount,
        isFullyBooked: availableSlotsCount === 0,
        createdAt: offer.createdAt,
        slots: mappedSlots,
        reviews: offerReviews,
      },
    };
  },

  getMemberOffers(memberId: string): { offers: MemberOfferDTO[] } {
    const state = loadDb();
    const nowMs = Date.now();
    const memberOffers = state.offers
      .filter((o) => o.mentorId === memberId)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );

    return {
      offers: memberOffers.map((o) => {
        const offerSlots = state.slots
          .filter((s) => s.offerId === o.id)
          .sort(
            (a, b) =>
              new Date(a.startTime).getTime() - new Date(b.startTime).getTime(),
          )
          .map((s) => ({
            id: s.id,
            startTime: s.startTime,
            isBooked: s.isBooked,
            isPast: new Date(s.startTime).getTime() <= nowMs,
          }));

        const availableCount = offerSlots.filter(
          (s) => !s.isBooked && !s.isPast,
        ).length;

        return {
          id: o.id,
          mentorId: o.mentorId,
          title: o.title,
          description: o.description,
          category: o.category,
          level: o.level,
          durationMinutes: o.durationMinutes,
          creditCost: o.creditCost,
          averageRating: o.averageRating,
          ratingCount: o.ratingCount,
          availableSlotsCount: availableCount,
          totalSlotsCount: offerSlots.length,
          isFullyBooked: availableCount === 0,
          slots: offerSlots,
          createdAt: o.createdAt,
        };
      }),
    };
  },

  createOffer(
    mentorId: string,
    payload: {
      title: string;
      description?: string;
      category: string;
      level: string;
      durationMinutes: number;
      creditCost: number;
      slots: string[];
    },
  ): { offer: MemberOfferDTO; message: string } {
    const state = loadDb();
    requireMember(state, mentorId);

    const title = payload.title.trim();
    if (title.length < 3 || title.length > 200) {
      throw new ApiError(
        'Skill title must be between 3 and 200 characters.',
        400,
        'VALIDATION_ERROR',
      );
    }

    if (!SKILL_CATEGORIES.includes(payload.category as SkillCategory)) {
      throw new ApiError('Please select a valid skill category.', 400, 'VALIDATION_ERROR');
    }

    if (!SKILL_LEVELS.includes(payload.level as SkillLevel)) {
      throw new ApiError('Level must be Beginner, Intermediate, or Advanced.', 400, 'VALIDATION_ERROR');
    }

    if (payload.durationMinutes !== 30 && payload.durationMinutes !== 60) {
      throw new ApiError('Session duration must be 30 or 60 minutes.', 400, 'VALIDATION_ERROR');
    }

    if (
      !Number.isInteger(payload.creditCost) ||
      payload.creditCost < 1 ||
      payload.creditCost > 5
    ) {
      throw new ApiError('Credit cost must be an integer between 1 and 5.', 400, 'VALIDATION_ERROR');
    }

    if (!Array.isArray(payload.slots) || payload.slots.length === 0) {
      throw new ApiError('Please add at least one available time slot.', 400, 'VALIDATION_ERROR');
    }

    const nowMs = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const durationMs = payload.durationMinutes * 60_000;

    const parsedSlots = payload.slots
      .map((iso) => new Date(iso))
      .sort((a, b) => a.getTime() - b.getTime());

    for (const d of parsedSlots) {
      if (Number.isNaN(d.getTime())) {
        throw new ApiError('One or more time slots have an invalid date.', 400, 'VALIDATION_ERROR');
      }
      if (d.getTime() <= nowMs) {
        throw new ApiError('All time slots must be scheduled in the future.', 400, 'SLOT_IN_PAST');
      }
      if (d.getTime() > nowMs + sevenDaysMs) {
        throw new ApiError('All time slots must fall within the next 7 days.', 400, 'SLOT_OUT_OF_RANGE');
      }
    }

    // Internal overlap check among newly submitted slots
    for (let i = 0; i < parsedSlots.length; i++) {
      for (let j = i + 1; j < parsedSlots.length; j++) {
        const aStart = parsedSlots[i].getTime();
        const aEnd = aStart + durationMs;
        const bStart = parsedSlots[j].getTime();
        const bEnd = bStart + durationMs;
        if (aStart < bEnd && bStart < aEnd) {
          throw new ApiError(
            'Two of your proposed time slots overlap with each other.',
            409,
            'SLOT_OVERLAP',
          );
        }
      }
    }

    // Check overlap with ALL existing slots belonging to this mentor
    const mentorOffers = state.offers.filter((o) => o.mentorId === mentorId);
    const offerMap = new Map(mentorOffers.map((o) => [o.id, o]));
    const existingMentorSlots = state.slots.filter((s) => offerMap.has(s.offerId));

    for (const newSlot of parsedSlots) {
      const newStart = newSlot.getTime();
      const newEnd = newStart + durationMs;
      for (const existing of existingMentorSlots) {
        const existingOffer = offerMap.get(existing.offerId)!;
        const existingStart = new Date(existing.startTime).getTime();
        const existingEnd = existingStart + existingOffer.durationMinutes * 60_000;
        if (newStart < existingEnd && existingStart < newEnd) {
          throw new ApiError(
            `Proposed time slot overlaps with your existing session "${existingOffer.title}".`,
            409,
            'MENTOR_SLOT_OVERLAP',
          );
        }
      }
    }

    const nowIso = new Date().toISOString();
    const offerId = generateId();
    const createdOffer: StoredOffer = {
      id: offerId,
      mentorId,
      title,
      description: (payload.description ?? '').trim(),
      category: payload.category as SkillCategory,
      level: payload.level as SkillLevel,
      durationMinutes: payload.durationMinutes as SessionDuration,
      creditCost: payload.creditCost,
      seedRatingSum: 0,
      seedRatingCount: 0,
      averageRating: 0,
      ratingCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const createdSlots: StoredSlot[] = parsedSlots.map((d) => ({
      id: generateId(),
      offerId,
      startTime: d.toISOString(),
      isBooked: false,
      createdAt: nowIso,
    }));

    state.offers.push(createdOffer);
    state.slots.push(...createdSlots);
    saveDb(state);

    return {
      offer: {
        id: createdOffer.id,
        mentorId: createdOffer.mentorId,
        title: createdOffer.title,
        description: createdOffer.description,
        category: createdOffer.category,
        level: createdOffer.level,
        durationMinutes: createdOffer.durationMinutes,
        creditCost: createdOffer.creditCost,
        averageRating: 0,
        ratingCount: 0,
        availableSlotsCount: createdSlots.length,
        totalSlotsCount: createdSlots.length,
        isFullyBooked: false,
        slots: createdSlots.map((s) => ({
          id: s.id,
          startTime: s.startTime,
          isBooked: false,
          isPast: false,
        })),
        createdAt: createdOffer.createdAt,
      },
      message: 'Skill offer published successfully!',
    };
  },

  createBooking(
    learnerId: string,
    payload: { offerId: string; slotId: string },
  ): {
    booking: {
      id: string;
      bookingCode: string;
      creditCost: number;
      newBalance: number;
    };
    message: string;
  } {
    const state = loadDb();
    requireMember(state, learnerId);

    const offer = state.offers.find((o) => o.id === payload.offerId);
    if (!offer) {
      throw new ApiError('Skill offer not found.', 404, 'NOT_FOUND');
    }

    const slot = state.slots.find((s) => s.id === payload.slotId);
    if (!slot) {
      throw new ApiError('Selected time slot does not exist.', 404, 'NOT_FOUND');
    }

    // CHECK 1 — SELF-BOOKING
    if (offer.mentorId === learnerId) {
      throw new ApiError(
        'You cannot book your own offer.',
        400,
        'SELF_BOOKING_FORBIDDEN',
      );
    }

    // CHECK 2 — SLOT AVAILABILITY
    if (slot.offerId !== offer.id) {
      throw new ApiError(
        'Selected time slot does not belong to this offer.',
        400,
        'SLOT_OFFER_MISMATCH',
      );
    }
    const hasActiveBookingOnSlot = state.bookings.some(
      (b) => b.slotId === slot.id && b.status === 'Booked',
    );
    if (slot.isBooked || hasActiveBookingOnSlot) {
      throw new ApiError(
        'This time slot is no longer available.',
        409,
        'SLOT_ALREADY_BOOKED',
      );
    }

    const nowMs = Date.now();
    const slotStartMs = new Date(slot.startTime).getTime();
    if (slotStartMs <= nowMs) {
      throw new ApiError(
        'Cannot book a time slot that is in the past.',
        400,
        'SLOT_IN_PAST',
      );
    }

    // CHECK 3 — SUFFICIENT CREDITS (derived strictly from ledger)
    const currentBalance = computeMemberBalance(state, learnerId);
    if (currentBalance < offer.creditCost) {
      throw new ApiError(
        'Insufficient credits. Please earn more credits.',
        400,
        'INSUFFICIENT_CREDITS',
      );
    }

    // CHECK 4 — ACTIVE SESSION LIMIT (max 3 Booked sessions)
    const activeLearnerBookings = state.bookings.filter(
      (b) => b.learnerId === learnerId && b.status === 'Booked',
    );
    if (activeLearnerBookings.length >= MAX_ACTIVE_BOOKINGS) {
      throw new ApiError(
        'You already have 3 active sessions.',
        400,
        'ACTIVE_SESSION_LIMIT_REACHED',
      );
    }

    // CHECK 5 — SCHEDULE OVERLAP (NewStart < ExistingEnd AND ExistingStart < NewEnd)
    const newStartMs = slotStartMs;
    const newEndMs = newStartMs + offer.durationMinutes * 60_000;

    for (const existing of activeLearnerBookings) {
      const existingSlot = state.slots.find((s) => s.id === existing.slotId);
      const existingOffer = state.offers.find((o) => o.id === existing.offerId);
      if (!existingSlot || !existingOffer) continue;
      const existingStartMs = new Date(existingSlot.startTime).getTime();
      const existingEndMs =
        existingStartMs + existingOffer.durationMinutes * 60_000;
      if (newStartMs < existingEndMs && existingStartMs < newEndMs) {
        throw new ApiError(
          `This time slot overlaps with your booked session "${existingOffer.title}".`,
          409,
          'SCHEDULE_OVERLAP',
        );
      }
    }

    // ATOMIC BOOKING WRITE
    const nowIso = new Date().toISOString();
    const bookingId = generateId();
    const bookingCode = generateBookingCode();
    const idempotencyKey = `booking:${bookingId}:deduction`;

    slot.isBooked = true;

    state.bookings.push({
      id: bookingId,
      bookingCode,
      offerId: offer.id,
      slotId: slot.id,
      learnerId,
      mentorId: offer.mentorId,
      creditCost: offer.creditCost,
      status: 'Booked',
      bookedAt: nowIso,
      completedAt: null,
      cancelledAt: null,
      refundAmount: 0,
    });

    if (!state.transactions.some((t) => t.idempotencyKey === idempotencyKey)) {
      state.transactions.push({
        id: generateId(),
        memberId: learnerId,
        bookingId,
        transactionType: 'Booking Deduction',
        amount: -offer.creditCost,
        description: `Booked "${offer.title}" (${bookingCode})`,
        idempotencyKey,
        createdAt: nowIso,
      });
    }

    saveDb(state);

    return {
      booking: {
        id: bookingId,
        bookingCode,
        creditCost: offer.creditCost,
        newBalance: currentBalance - offer.creditCost,
      },
      message: 'Booking confirmed successfully!',
    };
  },

  getLearnerBookings(learnerId: string): { bookings: LearnerBookingDTO[] } {
    const state = loadDb();
    const nowMs = Date.now();
    const twoHoursMs = FULL_REFUND_WINDOW_HOURS * 60 * 60 * 1000;

    const offerMap = new Map(state.offers.map((o) => [o.id, o]));
    const slotMap = new Map(state.slots.map((s) => [s.id, s]));
    const memberMap = new Map(state.members.map((m) => [m.id, m]));
    const reviewByBooking = new Map(state.reviews.map((r) => [r.bookingId, r]));

    const items: LearnerBookingDTO[] = state.bookings
      .filter((b) => b.learnerId === learnerId)
      .sort(
        (a, b) =>
          new Date(b.bookedAt).getTime() - new Date(a.bookedAt).getTime(),
      )
      .map((b) => {
        const offer = offerMap.get(b.offerId);
        const slot = slotMap.get(b.slotId);
        const mentor = memberMap.get(b.mentorId);
        const review = reviewByBooking.get(b.id) ?? null;

        const startMs = slot ? new Date(slot.startTime).getTime() : nowMs;
        const duration = offer?.durationMinutes ?? 60;
        const isFullRefundWindow = startMs - nowMs >= twoHoursMs;
        const estimatedRefund =
          b.status === 'Booked'
            ? isFullRefundWindow
              ? b.creditCost
              : Math.floor(b.creditCost * 0.5)
            : b.refundAmount;

        return {
          id: b.id,
          bookingCode: b.bookingCode,
          offerId: b.offerId,
          slotId: b.slotId,
          learnerId: b.learnerId,
          mentorId: b.mentorId,
          skillTitle: offer?.title ?? 'Skill Session',
          category: offer?.category ?? 'Programming',
          level: offer?.level ?? 'Beginner',
          durationMinutes: duration,
          mentorName: mentor?.name ?? 'Mentor',
          mentorAvatarUrl: mentor?.avatarUrl ?? null,
          startTime: slot?.startTime ?? b.bookedAt,
          endTime: new Date(startMs + duration * 60_000).toISOString(),
          creditCost: b.creditCost,
          status: b.status,
          bookedAt: b.bookedAt,
          completedAt: b.completedAt,
          cancelledAt: b.cancelledAt,
          refundAmount: b.refundAmount,
          estimatedRefund,
          isFullRefundWindow,
          review: review
            ? {
                id: review.id,
                rating: review.rating,
                comment: review.comment,
              }
            : null,
        };
      });

    return { bookings: items };
  },

  getMentorBookings(mentorId: string): { bookings: MentorBookingDTO[] } {
    const state = loadDb();
    const nowMs = Date.now();

    const offerMap = new Map(state.offers.map((o) => [o.id, o]));
    const slotMap = new Map(state.slots.map((s) => [s.id, s]));
    const memberMap = new Map(state.members.map((m) => [m.id, m]));

    const items: MentorBookingDTO[] = state.bookings
      .filter((b) => b.mentorId === mentorId)
      .map((b) => {
        const offer = offerMap.get(b.offerId);
        const slot = slotMap.get(b.slotId);
        const learner = memberMap.get(b.learnerId);
        const startMs = slot ? new Date(slot.startTime).getTime() : nowMs;
        const duration = offer?.durationMinutes ?? 60;
        const hasStarted = nowMs >= startMs;

        return {
          id: b.id,
          bookingCode: b.bookingCode,
          offerId: b.offerId,
          slotId: b.slotId,
          learnerId: b.learnerId,
          mentorId: b.mentorId,
          skillTitle: offer?.title ?? 'Skill Session',
          category: offer?.category ?? 'Programming',
          durationMinutes: duration,
          learnerName: learner?.name ?? 'Learner',
          learnerAvatarUrl: learner?.avatarUrl ?? null,
          startTime: slot?.startTime ?? b.bookedAt,
          endTime: new Date(startMs + duration * 60_000).toISOString(),
          creditCost: b.creditCost,
          status: b.status,
          bookedAt: b.bookedAt,
          completedAt: b.completedAt,
          cancelledAt: b.cancelledAt,
          hasStarted,
          canComplete: b.status === 'Booked' && hasStarted,
        };
      })
      .sort(
        (a, b) =>
          new Date(a.startTime).getTime() - new Date(b.startTime).getTime(),
      );

    return { bookings: items };
  },

  cancelBooking(
    actorMemberId: string,
    bookingId: string,
  ): {
    id: string;
    status: 'Cancelled';
    refundAmount: number;
    newBalance: number;
    message: string;
  } {
    const state = loadDb();
    requireMember(state, actorMemberId);

    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) {
      throw new ApiError('Booking not found.', 404, 'NOT_FOUND');
    }
    if (booking.learnerId !== actorMemberId) {
      throw new ApiError('Only the learner can cancel this booking.', 403, 'FORBIDDEN');
    }
    if (booking.status === 'Completed') {
      throw new ApiError(
        'Completed sessions cannot be cancelled.',
        400,
        'CANNOT_CANCEL_COMPLETED',
      );
    }
    if (booking.status === 'Cancelled') {
      throw new ApiError(
        'This session has already been cancelled.',
        400,
        'ALREADY_CANCELLED',
      );
    }

    const slot = state.slots.find((s) => s.id === booking.slotId);
    const offer = state.offers.find((o) => o.id === booking.offerId);
    if (!slot || !offer) {
      throw new ApiError('Associated session details not found.', 404, 'NOT_FOUND');
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const twoHoursMs = FULL_REFUND_WINDOW_HOURS * 60 * 60 * 1000;
    const timeUntilStartMs = new Date(slot.startTime).getTime() - nowMs;
    const isFullRefund = timeUntilStartMs >= twoHoursMs;
    const refundAmount = isFullRefund
      ? booking.creditCost
      : Math.floor(booking.creditCost * 0.5);

    booking.status = 'Cancelled';
    booking.cancelledAt = nowIso;
    booking.refundAmount = refundAmount;

    // Reopen reserved slot
    slot.isBooked = false;

    const idempotencyKey = `booking:${booking.id}:refund`;
    if (!state.transactions.some((t) => t.idempotencyKey === idempotencyKey)) {
      state.transactions.push({
        id: generateId(),
        memberId: booking.learnerId,
        bookingId: booking.id,
        transactionType: 'Cancellation Refund',
        amount: refundAmount,
        description: isFullRefund
          ? `Full refund (cancelled >= 2h before start) for "${offer.title}" (${booking.bookingCode})`
          : `50% partial refund (cancelled < 2h before start) for "${offer.title}" (${booking.bookingCode})`,
        idempotencyKey,
        createdAt: nowIso,
      });
    }

    saveDb(state);
    const newBalance = computeMemberBalance(state, booking.learnerId);

    return {
      id: booking.id,
      status: 'Cancelled',
      refundAmount,
      newBalance,
      message: `Session cancelled. ${refundAmount} ${refundAmount === 1 ? 'credit' : 'credits'} refunded.`,
    };
  },

  completeBooking(
    actorMemberId: string,
    bookingId: string,
  ): {
    id: string;
    status: 'Completed';
    creditsEarned: number;
    newMentorBalance: number;
    message: string;
  } {
    const state = loadDb();
    requireMember(state, actorMemberId);

    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) {
      throw new ApiError('Booking not found.', 404, 'NOT_FOUND');
    }
    if (booking.mentorId !== actorMemberId) {
      throw new ApiError(
        'Only the mentor of this offer can mark the session as completed.',
        403,
        'FORBIDDEN',
      );
    }
    if (booking.status === 'Cancelled') {
      throw new ApiError(
        'Cancelled sessions cannot be marked as completed.',
        400,
        'CANNOT_COMPLETE_CANCELLED',
      );
    }
    if (booking.status === 'Completed') {
      throw new ApiError(
        'This session has already been completed.',
        400,
        'ALREADY_COMPLETED',
      );
    }

    const slot = state.slots.find((s) => s.id === booking.slotId);
    const offer = state.offers.find((o) => o.id === booking.offerId);
    if (!slot || !offer) {
      throw new ApiError('Associated session details not found.', 404, 'NOT_FOUND');
    }

    const nowMs = Date.now();
    if (nowMs < new Date(slot.startTime).getTime()) {
      throw new ApiError(
        'Cannot complete a session before its scheduled start time.',
        400,
        'SESSION_NOT_STARTED',
      );
    }

    const nowIso = new Date(nowMs).toISOString();
    booking.status = 'Completed';
    booking.completedAt = nowIso;

    const idempotencyKey = `booking:${booking.id}:earning`;
    if (!state.transactions.some((t) => t.idempotencyKey === idempotencyKey)) {
      state.transactions.push({
        id: generateId(),
        memberId: booking.mentorId,
        bookingId: booking.id,
        transactionType: 'Session Earning',
        amount: booking.creditCost,
        description: `Earned credits for mentoring "${offer.title}" (${booking.bookingCode})`,
        idempotencyKey,
        createdAt: nowIso,
      });
    }

    saveDb(state);
    const newMentorBalance = computeMemberBalance(state, booking.mentorId);

    return {
      id: booking.id,
      status: 'Completed',
      creditsEarned: booking.creditCost,
      newMentorBalance,
      message: 'Session completed. Credits transferred successfully.',
    };
  },

  submitReview(
    actorMemberId: string,
    bookingId: string,
    payload: { rating: number; comment?: string },
  ): {
    review: { id: string; rating: number; comment: string | null };
    offerRating: { averageRating: number; ratingCount: number };
    message: string;
  } {
    const state = loadDb();
    requireMember(state, actorMemberId);

    if (
      !Number.isInteger(payload.rating) ||
      payload.rating < 1 ||
      payload.rating > 5
    ) {
      throw new ApiError(
        'Rating must be a whole number between 1 and 5.',
        400,
        'VALIDATION_ERROR',
      );
    }

    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) {
      throw new ApiError('Booking not found.', 404, 'NOT_FOUND');
    }
    if (booking.learnerId !== actorMemberId) {
      throw new ApiError(
        'Only the learner who attended this session can submit a rating.',
        403,
        'FORBIDDEN',
      );
    }
    if (booking.status !== 'Completed') {
      throw new ApiError(
        'Ratings can only be submitted after the session is completed.',
        400,
        'SESSION_NOT_COMPLETED',
      );
    }
    if (state.reviews.some((r) => r.bookingId === booking.id)) {
      throw new ApiError(
        'You have already submitted a rating for this session.',
        409,
        'DUPLICATE_REVIEW',
      );
    }

    const offer = state.offers.find((o) => o.id === booking.offerId);
    if (!offer) {
      throw new ApiError('Associated skill offer not found.', 404, 'NOT_FOUND');
    }

    const nowIso = new Date().toISOString();
    const cleanedComment = payload.comment?.trim() || null;
    const reviewId = generateId();

    state.reviews.push({
      id: reviewId,
      bookingId: booking.id,
      offerId: booking.offerId,
      learnerId: booking.learnerId,
      mentorId: booking.mentorId,
      rating: payload.rating,
      comment: cleanedComment,
      createdAt: nowIso,
    });

    // Immediately recalculate offer average rating and rating count
    const savedReviews = state.reviews.filter((r) => r.offerId === offer.id);
    const savedSum = savedReviews.reduce((acc, r) => acc + r.rating, 0);
    const totalCount = offer.seedRatingCount + savedReviews.length;
    const totalSum = offer.seedRatingSum + savedSum;
    const newAverage =
      totalCount > 0 ? Number((totalSum / totalCount).toFixed(2)) : 0;

    offer.averageRating = newAverage;
    offer.ratingCount = totalCount;
    offer.updatedAt = nowIso;

    saveDb(state);

    return {
      review: {
        id: reviewId,
        rating: payload.rating,
        comment: cleanedComment,
      },
      offerRating: {
        averageRating: newAverage,
        ratingCount: totalCount,
      },
      message: 'Rating submitted successfully!',
    };
  },

  getWallet(memberId: string): WalletDTO {
    const state = loadDb();
    const member = requireMember(state, memberId);
    const bookingMap = new Map(state.bookings.map((b) => [b.id, b]));
    const offerMap = new Map(state.offers.map((o) => [o.id, o]));

    const memberTxs = state.transactions
      .filter((tx) => tx.memberId === memberId)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );

    let ledgerSum = 0;
    let earnedCredits = 0;
    let spentCredits = 0;
    let refundedCredits = 0;

    for (const tx of memberTxs) {
      ledgerSum += tx.amount;
      if (tx.transactionType === 'Session Earning') {
        earnedCredits += tx.amount;
      } else if (tx.transactionType === 'Booking Deduction') {
        spentCredits += Math.abs(tx.amount);
      } else if (tx.transactionType === 'Cancellation Refund') {
        refundedCredits += tx.amount;
      }
    }

    return {
      memberId: member.id,
      memberName: member.name,
      startingBalance: member.startingCredits,
      currentBalance: member.startingCredits + ledgerSum,
      earnedCredits,
      spentCredits,
      refundedCredits,
      ledgerSum,
      transactions: memberTxs.map((tx) => {
        const booking = tx.bookingId ? bookingMap.get(tx.bookingId) : undefined;
        const offer = booking ? offerMap.get(booking.offerId) : undefined;
        return {
          id: tx.id,
          memberId: tx.memberId,
          bookingId: tx.bookingId,
          bookingCode: booking?.bookingCode ?? null,
          skillTitle: offer?.title ?? null,
          transactionType: tx.transactionType,
          amount: tx.amount,
          description: tx.description,
          idempotencyKey: tx.idempotencyKey,
          createdAt: tx.createdAt,
        };
      }),
    };
  },

  getLeaderboard(): { leaderboard: LeaderboardEntryDTO[] } {
    const state = loadDb();
    const entries: LeaderboardEntryDTO[] = state.members
      .filter((m) => m.isActive)
      .map((member) => {
        const memberOffers = state.offers.filter((o) => o.mentorId === member.id);
        const totalRatings = memberOffers.reduce((acc, o) => acc + o.ratingCount, 0);
        const weightedSum = memberOffers.reduce(
          (acc, o) => acc + o.averageRating * o.ratingCount,
          0,
        );
        const averageRating =
          totalRatings > 0 ? Number((weightedSum / totalRatings).toFixed(2)) : 0;

        const completed = state.bookings.filter(
          (b) => b.mentorId === member.id && b.status === 'Completed',
        );
        const creditsEarned = completed.reduce((acc, b) => acc + b.creditCost, 0);

        return {
          memberId: member.id,
          name: member.name,
          avatarUrl: member.avatarUrl,
          offersCount: memberOffers.length,
          totalRatings,
          averageRating,
          completedSessions: completed.length,
          creditsEarned,
        };
      })
      .sort((a, b) => {
        if (b.completedSessions !== a.completedSessions) {
          return b.completedSessions - a.completedSessions;
        }
        if (b.averageRating !== a.averageRating) {
          return b.averageRating - a.averageRating;
        }
        return b.totalRatings - a.totalRatings;
      });

    return { leaderboard: entries };
  },
};
