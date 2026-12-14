import 'dotenv/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { eq } from 'drizzle-orm';
import { createApp } from '../src/server/app.ts';
import { db, pool } from '../src/db/index.ts';
import { bookings, reviews, slots, transactions } from '../src/db/schema.ts';

process.env['NODE_ENV'] = 'test';
process.env['DEMO_MODE'] = 'true';

const app = createApp();

interface MemberFixture {
  id: string;
  name: string;
  email: string;
  currentBalance: number;
}

interface OfferFixture {
  id: string;
  mentorId: string;
  title: string;
  creditCost: number;
  durationMinutes: number;
  isFullyBooked: boolean;
}

async function resetAndLoadFixtures() {
  const resetRes = await request(app).post('/api/demo/reset');
  expect(resetRes.status).toBe(200);

  const membersRes = await request(app).get('/api/members');
  expect(membersRes.status).toBe(200);
  const membersList: MemberFixture[] = membersRes.body.members;

  const offersRes = await request(app).get('/api/offers?limit=100');
  expect(offersRes.status).toBe(200);
  const offersList: OfferFixture[] = offersRes.body.items;

  const byName = (name: string) => {
    const found = membersList.find((m) => m.name === name);
    if (!found) throw new Error(`Member not found: ${name}`);
    return found;
  };

  return {
    members: membersList,
    offers: offersList,
    aarav: byName('Aarav Sharma'),
    priya: byName('Priya Nair'),
    rohan: byName('Rohan Verma'),
    ananya: byName('Ananya Iyer'),
    kabir: byName('Kabir Das'),
  };
}

async function getOfferDetail(offerId: string) {
  const res = await request(app).get(`/api/offers/${offerId}`);
  expect(res.status).toBe(200);
  return res.body.offer as {
    id: string;
    mentorId: string;
    creditCost: number;
    durationMinutes: number;
    averageRating: number;
    ratingCount: number;
    slots: Array<{
      id: string;
      startTime: string;
      isBooked: boolean;
      isPast: boolean;
      isAvailable: boolean;
      minutesUntilStart: number;
    }>;
  };
}

