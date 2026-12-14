import { and, asc, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { members, offers, reviews, slots } from '../../db/schema.ts';
import { BadRequestError, ConflictError, NotFoundError } from '../errors.ts';
import type { CreateOfferInput, OffersQueryInput } from '../validation.ts';

export interface OfferCardDTO {
  id: string;
  mentorId: string;
  mentorName: string;
  mentorEmail: string;
  mentorAvatarUrl: string | null;
  title: string;
  description: string;
  category: string;
  level: string;
  durationMinutes: number;
  creditCost: number;
  averageRating: number;
  ratingCount: number;
  availableSlotsCount: number;
  totalSlotsCount: number;
  nextAvailableSlot: string | null;
  isFullyBooked: boolean;
  createdAt: string;
}

export async function listOffers(query: OffersQueryInput) {
  const conditions = [];

  if (query.category && query.category !== 'All') {
    conditions.push(eq(offers.category, query.category));
  }
  if (query.level && query.level !== 'All') {
    conditions.push(eq(offers.level, query.level));
  }
  if (query.search && query.search.trim().length > 0) {
    const pattern = `%${query.search.trim()}%`;
    conditions.push(
      or(ilike(offers.title, pattern), ilike(members.name, pattern)),
    );
  }

  const orderByClause =
    query.sort === 'cost_asc'
      ? [asc(offers.creditCost), desc(offers.averageRating), asc(offers.title)]
      : query.sort === 'cost_desc'
        ? [desc(offers.creditCost), desc(offers.averageRating), asc(offers.title)]
        : query.sort === 'newest'
          ? [desc(offers.createdAt)]
          : [desc(offers.averageRating), desc(offers.ratingCount), asc(offers.creditCost)];

  const whereExpr = conditions.length > 0 ? and(...conditions) : undefined;

  const allMatching = await db
    .select({
      id: offers.id,
      mentorId: offers.mentorId,
      mentorName: members.name,
      mentorEmail: members.email,
      mentorAvatarUrl: members.avatarUrl,
      title: offers.title,
      description: offers.description,
      category: offers.category,
      level: offers.level,
      durationMinutes: offers.durationMinutes,
      creditCost: offers.creditCost,
      averageRating: offers.averageRating,
      ratingCount: offers.ratingCount,
      createdAt: offers.createdAt,
    })
    .from(offers)
    .innerJoin(members, eq(offers.mentorId, members.id))
    .where(whereExpr)
    .orderBy(...orderByClause);

  const total = allMatching.length;
  const offset = (query.page - 1) * query.limit;
  const pageRows = allMatching.slice(offset, offset + query.limit);

  const offerIds = pageRows.map((o) => o.id);
  const now = new Date();

  const slotStatsMap = new Map<
    string,
    { availableCount: number; totalCount: number; nextAvailable: Date | null }
  >();

  if (offerIds.length > 0) {
    const allSlots = await db
      .select({
        offerId: slots.offerId,
        startTime: slots.startTime,
        isBooked: slots.isBooked,
      })
      .from(slots)
      .where(sql`${slots.offerId} IN ${offerIds}`)
      .orderBy(asc(slots.startTime));

    for (const s of allSlots) {
      const current = slotStatsMap.get(s.offerId) ?? {
        availableCount: 0,
        totalCount: 0,
        nextAvailable: null,
      };
      current.totalCount += 1;
      if (!s.isBooked && s.startTime.getTime() > now.getTime()) {
        current.availableCount += 1;
        if (!current.nextAvailable || s.startTime < current.nextAvailable) {
          current.nextAvailable = s.startTime;
        }
      }
      slotStatsMap.set(s.offerId, current);
    }
  }

  const items: OfferCardDTO[] = pageRows.map((row) => {
    const stats = slotStatsMap.get(row.id) ?? {
      availableCount: 0,
      totalCount: 0,
      nextAvailable: null,
    };
    return {
      id: row.id,
      mentorId: row.mentorId,
      mentorName: row.mentorName,
      mentorEmail: row.mentorEmail,
      mentorAvatarUrl: row.mentorAvatarUrl,
      title: row.title,
      description: row.description,
      category: row.category,
      level: row.level,
      durationMinutes: row.durationMinutes,
      creditCost: row.creditCost,
      averageRating: Number(row.averageRating),
      ratingCount: row.ratingCount,
      availableSlotsCount: stats.availableCount,
      totalSlotsCount: stats.totalCount,
      nextAvailableSlot: stats.nextAvailable
        ? stats.nextAvailable.toISOString()
        : null,
      isFullyBooked: stats.availableCount === 0,
      createdAt: row.createdAt.toISOString(),
    };
  });

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getOfferById(offerId: string) {
  const [row] = await db
    .select({
      id: offers.id,
      mentorId: offers.mentorId,
      mentorName: members.name,
      mentorEmail: members.email,
      mentorAvatarUrl: members.avatarUrl,
      mentorBio: members.bio,
      title: offers.title,
      description: offers.description,
      category: offers.category,
      level: offers.level,
      durationMinutes: offers.durationMinutes,
      creditCost: offers.creditCost,
      averageRating: offers.averageRating,
      ratingCount: offers.ratingCount,
      createdAt: offers.createdAt,
    })
    .from(offers)
    .innerJoin(members, eq(offers.mentorId, members.id))
    .where(eq(offers.id, offerId))
    .limit(1);

  if (!row) {
    throw new NotFoundError('Skill offer not found.');
  }

  const now = new Date();
  const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const offerSlots = await db
    .select()
    .from(slots)
    .where(eq(slots.offerId, offerId))
    .orderBy(asc(slots.startTime));

  const offerReviews = await db
    .select({
      id: reviews.id,
      bookingId: reviews.bookingId,
      rating: reviews.rating,
      comment: reviews.comment,
      createdAt: reviews.createdAt,
      learnerName: members.name,
      learnerAvatarUrl: members.avatarUrl,
    })
    .from(reviews)
    .innerJoin(members, eq(reviews.learnerId, members.id))
    .where(eq(reviews.offerId, offerId))
    .orderBy(desc(reviews.createdAt));

  const mappedSlots = offerSlots
    .filter((s) => s.startTime.getTime() <= sevenDaysFromNow.getTime() + 60_000)
    .map((s) => {
      const startMs = s.startTime.getTime();
      const isPast = startMs <= now.getTime();
      const minutesUntilStart = Math.round((startMs - now.getTime()) / 60_000);
      return {
        id: s.id,
        offerId: s.offerId,
        startTime: s.startTime.toISOString(),
        endTime: new Date(
          startMs + row.durationMinutes * 60_000,
        ).toISOString(),
        isBooked: s.isBooked,
        isPast,
        isAvailable: !s.isBooked && !isPast,
        minutesUntilStart,
      };
    });

  const availableSlotsCount = mappedSlots.filter((s) => s.isAvailable).length;

  return {
    id: row.id,
    mentorId: row.mentorId,
    mentorName: row.mentorName,
    mentorEmail: row.mentorEmail,
    mentorAvatarUrl: row.mentorAvatarUrl,
    mentorBio: row.mentorBio,
    title: row.title,
    description: row.description,
    category: row.category,
    level: row.level,
    durationMinutes: row.durationMinutes,
    creditCost: row.creditCost,
    averageRating: Number(row.averageRating),
    ratingCount: row.ratingCount,
    availableSlotsCount,
    isFullyBooked: availableSlotsCount === 0,
    createdAt: row.createdAt.toISOString(),
    slots: mappedSlots,
    reviews: offerReviews.map((r) => ({
      id: r.id,
      bookingId: r.bookingId,
      rating: r.rating,
      comment: r.comment,
      learnerName: r.learnerName,
      learnerAvatarUrl: r.learnerAvatarUrl,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function getMemberOffers(memberId: string) {
  const memberOffers = await db
    .select()
    .from(offers)
    .where(eq(offers.mentorId, memberId))
    .orderBy(desc(offers.createdAt));

  const offerIds = memberOffers.map((o) => o.id);
  const now = new Date();
  const slotsByOffer = new Map<
    string,
    Array<{ id: string; startTime: string; isBooked: boolean; isPast: boolean }>
  >();

  if (offerIds.length > 0) {
    const allSlots = await db
      .select()
      .from(slots)
      .where(sql`${slots.offerId} IN ${offerIds}`)
      .orderBy(asc(slots.startTime));

    for (const s of allSlots) {
      const list = slotsByOffer.get(s.offerId) ?? [];
      list.push({
        id: s.id,
        startTime: s.startTime.toISOString(),
        isBooked: s.isBooked,
        isPast: s.startTime.getTime() <= now.getTime(),
      });
      slotsByOffer.set(s.offerId, list);
    }
  }

  return memberOffers.map((o) => {
    const offerSlots = slotsByOffer.get(o.id) ?? [];
    const availableCount = offerSlots.filter((s) => !s.isBooked && !s.isPast).length;
    return {
      id: o.id,
      mentorId: o.mentorId,
      title: o.title,
      description: o.description,
      category: o.category,
      level: o.level,
      durationMinutes: o.durationMinutes,
      creditCost: o.creditCost,
      averageRating: Number(o.averageRating),
      ratingCount: o.ratingCount,
      availableSlotsCount: availableCount,
      totalSlotsCount: offerSlots.length,
      isFullyBooked: availableCount === 0,
      slots: offerSlots,
      createdAt: o.createdAt.toISOString(),
    };
  });
}

export async function createOffer(mentorId: string, input: CreateOfferInput) {
  const now = new Date();
  const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const durationMs = input.durationMinutes * 60_000;

  const parsedSlots = input.slots
    .map((iso) => new Date(iso))
    .sort((a, b) => a.getTime() - b.getTime());

  // 1. Validate all slots are in the future and within the next 7 days
  for (const slotDate of parsedSlots) {
    if (Number.isNaN(slotDate.getTime())) {
      throw new BadRequestError('One or more time slots have an invalid date.');
    }
    if (slotDate.getTime() <= now.getTime()) {
      throw new BadRequestError('All time slots must be scheduled in the future.');
    }
    if (slotDate.getTime() > sevenDaysFromNow.getTime()) {
      throw new BadRequestError('All time slots must fall within the next 7 days.');
    }
  }

  // 2. Check for internal overlap among newly submitted slots
  for (let i = 0; i < parsedSlots.length; i++) {
    for (let j = i + 1; j < parsedSlots.length; j++) {
      const aStart = parsedSlots[i].getTime();
      const aEnd = aStart + durationMs;
      const bStart = parsedSlots[j].getTime();
      const bEnd = bStart + durationMs;
      if (aStart < bEnd && bStart < aEnd) {
        throw new ConflictError(
          'Two of your proposed time slots overlap with each other.',
          'SLOT_OVERLAP',
        );
      }
    }
  }

  return await db.transaction(async (tx) => {
    // Lock mentor row to serialize concurrent offer creation for the same mentor
    await tx.execute(
      sql`SELECT id FROM members WHERE id = ${mentorId} FOR UPDATE`,
    );

    // 3. Check overlap against ALL existing slots belonging to the same mentor
    const existingMentorSlots = await tx
      .select({
        startTime: slots.startTime,
        durationMinutes: offers.durationMinutes,
        offerTitle: offers.title,
      })
      .from(slots)
      .innerJoin(offers, eq(slots.offerId, offers.id))
      .where(eq(offers.mentorId, mentorId));

    for (const newSlot of parsedSlots) {
      const newStart = newSlot.getTime();
      const newEnd = newStart + durationMs;

      for (const existing of existingMentorSlots) {
        const existingStart = existing.startTime.getTime();
        const existingEnd = existingStart + existing.durationMinutes * 60_000;
        if (newStart < existingEnd && existingStart < newEnd) {
          throw new ConflictError(
            `Proposed time slot overlaps with your existing session "${existing.offerTitle}".`,
            'MENTOR_SLOT_OVERLAP',
          );
        }
      }
    }

    const [createdOffer] = await tx
      .insert(offers)
      .values({
        mentorId,
        title: input.title,
        description: input.description ?? '',
        category: input.category,
        level: input.level,
        durationMinutes: input.durationMinutes,
        creditCost: input.creditCost,
        seedRatingSum: 0,
        seedRatingCount: 0,
        averageRating: '0.00',
        ratingCount: 0,
      })
      .returning();

    const createdSlots = await tx
      .insert(slots)
      .values(
        parsedSlots.map((startTime) => ({
          offerId: createdOffer.id,
          startTime,
          isBooked: false,
        })),
      )
      .returning();

    return {
      ...createdOffer,
      averageRating: Number(createdOffer.averageRating),
      createdAt: createdOffer.createdAt.toISOString(),
      updatedAt: createdOffer.updatedAt.toISOString(),
      slots: createdSlots.map((s) => ({
        id: s.id,
        offerId: s.offerId,
        startTime: s.startTime.toISOString(),
        isBooked: s.isBooked,
      })),
    };
  });
}

export async function getOfferReviews(offerId: string) {
  const [exists] = await db
    .select({ id: offers.id })
    .from(offers)
    .where(eq(offers.id, offerId))
    .limit(1);

  if (!exists) {
    throw new NotFoundError('Skill offer not found.');
  }

  const rows = await db
    .select({
      id: reviews.id,
      bookingId: reviews.bookingId,
      offerId: reviews.offerId,
      rating: reviews.rating,
      comment: reviews.comment,
      createdAt: reviews.createdAt,
      learnerName: members.name,
      learnerAvatarUrl: members.avatarUrl,
    })
    .from(reviews)
    .innerJoin(members, eq(reviews.learnerId, members.id))
    .where(eq(reviews.offerId, offerId))
    .orderBy(desc(reviews.createdAt));

  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
  }));
}
