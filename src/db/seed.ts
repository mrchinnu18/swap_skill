import { count, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  bookings,
  members,
  offers,
  reviews,
  slots,
  transactions,
} from './schema.ts';
import {
  DEMO_MEMBER_AVATARS,
  STARTING_CREDITS,
  type SessionDuration,
  type SkillCategory,
  type SkillLevel,
} from '../shared/constants.ts';

interface SeedMemberSpec {
  key: 'aarav' | 'priya' | 'rohan' | 'ananya' | 'kabir';
  name: string;
  email: string;
  bio: string;
}

interface SeedSlotSpec {
  offsetMinutes: number;
  isBooked?: boolean;
}

interface SeedOfferSpec {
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
    key: 'aarav',
    name: 'Aarav Sharma',
    email: 'aarav.sharma@skillswap.edu',
    bio: 'Final-year Computer Science student specializing in TypeScript, PostgreSQL, and distributed backend systems.',
  },
  {
    key: 'priya',
    name: 'Priya Nair',
    email: 'priya.nair@skillswap.edu',
    bio: 'Product designer and visual communication mentor focused on design systems, typography, and crisp storytelling.',
  },
  {
    key: 'rohan',
    name: 'Rohan Verma',
    email: 'rohan.verma@skillswap.edu',
    bio: 'Acoustic guitarist, Ableton producer, and data science enthusiast who loves breaking down complex topics simply.',
  },
  {
    key: 'ananya',
    name: 'Ananya Iyer',
    email: 'ananya.iyer@skillswap.edu',
    bio: 'Applied mathematics researcher, JLPT N2 Japanese speaker, and academic writing coach.',
  },
  {
    key: 'kabir',
    name: 'Kabir Das',
    email: 'kabir.das@skillswap.edu',
    bio: 'Student founder, product strategist, and certified bodyweight mobility coach.',
  },
];