describe('SkillSwap Backend Business Logic & Integrity Suite (30 Scenarios)', () => {
  afterAll(async () => {
    // Restore clean seeded demo state after tests complete
    await request(app).post('/api/demo/reset');
    await pool.end();
  });

  beforeEach(async () => {
    await request(app).post('/api/demo/reset');
  });

  // =========================================================================
  // BOOKING TESTS (1 - 9)
  // =========================================================================

  it('1 & 8. Successful booking creates unique booking code and deducts exact credits', async () => {
    const { priya, offers } = await resetAndLoadFixtures();
    const targetOffer = offers.find(
      (o) => o.title === 'Full-Stack TypeScript & PostgreSQL Fundamentals',
    )!;
    const detail = await getOfferDetail(targetOffer.id);
    const futureSlot = detail.slots.find((s) => s.isAvailable && s.minutesUntilStart > 180)!;

    const res = await request(app)
      .post('/api/bookings')
      .set('x-member-id', priya.id)
      .send({ offerId: targetOffer.id, slotId: futureSlot.id });

    expect(res.status).toBe(201);
    expect(res.body.booking.bookingCode).toMatch(/^SS-\d{4}-[A-F0-9]{6}$/);
    expect(res.body.booking.creditCost).toBe(3);
    expect(res.body.booking.newBalance).toBe(7);

    const walletRes = await request(app).get(`/api/wallet/${priya.id}`);
    expect(walletRes.status).toBe(200);
    expect(walletRes.body.currentBalance).toBe(7);
    expect(walletRes.body.spentCredits).toBe(3);
  });

  it('2. Self-booking is rejected', async () => {
    const { aarav, offers } = await resetAndLoadFixtures();
    const ownOffer = offers.find((o) => o.mentorId === aarav.id && !o.isFullyBooked)!;
    const detail = await getOfferDetail(ownOffer.id);
    const openSlot = detail.slots.find((s) => s.isAvailable)!;

    const res = await request(app)
      .post('/api/bookings')
      .set('x-member-id', aarav.id)
      .send({ offerId: ownOffer.id, slotId: openSlot.id });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('SELF_BOOKING_FORBIDDEN');
  });

  it('3. Insufficient credits is rejected', async () => {
    const { priya, offers } = await resetAndLoadFixtures();
    // Book two 5-credit / 4-credit sessions to drain balance below 5
    const kabirOffer5 = offers.find(
      (o) => o.title === 'Startup Financial Modeling & Unit Economics',
    )!;
    const ananyaOffer4 = offers.find(
      (o) => o.title === 'Linear Algebra & Probability Problem Solving',
    )!;
    const rohanOffer4 = offers.find(
      (o) => o.title === 'Modern Music Production & Mixing in Ableton',
    )!;

    const kDetail = await getOfferDetail(kabirOffer5.id);
    const aDetail = await getOfferDetail(ananyaOffer4.id);
    const rDetail = await getOfferDetail(rohanOffer4.id);

    // Spend 5 + 4 = 9 credits -> 1 credit left
    const b1 = await request(app)
      .post('/api/bookings')
      .set('x-member-id', priya.id)
      .send({
        offerId: kabirOffer5.id,
        slotId: kDetail.slots.find((s) => s.isAvailable && s.minutesUntilStart > 300)!.id,
      });
    expect(b1.status).toBe(201);

    const b2 = await request(app)
      .post('/api/bookings')
      .set('x-member-id', priya.id)
      .send({
        offerId: ananyaOffer4.id,
        slotId: aDetail.slots.find((s) => s.isAvailable && s.minutesUntilStart > 500)!.id,
      });
    expect(b2.status).toBe(201);

    // Attempt 4-credit booking with only 1 credit left
    const b3 = await request(app)
      .post('/api/bookings')
      .set('x-member-id', priya.id)
      .send({
        offerId: rohanOffer4.id,
        slotId: rDetail.slots.find((s) => s.isAvailable && s.minutesUntilStart > 1000)!.id,
      });
    expect(b3.status).toBe(400);
    expect(b3.body.code).toBe('INSUFFICIENT_CREDITS');
  });

  it('4. Fully booked offer / occupied slot is rejected', async () => {
    const { priya, offers } = await resetAndLoadFixtures();
    const fullOffer = offers.find((o) => o.isFullyBooked)!;
    const detail = await getOfferDetail(fullOffer.id);
    expect(detail.slots.length).toBeGreaterThan(0);

    const res = await request(app)
      .post('/api/bookings')
      .set('x-member-id', priya.id)
      .send({ offerId: fullOffer.id, slotId: detail.slots[0].id });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('SLOT_ALREADY_BOOKED');
  });

  it('5. Past slot booking is rejected', async () => {
    const { priya, offers } = await resetAndLoadFixtures();
    const offerWithPast = offers.find(
      (o) => o.title === 'Technical Interview & DSA Whiteboard Practice',
    )!;
    const detail = await getOfferDetail(offerWithPast.id);
    const pastSlot = detail.slots.find((s) => s.isPast)!;
    expect(pastSlot).toBeDefined();

    const res = await request(app)
      .post('/api/bookings')
      .set('x-member-id', priya.id)
      .send({ offerId: offerWithPast.id, slotId: pastSlot.id });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('SLOT_IN_PAST');
  });

  it('6. Three active sessions limit rejects 4th active booking', async () => {
    const { ananya, offers } = await resetAndLoadFixtures();
    // Pick 4 cheap non-overlapping offers (1+1+2+2 = 6 credits <= 10)
    const offerA = offers.find((o) => o.title === 'Acoustic Guitar Fingerstyle Essentials')!; // 1 cr
    const offerB = offers.find((o) => o.title === 'Mobility, Posture & Bodyweight Strength Coaching')!; // 1 cr
    const offerC = offers.find((o) => o.title === 'UI Typography & Visual Hierarchy Clinic')!; // 2 cr
    const offerD = offers.find((o) => o.title === 'Technical Interview & DSA Whiteboard Practice')!; // 2 cr

    const [dA, dB, dC, dD] = await Promise.all([
      getOfferDetail(offerA.id),
      getOfferDetail(offerB.id),
      getOfferDetail(offerC.id),
      getOfferDetail(offerD.id),
    ]);

    const r1 = await request(app)
      .post('/api/bookings')
      .set('x-member-id', ananya.id)
      .send({ offerId: offerA.id, slotId: dA.slots.find((s) => s.isAvailable && s.minutesUntilStart > 200)!.id });
    expect(r1.status).toBe(201);

    const r2 = await request(app)
      .post('/api/bookings')
      .set('x-member-id', ananya.id)
      .send({ offerId: offerB.id, slotId: dB.slots.find((s) => s.isAvailable && s.minutesUntilStart > 1500)!.id });
    expect(r2.status).toBe(201);

    const r3 = await request(app)
      .post('/api/bookings')
      .set('x-member-id', ananya.id)
      .send({ offerId: offerC.id, slotId: dC.slots.find((s) => s.isAvailable && s.minutesUntilStart > 3000)!.id });
    expect(r3.status).toBe(201);

    const r4 = await request(app)
      .post('/api/bookings')
      .set('x-member-id', ananya.id)
      .send({ offerId: offerD.id, slotId: dD.slots.find((s) => s.isAvailable && s.minutesUntilStart > 4000)!.id });
    expect(r4.status).toBe(400);
    expect(r4.body.code).toBe('ACTIVE_SESSION_LIMIT_REACHED');
  });

  it('7. Overlapping session interval is rejected', async () => {
    const { kabir, aarav, priya } = await resetAndLoadFixtures();

    const baseTime = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const overlapTime = new Date(baseTime.getTime() + 30 * 60 * 1000); // Overlaps 60-min slot!

    const create1 = await request(app)
      .post('/api/offers')
      .set('x-member-id', aarav.id)
      .send({
        title: 'Overlap Test Session A',
        category: 'Programming',
        level: 'Beginner',
        durationMinutes: 60,
        creditCost: 2,
        slots: [baseTime.toISOString()],
      });
    expect(create1.status).toBe(201);

    const create2 = await request(app)
      .post('/api/offers')
      .set('x-member-id', priya.id)
      .send({
        title: 'Overlap Test Session B',
        category: 'Design',
        level: 'Beginner',
        durationMinutes: 60,
        creditCost: 2,
        slots: [overlapTime.toISOString()],
      });
    expect(create2.status).toBe(201);

    const book1 = await request(app)
      .post('/api/bookings')
      .set('x-member-id', kabir.id)
      .send({
        offerId: create1.body.offer.id,
        slotId: create1.body.offer.slots[0].id,
      });
    expect(book1.status).toBe(201);

    const book2 = await request(app)
      .post('/api/bookings')
      .set('x-member-id', kabir.id)
      .send({
        offerId: create2.body.offer.id,
        slotId: create2.body.offer.slots[0].id,
      });
    expect(book2.status).toBe(409);
    expect(book2.body.code).toBe('SCHEDULE_OVERLAP');
  });

  it('9. Simultaneous booking requests cannot reserve the same slot twice', async () => {
    const { priya, rohan, ananya, offers } = await resetAndLoadFixtures();
    const targetOffer = offers.find(
      (o) => o.title === 'Full-Stack TypeScript & PostgreSQL Fundamentals',
    )!;
    const detail = await getOfferDetail(targetOffer.id);
    const openSlot = detail.slots.find((s) => s.isAvailable && s.minutesUntilStart > 300)!;

    const results = await Promise.all([
      request(app)
        .post('/api/bookings')
        .set('x-member-id', priya.id)
        .send({ offerId: targetOffer.id, slotId: openSlot.id }),
      request(app)
        .post('/api/bookings')
        .set('x-member-id', rohan.id)
        .send({ offerId: targetOffer.id, slotId: openSlot.id }),
      request(app)
        .post('/api/bookings')
        .set('x-member-id', ananya.id)
        .send({ offerId: targetOffer.id, slotId: openSlot.id }),
    ]);

    const successes = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);

    expect(successes.length).toBe(1);
    expect(conflicts.length).toBe(2);
  });

  // =========================================================================
  // CANCELLATION TESTS (10 - 14)
  // =========================================================================

  it('10, 12, 13. Cancellation >= 2h gives 100% refund, reopens slot, and prevents double cancel', async () => {
    const { priya, offers } = await resetAndLoadFixtures();
    const offer3 = offers.find(
      (o) => o.title === 'Full-Stack TypeScript & PostgreSQL Fundamentals',
    )!;
    const detail = await getOfferDetail(offer3.id);
    const farSlot = detail.slots.find((s) => s.isAvailable && s.minutesUntilStart >= 180)!;

    const bookRes = await request(app)
      .post('/api/bookings')
      .set('x-member-id', priya.id)
      .send({ offerId: offer3.id, slotId: farSlot.id });
    expect(bookRes.status).toBe(201);
    const bookingId = bookRes.body.booking.id;

    // Cancel >= 2h before start
    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('x-member-id', priya.id);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.refundAmount).toBe(3);
    expect(cancelRes.body.newBalance).toBe(10);

    // Second cancel must fail
    const secondCancel = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('x-member-id', priya.id);
    expect(secondCancel.status).toBe(400);
    expect(secondCancel.body.code).toBe('ALREADY_CANCELLED');

    // Slot must be reopened
    const afterDetail = await getOfferDetail(offer3.id);
    const reopenedSlot = afterDetail.slots.find((s) => s.id === farSlot.id)!;
    expect(reopenedSlot.isBooked).toBe(false);
    expect(reopenedSlot.isAvailable).toBe(true);
  });

  it('11. Cancellation < 2h gives 50% rounded down (3->1 and 5->2)', async () => {
    const { priya, rohan, offers } = await resetAndLoadFixtures();

    // 3-credit booking < 2h -> refund 1
    const offer3 = offers.find(
      (o) => o.title === 'Full-Stack TypeScript & PostgreSQL Fundamentals',
    )!;
    const d3 = await getOfferDetail(offer3.id);
    const nearSlot3 = d3.slots.find(
      (s) => s.isAvailable && s.minutesUntilStart > 10 && s.minutesUntilStart < 115,
    )!;

    const b3 = await request(app)
      .post('/api/bookings')
      .set('x-member-id', priya.id)
      .send({ offerId: offer3.id, slotId: nearSlot3.id });
    expect(b3.status).toBe(201);

    const c3 = await request(app)
      .post(`/api/bookings/${b3.body.booking.id}/cancel`)
      .set('x-member-id', priya.id);
    expect(c3.status).toBe(200);
    expect(c3.body.refundAmount).toBe(1);
    expect(c3.body.newBalance).toBe(8);

    // 5-credit booking < 2h -> refund 2
    const offer5 = offers.find(
      (o) => o.title === 'Startup Financial Modeling & Unit Economics',
    )!;
    const d5 = await getOfferDetail(offer5.id);
    const nearSlot5 = d5.slots.find(
      (s) => s.isAvailable && s.minutesUntilStart > 10 && s.minutesUntilStart < 115,
    )!;

    const b5 = await request(app)
      .post('/api/bookings')
      .set('x-member-id', rohan.id)
      .send({ offerId: offer5.id, slotId: nearSlot5.id });
    expect(b5.status).toBe(201);

    const c5 = await request(app)
      .post(`/api/bookings/${b5.body.booking.id}/cancel`)
      .set('x-member-id', rohan.id);
    expect(c5.status).toBe(200);
    expect(c5.body.refundAmount).toBe(2);
    expect(c5.body.newBalance).toBe(7);
  });

  // =========================================================================
  // COMPLETION & RATING TESTS (14 - 22)
  // =========================================================================

  it('15 & 16. Future sessions and cancelled sessions cannot be completed', async () => {
    const { aarav, priya, offers } = await resetAndLoadFixtures();
    const offer3 = offers.find(
      (o) => o.title === 'Full-Stack TypeScript & PostgreSQL Fundamentals',
    )!;
    const detail = await getOfferDetail(offer3.id);
    const futureSlot = detail.slots.find((s) => s.isAvailable && s.minutesUntilStart > 200)!;

    const bookRes = await request(app)
      .post('/api/bookings')
      .set('x-member-id', priya.id)
      .send({ offerId: offer3.id, slotId: futureSlot.id });
    const bookingId = bookRes.body.booking.id;

    // 15. Future session cannot be completed
    const compFuture = await request(app)
      .post(`/api/bookings/${bookingId}/complete`)
      .set('x-member-id', aarav.id);
    expect(compFuture.status).toBe(400);
    expect(compFuture.body.code).toBe('SESSION_NOT_STARTED');

    // Cancel it, move slot to past, and verify cancelled session still cannot be completed
    await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('x-member-id', priya.id);

    await db
      .update(slots)
      .set({ startTime: new Date(Date.now() - 30 * 60 * 1000) })
      .where(eq(slots.id, futureSlot.id));

    // 16. Cancelled session cannot be completed
    const compCancelled = await request(app)
      .post(`/api/bookings/${bookingId}/complete`)
      .set('x-member-id', aarav.id);
    expect(compCancelled.status).toBe(400);
    expect(compCancelled.body.code).toBe('CANNOT_COMPLETE_CANCELLED');
  });

  it('14, 17, 18, 19, 20, 21, 22. Completion credit transfer, duplicate prevention, no cancel after complete, and rating recalculation', async () => {
    const { priya, rohan, offers } = await resetAndLoadFixtures();
    // Pick a 0-rating offer owned by Priya so average rating recalculation is crystal-clear
    const freshOffer = offers.find(
      (o) => o.title === 'Public Speaking & Pitch Deck Storytelling',
    )!;
    const detail = await getOfferDetail(freshOffer.id);
    const slot = detail.slots.find((s) => s.isAvailable && s.minutesUntilStart > 200)!;

    const bookRes = await request(app)
      .post('/api/bookings')
      .set('x-member-id', rohan.id)
      .send({ offerId: freshOffer.id, slotId: slot.id });
    expect(bookRes.status).toBe(201);
    const bookingId = bookRes.body.booking.id;

    // 19. Rating cannot be submitted before completion
    const preRating = await request(app)
      .post(`/api/bookings/${bookingId}/review`)
      .set('x-member-id', rohan.id)
      .send({ rating: 5, comment: 'Too early' });
    expect(preRating.status).toBe(400);
    expect(preRating.body.code).toBe('SESSION_NOT_COMPLETED');

    // Advance slot start time into the past so server time >= start time
    await db
      .update(slots)
      .set({ startTime: new Date(Date.now() - 15 * 60 * 1000) })
      .where(eq(slots.id, slot.id));

    // 17. Complete session -> transfers +3 credits to Priya
    const compRes = await request(app)
      .post(`/api/bookings/${bookingId}/complete`)
      .set('x-member-id', priya.id);
    expect(compRes.status).toBe(200);
    expect(compRes.body.creditsEarned).toBe(3);
    expect(compRes.body.newMentorBalance).toBe(13);

    // 18. Duplicate completion rejected and does not award duplicate credits
    const dupComp = await request(app)
      .post(`/api/bookings/${bookingId}/complete`)
      .set('x-member-id', priya.id);
    expect(dupComp.status).toBe(400);
    expect(dupComp.body.code).toBe('ALREADY_COMPLETED');

    const priyaWallet = await request(app).get(`/api/wallet/${priya.id}`);
    expect(priyaWallet.body.currentBalance).toBe(13);
    expect(priyaWallet.body.earnedCredits).toBe(3);

    // 14. Completed session cannot be cancelled
    const cancelCompleted = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('x-member-id', rohan.id);
    expect(cancelCompleted.status).toBe(400);
    expect(cancelCompleted.body.code).toBe('CANNOT_CANCEL_COMPLETED');

    // 20. Rating must be between 1 and 5
    const invalidRatingLow = await request(app)
      .post(`/api/bookings/${bookingId}/review`)
      .set('x-member-id', rohan.id)
      .send({ rating: 0 });
    expect(invalidRatingLow.status).toBe(400);

    const invalidRatingHigh = await request(app)
      .post(`/api/bookings/${bookingId}/review`)
      .set('x-member-id', rohan.id)
      .send({ rating: 6 });
    expect(invalidRatingHigh.status).toBe(400);

    // 22. Valid rating recalculates offer average rating immediately
    const validRating = await request(app)
      .post(`/api/bookings/${bookingId}/review`)
      .set('x-member-id', rohan.id)
      .send({ rating: 4, comment: 'Clear storytelling frameworks!' });
    expect(validRating.status).toBe(201);
    expect(validRating.body.offerRating.averageRating).toBe(4);
    expect(validRating.body.offerRating.ratingCount).toBe(1);

    const updatedOffer = await getOfferDetail(freshOffer.id);
    expect(updatedOffer.averageRating).toBe(4);
    expect(updatedOffer.ratingCount).toBe(1);

    // 21. Duplicate rating rejected
    const dupRating = await request(app)
      .post(`/api/bookings/${bookingId}/review`)
      .set('x-member-id', rohan.id)
      .send({ rating: 5 });
    expect(dupRating.status).toBe(409);
    expect(dupRating.body.code).toBe('DUPLICATE_REVIEW');
  });

  // =========================================================================
  // WALLET INTEGRITY TESTS (23 - 27)
  // =========================================================================

  it('23-27. Starting balance is 10, every mutation matches ledger, and 10 + SUM(tx) === balance', async () => {
    const { members, aarav, priya, offers } = await resetAndLoadFixtures();

    // 23. Every member starts with 10 credits & empty ledger
    for (const m of members) {
      const w = await request(app).get(`/api/wallet/${m.id}`);
      expect(w.status).toBe(200);
      expect(w.body.startingBalance).toBe(10);
      expect(w.body.currentBalance).toBe(10);
      expect(w.body.transactions).toHaveLength(0);
    }

    const offer3 = offers.find(
      (o) => o.title === 'Full-Stack TypeScript & PostgreSQL Fundamentals',
    )!;
    const detail = await getOfferDetail(offer3.id);
    const [slot1, slot2] = detail.slots.filter(
      (s) => s.isAvailable && s.minutesUntilStart > 200,
    );

    // Booking 1: book (-3) then cancel >=2h (+3)
    const b1 = await request(app)
      .post('/api/bookings')
      .set('x-member-id', priya.id)
      .send({ offerId: offer3.id, slotId: slot1.id });
    expect(b1.status).toBe(201);
    await request(app)
      .post(`/api/bookings/${b1.body.booking.id}/cancel`)
      .set('x-member-id', priya.id);

    // Booking 2: book (-3) then complete (+3 to Aarav)
    const b2 = await request(app)
      .post('/api/bookings')
      .set('x-member-id', priya.id)
      .send({ offerId: offer3.id, slotId: slot2.id });
    expect(b2.status).toBe(201);

    await db
      .update(slots)
      .set({ startTime: new Date(Date.now() - 10 * 60 * 1000) })
      .where(eq(slots.id, slot2.id));

    await request(app)
      .post(`/api/bookings/${b2.body.booking.id}/complete`)
      .set('x-member-id', aarav.id);

    // Check Priya's ledger & invariant: 10 + (-3 + 3 - 3) = 7
    const priyaW = await request(app).get(`/api/wallet/${priya.id}`);
    const priyaSum = priyaW.body.transactions.reduce(
      (acc: number, t: { amount: number }) => acc + t.amount,
      0,
    );
    expect(priyaW.body.startingBalance + priyaSum).toBe(priyaW.body.currentBalance);
    expect(priyaW.body.currentBalance).toBe(7);

    // Check Aarav's ledger & invariant: 10 + (+3) = 13
    const aaravW = await request(app).get(`/api/wallet/${aarav.id}`);
    const aaravSum = aaravW.body.transactions.reduce(
      (acc: number, t: { amount: number }) => acc + t.amount,
      0,
    );
    expect(aaravW.body.startingBalance + aaravSum).toBe(aaravW.body.currentBalance);
    expect(aaravW.body.currentBalance).toBe(13);
  });

  // =========================================================================
  // RESET TESTS (28 - 30)
  // =========================================================================

  it('28, 29, 30. Reset restores all 5 members, offers & slots, and removes bookings, transactions & reviews', async () => {
    const { aarav, priya, offers } = await resetAndLoadFixtures();
    const offer = offers.find(
      (o) => o.title === 'Full-Stack TypeScript & PostgreSQL Fundamentals',
    )!;
    const detail = await getOfferDetail(offer.id);
    const slot = detail.slots.find((s) => s.isAvailable && s.minutesUntilStart > 200)!;

    // Mutate state: create booking, complete, submit review
    const b = await request(app)
      .post('/api/bookings')
      .set('x-member-id', priya.id)
      .send({ offerId: offer.id, slotId: slot.id });
    await db
      .update(slots)
      .set({ startTime: new Date(Date.now() - 5 * 60 * 1000) })
      .where(eq(slots.id, slot.id));
    await request(app)
      .post(`/api/bookings/${b.body.booking.id}/complete`)
      .set('x-member-id', aarav.id);
    await request(app)
      .post(`/api/bookings/${b.body.booking.id}/review`)
      .set('x-member-id', priya.id)
      .send({ rating: 5, comment: 'Great session!' });

    // Execute reset
    const resetRes = await request(app).post('/api/demo/reset');
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.membersCount).toBe(5);
    expect(resetRes.body.offersCount).toBeGreaterThanOrEqual(12);
    expect(resetRes.body.slotsCount).toBeGreaterThan(0);

    // Verify all 5 members restored with 10 credits
    const membersAfter = await request(app).get('/api/members');
    expect(membersAfter.body.members).toHaveLength(5);
    for (const m of membersAfter.body.members) {
      expect(m.currentBalance).toBe(10);
    }

    // Verify bookings, transactions, and reviews tables are completely cleared
    const [bRows, tRows, rRows] = await Promise.all([
      db.select().from(bookings),
      db.select().from(transactions),
      db.select().from(reviews),
    ]);
    expect(bRows).toHaveLength(0);
    expect(tRows).toHaveLength(0);
    expect(rRows).toHaveLength(0);
  });
});
