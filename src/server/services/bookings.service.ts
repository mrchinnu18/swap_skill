import crypto from 'node:crypto';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  bookings,
  members,
  offers,
  reviews,
  slots,
  transactions,
} from '../../db/schema.ts';
import {
  FULL_REFUND_WINDOW_HOURS,
  MAX_ACTIVE_BOOKINGS,
} from '../../shared/constants.ts';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../errors.ts';
import type { CreateBookingInput, CreateReviewInput } from '../validation.ts';

function generateBookingCode(): string {
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SS-${new Date().getUTCFullYear()}-${suffix}`;
}

export async function createBooking(
  learnerId: string,
  input: CreateBookingInput,
) {
  return await db.transaction(async (tx) => {
    const now = new Date();

    // Serialize concurrent spending/limit checks for the same learner
    const learnerLock = await tx.execute<{
      id: string;
      name: string;
      starting_credits: number;
    }>(
      sql`SELECT id, name, starting_credits FROM members WHERE id = ${learnerId} FOR UPDATE`,
    );
    const learner = learnerLock.rows[0];
    if (!learner) {
      throw new NotFoundError('Learner account not found.');
    }

    // Lock the selected slot row to prevent simultaneous double-booking
    const slotLock = await tx.execute<{
      id: string;
      offer_id: string;
      start_time: Date;
      is_booked: boolean;
    }>(
      sql`SELECT id, offer_id, start_time, is_booked FROM slots WHERE id = ${input.slotId} FOR UPDATE`,
    );
    const slot = slotLock.rows[0];
    if (!slot) {
      throw new NotFoundError('Selected time slot does not exist.');
    }

    const [offer] = await tx
      .select()
      .from(offers)
      .where(eq(offers.id, input.offerId))
      .limit(1);

    if (!offer) {
      throw new NotFoundError('Skill offer not found.');
    }

    // CHECK 1 — SELF-BOOKING
    if (offer.mentorId === learnerId) {
      throw new BadRequestError(
        'You cannot book your own offer.',
        'SELF_BOOKING_FORBIDDEN',
      );
    }

    // CHECK 2 — SLOT AVAILABILITY
    if (slot.offer_id !== offer.id) {
      throw new BadRequestError(
        'Selected time slot does not belong to this offer.',
        'SLOT_OFFER_MISMATCH',
      );
    }
    if (slot.is_booked) {
      throw new ConflictError(
        'This time slot is no longer available.',
        'SLOT_ALREADY_BOOKED',
      );
    }
    const slotStart = new Date(slot.start_time);
    if (slotStart.getTime() <= now.getTime()) {
      throw new BadRequestError(
        'Cannot book a time slot that is in the past.',
        'SLOT_IN_PAST',
      );
    }

    // CHECK 3 — SUFFICIENT CREDITS (derived strictly from ledger!)
    const [txAgg] = await tx
      .select({
        ledgerSum: sql<number>`COALESCE(SUM(${transactions.amount}), 0)::int`,
      })
      .from(transactions)
      .where(eq(transactions.memberId, learnerId));

    const currentBalance =
      Number(learner.starting_credits) + Number(txAgg?.ledgerSum ?? 0);

    if (currentBalance < offer.creditCost) {
      throw new BadRequestError(
        'Insufficient credits. Please earn more credits.',
        'INSUFFICIENT_CREDITS',
      );
    }

    // CHECK 4 — ACTIVE SESSION LIMIT (max 3 Booked sessions)
    const activeBookings = await tx
      .select({
        id: bookings.id,
        slotStart: slots.startTime,
        durationMinutes: offers.durationMinutes,
        offerTitle: offers.title,
      })
      .from(bookings)
      .innerJoin(slots, eq(bookings.slotId, slots.id))
      .innerJoin(offers, eq(bookings.offerId, offers.id))
      .where(
        and(eq(bookings.learnerId, learnerId), eq(bookings.status, 'Booked')),
      );

    if (activeBookings.length >= MAX_ACTIVE_BOOKINGS) {
      throw new BadRequestError(
        'You already have 3 active sessions.',
        'ACTIVE_SESSION_LIMIT_REACHED',
      );
    }

    // CHECK 5 — SCHEDULE OVERLAP (NewStart < ExistingEnd AND ExistingStart < NewEnd)
    const newStartMs = slotStart.getTime();
    const newEndMs = newStartMs + offer.durationMinutes * 60_000;

    for (const existing of activeBookings) {
      const existingStartMs = existing.slotStart.getTime();
      const existingEndMs =
        existingStartMs + existing.durationMinutes * 60_000;

      if (newStartMs < existingEndMs && existingStartMs < newEndMs) {
        throw new ConflictError(
          `This time slot overlaps with your booked session "${existing.offerTitle}".`,
          'SCHEDULE_OVERLAP',
        );
      }
    }

    // BOOKING SUCCESS WORKFLOW (atomic inside transaction)
    const bookingCode = generateBookingCode();

    const [createdBooking] = await tx
      .insert(bookings)
      .values({
        bookingCode,
        offerId: offer.id,
        slotId: slot.id,
        learnerId,
        mentorId: offer.mentorId,
        creditCost: offer.creditCost,
        status: 'Booked',
        refundAmount: 0,
      })
      .returning();

    await tx
      .update(slots)
      .set({ isBooked: true })
      .where(eq(slots.id, slot.id));

    await tx.insert(transactions).values({
      memberId: learnerId,
      bookingId: createdBooking.id,
      transactionType: 'Booking Deduction',
      amount: -offer.creditCost,
      description: `Booked "${offer.title}" (${bookingCode})`,
      idempotencyKey: `booking:${createdBooking.id}:deduction`,
    });

    const newBalance = currentBalance - offer.creditCost;

    return {
      id: createdBooking.id,
      bookingCode: createdBooking.bookingCode,
      offerId: createdBooking.offerId,
      slotId: createdBooking.slotId,
      learnerId: createdBooking.learnerId,
      mentorId: createdBooking.mentorId,
      skillTitle: offer.title,
      durationMinutes: offer.durationMinutes,
      startTime: slotStart.toISOString(),
      creditCost: createdBooking.creditCost,
      status: createdBooking.status,
      bookedAt: createdBooking.bookedAt.toISOString(),
      newBalance,
    };
  });
}

export async function getLearnerBookings(learnerId: string) {
  const rows = await db
    .select({
      id: bookings.id,
      bookingCode: bookings.bookingCode,
      offerId: bookings.offerId,
      slotId: bookings.slotId,
      learnerId: bookings.learnerId,
      mentorId: bookings.mentorId,
      skillTitle: offers.title,
      category: offers.category,
      level: offers.level,
      durationMinutes: offers.durationMinutes,
      mentorName: members.name,
      mentorAvatarUrl: members.avatarUrl,
      startTime: slots.startTime,
      creditCost: bookings.creditCost,
      status: bookings.status,
      bookedAt: bookings.bookedAt,
      completedAt: bookings.completedAt,
      cancelledAt: bookings.cancelledAt,
      refundAmount: bookings.refundAmount,
      reviewId: reviews.id,
      reviewRating: reviews.rating,
      reviewComment: reviews.comment,
    })
    .from(bookings)
    .innerJoin(offers, eq(bookings.offerId, offers.id))
    .innerJoin(slots, eq(bookings.slotId, slots.id))
    .innerJoin(members, eq(bookings.mentorId, members.id))
    .leftJoin(reviews, eq(reviews.bookingId, bookings.id))
    .where(eq(bookings.learnerId, learnerId))
    .orderBy(desc(bookings.bookedAt));

  const nowMs = Date.now();
  const twoHoursMs = FULL_REFUND_WINDOW_HOURS * 60 * 60 * 1000;

  return rows.map((r) => {
    const startMs = r.startTime.getTime();
    const isFullRefundWindow = startMs - nowMs >= twoHoursMs;
    const estimatedRefund =
      r.status === 'Booked'
        ? isFullRefundWindow
          ? r.creditCost
          : Math.floor(r.creditCost * 0.5)
        : r.refundAmount;

    return {
      id: r.id,
      bookingCode: r.bookingCode,
      offerId: r.offerId,
      slotId: r.slotId,
      learnerId: r.learnerId,
      mentorId: r.mentorId,
      skillTitle: r.skillTitle,
      category: r.category,
      level: r.level,
      durationMinutes: r.durationMinutes,
      mentorName: r.mentorName,
      mentorAvatarUrl: r.mentorAvatarUrl,
      startTime: r.startTime.toISOString(),
      endTime: new Date(startMs + r.durationMinutes * 60_000).toISOString(),
      creditCost: r.creditCost,
      status: r.status,
      bookedAt: r.bookedAt.toISOString(),
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
      cancelledAt: r.cancelledAt ? r.cancelledAt.toISOString() : null,
      refundAmount: r.refundAmount,
      estimatedRefund,
      isFullRefundWindow,
      review: r.reviewId
        ? {
            id: r.reviewId,
            rating: r.reviewRating!,
            comment: r.reviewComment,
          }
        : null,
    };
  });
}

export async function getMentorBookings(mentorId: string) {
  const rows = await db
    .select({
      id: bookings.id,
      bookingCode: bookings.bookingCode,
      offerId: bookings.offerId,
      slotId: bookings.slotId,
      learnerId: bookings.learnerId,
      mentorId: bookings.mentorId,
      skillTitle: offers.title,
      category: offers.category,
      durationMinutes: offers.durationMinutes,
      learnerName: members.name,
      learnerAvatarUrl: members.avatarUrl,
      startTime: slots.startTime,
      creditCost: bookings.creditCost,
      status: bookings.status,
      bookedAt: bookings.bookedAt,
      completedAt: bookings.completedAt,
      cancelledAt: bookings.cancelledAt,
    })
    .from(bookings)
    .innerJoin(offers, eq(bookings.offerId, offers.id))
    .innerJoin(slots, eq(bookings.slotId, slots.id))
    .innerJoin(members, eq(bookings.learnerId, members.id))
    .where(eq(bookings.mentorId, mentorId))
    .orderBy(asc(slots.startTime));

  const nowMs = Date.now();

  return rows.map((r) => {
    const startMs = r.startTime.getTime();
    const hasStarted = nowMs >= startMs;
    return {
      id: r.id,
      bookingCode: r.bookingCode,
      offerId: r.offerId,
      slotId: r.slotId,
      learnerId: r.learnerId,
      mentorId: r.mentorId,
      skillTitle: r.skillTitle,
      category: r.category,
      durationMinutes: r.durationMinutes,
      learnerName: r.learnerName,
      learnerAvatarUrl: r.learnerAvatarUrl,
      startTime: r.startTime.toISOString(),
      endTime: new Date(startMs + r.durationMinutes * 60_000).toISOString(),
      creditCost: r.creditCost,
      status: r.status,
      bookedAt: r.bookedAt.toISOString(),
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
      cancelledAt: r.cancelledAt ? r.cancelledAt.toISOString() : null,
      hasStarted,
      canComplete: r.status === 'Booked' && hasStarted,
    };
  });
}

export async function cancelBooking(bookingId: string, actorMemberId: string) {
  return await db.transaction(async (tx) => {
    const now = new Date();

    const bookingLock = await tx.execute<{
      id: string;
      booking_code: string;
      offer_id: string;
      slot_id: string;
      learner_id: string;
      mentor_id: string;
      credit_cost: number;
      status: 'Booked' | 'Completed' | 'Cancelled';
    }>(
      sql`SELECT id, booking_code, offer_id, slot_id, learner_id, mentor_id, credit_cost, status
          FROM bookings WHERE id = ${bookingId} FOR UPDATE`,
    );

    const booking = bookingLock.rows[0];
    if (!booking) {
      throw new NotFoundError('Booking not found.');
    }

    if (booking.learner_id !== actorMemberId) {
      throw new ForbiddenError('Only the learner can cancel this booking.');
    }

    if (booking.status === 'Completed') {
      throw new BadRequestError(
        'Completed sessions cannot be cancelled.',
        'CANNOT_CANCEL_COMPLETED',
      );
    }

    if (booking.status === 'Cancelled') {
      throw new BadRequestError(
        'This session has already been cancelled.',
        'ALREADY_CANCELLED',
      );
    }

    const [slot] = await tx
      .select()
      .from(slots)
      .where(eq(slots.id, booking.slot_id))
      .limit(1);

    const [offer] = await tx
      .select()
      .from(offers)
      .where(eq(offers.id, booking.offer_id))
      .limit(1);

    if (!slot || !offer) {
      throw new NotFoundError('Associated session details not found.');
    }

    // Server-side refund calculation using actual server time
    const twoHoursMs = FULL_REFUND_WINDOW_HOURS * 60 * 60 * 1000;
    const timeUntilStartMs = slot.startTime.getTime() - now.getTime();
    const isFullRefund = timeUntilStartMs >= twoHoursMs;
    const refundAmount = isFullRefund
      ? booking.credit_cost
      : Math.floor(booking.credit_cost * 0.5);

    await tx
      .update(bookings)
      .set({
        status: 'Cancelled',
        cancelledAt: now,
        refundAmount,
      })
      .where(eq(bookings.id, booking.id));

    // Reopen the previously reserved slot
    await tx
      .update(slots)
      .set({ isBooked: false })
      .where(eq(slots.id, booking.slot_id));

    // Record idempotent refund transaction in ledger
    await tx.insert(transactions).values({
      memberId: booking.learner_id,
      bookingId: booking.id,
      transactionType: 'Cancellation Refund',
      amount: refundAmount,
      description: isFullRefund
        ? `Full refund (cancelled >= 2h before start) for "${offer.title}" (${booking.booking_code})`
        : `50% partial refund (cancelled < 2h before start) for "${offer.title}" (${booking.booking_code})`,
      idempotencyKey: `booking:${booking.id}:refund`,
    });

    const [member] = await tx
      .select({ startingCredits: members.startingCredits })
      .from(members)
      .where(eq(members.id, booking.learner_id))
      .limit(1);

    const [txAgg] = await tx
      .select({
        ledgerSum: sql<number>`COALESCE(SUM(${transactions.amount}), 0)::int`,
      })
      .from(transactions)
      .where(eq(transactions.memberId, booking.learner_id));

    const newBalance =
      (member?.startingCredits ?? 10) + Number(txAgg?.ledgerSum ?? 0);

    return {
      id: booking.id,
      bookingCode: booking.booking_code,
      status: 'Cancelled' as const,
      refundAmount,
      refundRule: isFullRefund ? 'FULL_100' : 'PARTIAL_50',
      cancelledAt: now.toISOString(),
      newBalance,
      message: `Session cancelled. ${refundAmount} ${refundAmount === 1 ? 'credit' : 'credits'} refunded.`,
    };
  });
}

export async function completeBooking(
  bookingId: string,
  actorMemberId: string,
) {
  return await db.transaction(async (tx) => {
    const now = new Date();

    const bookingLock = await tx.execute<{
      id: string;
      booking_code: string;
      offer_id: string;
      slot_id: string;
      learner_id: string;
      mentor_id: string;
      credit_cost: number;
      status: 'Booked' | 'Completed' | 'Cancelled';
    }>(
      sql`SELECT id, booking_code, offer_id, slot_id, learner_id, mentor_id, credit_cost, status
          FROM bookings WHERE id = ${bookingId} FOR UPDATE`,
    );

    const booking = bookingLock.rows[0];
    if (!booking) {
      throw new NotFoundError('Booking not found.');
    }

    if (booking.mentor_id !== actorMemberId) {
      throw new ForbiddenError(
        'Only the mentor of this offer can mark the session as completed.',
      );
    }

    if (booking.status === 'Cancelled') {
      throw new BadRequestError(
        'Cancelled sessions cannot be marked as completed.',
        'CANNOT_COMPLETE_CANCELLED',
      );
    }

    if (booking.status === 'Completed') {
      throw new BadRequestError(
        'This session has already been completed.',
        'ALREADY_COMPLETED',
      );
    }

    const [slot] = await tx
      .select()
      .from(slots)
      .where(eq(slots.id, booking.slot_id))
      .limit(1);

    const [offer] = await tx
      .select()
      .from(offers)
      .where(eq(offers.id, booking.offer_id))
      .limit(1);

    if (!slot || !offer) {
      throw new NotFoundError('Associated session details not found.');
    }

    if (now.getTime() < slot.startTime.getTime()) {
      throw new BadRequestError(
        'Cannot complete a session before its scheduled start time.',
        'SESSION_NOT_STARTED',
      );
    }

    await tx
      .update(bookings)
      .set({
        status: 'Completed',
        completedAt: now,
      })
      .where(eq(bookings.id, booking.id));

    await tx.insert(transactions).values({
      memberId: booking.mentor_id,
      bookingId: booking.id,
      transactionType: 'Session Earning',
      amount: booking.credit_cost,
      description: `Earned credits for mentoring "${offer.title}" (${booking.booking_code})`,
      idempotencyKey: `booking:${booking.id}:earning`,
    });

    const [mentor] = await tx
      .select({ startingCredits: members.startingCredits })
      .from(members)
      .where(eq(members.id, booking.mentor_id))
      .limit(1);

    const [txAgg] = await tx
      .select({
        ledgerSum: sql<number>`COALESCE(SUM(${transactions.amount}), 0)::int`,
      })
      .from(transactions)
      .where(eq(transactions.memberId, booking.mentor_id));

    const newMentorBalance =
      (mentor?.startingCredits ?? 10) + Number(txAgg?.ledgerSum ?? 0);

    return {
      id: booking.id,
      bookingCode: booking.booking_code,
      status: 'Completed' as const,
      creditsEarned: booking.credit_cost,
      completedAt: now.toISOString(),
      newMentorBalance,
      message: 'Session completed. Credits transferred successfully.',
    };
  });
}

export async function submitReview(
  bookingId: string,
  actorMemberId: string,
  input: CreateReviewInput,
) {
  return await db.transaction(async (tx) => {
    const bookingLock = await tx.execute<{
      id: string;
      offer_id: string;
      learner_id: string;
      mentor_id: string;
      status: 'Booked' | 'Completed' | 'Cancelled';
    }>(
      sql`SELECT id, offer_id, learner_id, mentor_id, status
          FROM bookings WHERE id = ${bookingId} FOR UPDATE`,
    );

    const booking = bookingLock.rows[0];
    if (!booking) {
      throw new NotFoundError('Booking not found.');
    }

    if (booking.learner_id !== actorMemberId) {
      throw new ForbiddenError(
        'Only the learner who attended this session can submit a rating.',
      );
    }

    if (booking.status !== 'Completed') {
      throw new BadRequestError(
        'Ratings can only be submitted after the session is completed.',
        'SESSION_NOT_COMPLETED',
      );
    }

    const [existingReview] = await tx
      .select({ id: reviews.id })
      .from(reviews)
      .where(eq(reviews.bookingId, booking.id))
      .limit(1);

    if (existingReview) {
      throw new ConflictError(
        'You have already submitted a rating for this session.',
        'DUPLICATE_REVIEW',
      );
    }

    const [createdReview] = await tx
      .insert(reviews)
      .values({
        bookingId: booking.id,
        offerId: booking.offer_id,
        learnerId: booking.learner_id,
        mentorId: booking.mentor_id,
        rating: input.rating,
        comment: input.comment ?? null,
      })
      .returning();

    // Immediately recalculate offer average rating & rating count atomically
    const [offerRow] = await tx
      .select({
        seedRatingSum: offers.seedRatingSum,
        seedRatingCount: offers.seedRatingCount,
      })
      .from(offers)
      .where(eq(offers.id, booking.offer_id))
      .limit(1);

    const [reviewAgg] = await tx
      .select({
        reviewSum: sql<number>`COALESCE(SUM(${reviews.rating}), 0)::int`,
        reviewCount: sql<number>`COUNT(*)::int`,
      })
      .from(reviews)
      .where(eq(reviews.offerId, booking.offer_id));

    const totalSum =
      (offerRow?.seedRatingSum ?? 0) + Number(reviewAgg?.reviewSum ?? 0);
    const totalCount =
      (offerRow?.seedRatingCount ?? 0) + Number(reviewAgg?.reviewCount ?? 0);
    const newAverage =
      totalCount > 0 ? (totalSum / totalCount).toFixed(2) : '0.00';

    await tx
      .update(offers)
      .set({
        averageRating: newAverage,
        ratingCount: totalCount,
        updatedAt: new Date(),
      })
      .where(eq(offers.id, booking.offer_id));

    return {
      review: {
        id: createdReview.id,
        bookingId: createdReview.bookingId,
        offerId: createdReview.offerId,
        rating: createdReview.rating,
        comment: createdReview.comment,
        createdAt: createdReview.createdAt.toISOString(),
      },
      offerRating: {
        averageRating: Number(newAverage),
        ratingCount: totalCount,
      },
      message: 'Rating submitted successfully!',
    };
  });
}