const SEED_OFFERS: SeedOfferSpec[] = [
  // Aarav Sharma
  {
    mentorKey: 'aarav',
    title: 'Full-Stack TypeScript & PostgreSQL Fundamentals',
    description:
      'Hands-on walkthrough of relational schema design, type-safe SQL queries, and clean REST API architecture with Express and TypeScript.',
    category: 'Programming',
    level: 'Beginner',
    durationMinutes: 60,
    creditCost: 3,
    seedRatingCount: 8,
    seedRatingSum: 39, // 4.88 -> 4.9
    slots: [
      { offsetMinutes: 2 }, // Almost starting (allows quick Mark Completed testing)
      { offsetMinutes: 75 }, // Less than 2 hours away (50% refund test)
      { offsetMinutes: 6 * 60 }, // More than 2 hours away (100% refund test)
      { offsetMinutes: 26 * 60 },
      { offsetMinutes: 52 * 60 },
      { offsetMinutes: 100 * 60 },
    ],
  },
  {
    mentorKey: 'aarav',
    title: 'System Design & Scalable Microservices',
    description:
      'Deep dive into load balancing, idempotency keys, caching strategies, and database concurrency control for high-traffic applications.',
    category: 'Programming',
    level: 'Advanced',
    durationMinutes: 60,
    creditCost: 5,
    seedRatingCount: 6,
    seedRatingSum: 29, // 4.83 -> 4.8
    slots: [
      // Fully Booked offer: zero available slots
      { offsetMinutes: 12 * 60, isBooked: true },
      { offsetMinutes: 36 * 60, isBooked: true },
    ],
  },
  {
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
      { offsetMinutes: -45 }, // Past-start slot (rejected by booking validation)
      { offsetMinutes: 4 * 60 },
      { offsetMinutes: 30 * 60 },
      { offsetMinutes: 76 * 60 },
      { offsetMinutes: 124 * 60 },
    ],
  },

  // Priya Nair
  {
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
      { offsetMinutes: 80 }, // < 2 hours away
      { offsetMinutes: 5 * 60 },
      { offsetMinutes: 28 * 60 },
      { offsetMinutes: 54 * 60 },
      { offsetMinutes: 102 * 60 },
    ],
  },
  {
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
      { offsetMinutes: 2 }, // Almost starting
      { offsetMinutes: 11 * 60 },
      { offsetMinutes: 38 * 60 },
      { offsetMinutes: 84 * 60 },
    ],
  },

  // Rohan Verma
  {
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
      { offsetMinutes: 65 }, // < 2 hours away
      { offsetMinutes: 4 * 60 },
      { offsetMinutes: 25 * 60 },
      { offsetMinutes: 50 * 60 },
      { offsetMinutes: 98 * 60 },
    ],
  },
  {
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
      { offsetMinutes: 10 * 60 },
      { offsetMinutes: 35 * 60 },
      { offsetMinutes: 82 * 60 },
      { offsetMinutes: 130 * 60 },
    ],
  },

  // Ananya Iyer
  {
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
      { offsetMinutes: 70 }, // < 2 hours away
      { offsetMinutes: 5 * 60 },
      { offsetMinutes: 27 * 60 },
      { offsetMinutes: 53 * 60 },
      { offsetMinutes: 104 * 60 },
    ],
  },
  {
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
      { offsetMinutes: 85 }, // < 2 hours away
      { offsetMinutes: 6 * 60 },
      { offsetMinutes: 29 * 60 },
      { offsetMinutes: 55 * 60 },
      { offsetMinutes: 106 * 60 },
    ],
  },
  {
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
      { offsetMinutes: 2 }, // Almost starting
      { offsetMinutes: 8 * 60 },
      { offsetMinutes: 34 * 60 },
      { offsetMinutes: 80 * 60 },
      { offsetMinutes: 120 * 60 },
    ],
  },
  {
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

let seedPromise: Promise<void> | null = null;

export async function resetDemoData(): Promise<{
  membersCount: number;
  offersCount: number;
  slotsCount: number;
}> {
  return await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(2601040059)`);

    // Delete in strict foreign-key dependency order
    await tx.delete(reviews);
    await tx.delete(transactions);
    await tx.delete(bookings);
    await tx.delete(slots);
    await tx.delete(offers);
    await tx.delete(members);

    const insertedMembers = await tx
      .insert(members)
      .values(
        SEED_MEMBERS.map((m) => ({
          name: m.name,
          email: m.email,
          bio: m.bio,
          avatarUrl: DEMO_MEMBER_AVATARS[m.email] ?? null,
          startingCredits: STARTING_CREDITS,
          isActive: true,
        })),
      )
      .returning();

    const memberIdByKey = new Map<SeedMemberSpec['key'], string>();
    for (const spec of SEED_MEMBERS) {
      const found = insertedMembers.find((row) => row.email === spec.email);
      if (found) {
        memberIdByKey.set(spec.key, found.id);
      }
    }

    const baseTimeMs = Date.now();
    let totalSlots = 0;

    for (const offerSpec of SEED_OFFERS) {
      const mentorId = memberIdByKey.get(offerSpec.mentorKey);
      if (!mentorId) continue;

      const avg =
        offerSpec.seedRatingCount > 0
          ? (offerSpec.seedRatingSum / offerSpec.seedRatingCount).toFixed(2)
          : '0.00';

      const [createdOffer] = await tx
        .insert(offers)
        .values({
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
        })
        .returning();

      if (createdOffer && offerSpec.slots.length > 0) {
        await tx.insert(slots).values(
          offerSpec.slots.map((s) => ({
            offerId: createdOffer.id,
            startTime: new Date(baseTimeMs + s.offsetMinutes * 60 * 1000),
            isBooked: Boolean(s.isBooked),
          })),
        );
        totalSlots += offerSpec.slots.length;
      }
    }

    return {
      membersCount: insertedMembers.length,
      offersCount: SEED_OFFERS.length,
      slotsCount: totalSlots,
    };
  });
}

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) {
    return seedPromise;
  }

  seedPromise = (async () => {
    try {
      const [{ value }] = await db.select({ value: count() }).from(members);
      if (Number(value) === 0) {
        await resetDemoData();
      }
    } finally {
      seedPromise = null;
    }
  })();

  return seedPromise;
}
