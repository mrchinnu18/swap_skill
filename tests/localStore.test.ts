import { beforeEach, describe, expect, it } from 'vitest';
import { ApiError, STORAGE_KEY, localStore } from '../src/lib/localStore.ts';
import { SKILL_CATEGORIES, SKILL_LEVELS } from '../src/shared/constants.ts';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

describe('SkillSwap localStorage Engine (skillswap_data_v1)', () => {
  beforeEach(() => {
    const storage = new MemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      value: storage,
      configurable: true,
      writable: true,
    });
    localStore.resetDemo();
  });

  it('seeds 5 members, >= 14 diverse offers, ledger integrity, and all required test scenarios', () => {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    expect(raw).toBeTruthy();

    const { members } = localStore.getMembers();
    expect(members).toHaveLength(5);

    // Ledger math integrity: 10 + sum(ledger) === currentBalance for every member
    for (const member of members) {
      const wallet = localStore.getWallet(member.id);
      expect(wallet.startingBalance).toBe(10);
      expect(wallet.startingBalance + wallet.ledgerSum).toBe(
        wallet.currentBalance,
      );
      expect(wallet.currentBalance).toBe(member.currentBalance);
    }

    const { items: offers } = localStore.getOffers({});
    expect(offers.length).toBeGreaterThanOrEqual(14);

    // All 8 categories and 3 levels covered
    const categories = new Set(offers.map((o) => o.category));
    for (const cat of SKILL_CATEGORIES) {
      expect(categories.has(cat)).toBe(true);
    }
    const levels = new Set(offers.map((o) => o.level));
    for (const lvl of SKILL_LEVELS) {
      expect(levels.has(lvl)).toBe(true);
    }

    // Durations 30 or 60 mins, credit costs 1..5
    for (const offer of offers) {
      expect([30, 60]).toContain(offer.durationMinutes);
      expect(offer.creditCost).toBeGreaterThanOrEqual(1);
      expect(offer.creditCost).toBeLessThanOrEqual(5);
    }

    // At least 1 offer with 0 open slots ("Fully Booked")
    const fullyBooked = offers.filter((o) => o.isFullyBooked);
    expect(fullyBooked.length).toBeGreaterThanOrEqual(1);
    expect(fullyBooked[0].availableSlotsCount).toBe(0);

    // At least 1 offer with a slot < 1 hour away and 1 offer with a slot > 5 hours away
    let hasSubHourSlot = false;
    let hasFarFutureSlot = false;
    for (const offer of offers) {
      const { offer: detail } = localStore.getOfferById(offer.id);
      for (const slot of detail.slots) {
        if (
          slot.isAvailable &&
          slot.minutesUntilStart > 0 &&
          slot.minutesUntilStart < 60
        ) {
          hasSubHourSlot = true;
        }
        if (slot.isAvailable && slot.minutesUntilStart > 5 * 60) {
          hasFarFutureSlot = true;
        }
      }
    }
    expect(hasSubHourSlot).toBe(true);
    expect(hasFarFutureSlot).toBe(true);

    // 1 pre-booked session whose start time has already passed (ready to Mark Completed)
    const aarav = members.find((m) => m.name === 'Aarav Sharma')!;
    const aaravMentorBookings = localStore.getMentorBookings(aarav.id).bookings;
    const readyToComplete = aaravMentorBookings.find(
      (b) => b.status === 'Booked' && b.canComplete && b.hasStarted,
    );
    expect(readyToComplete).toBeDefined();
  });

  it('enforces all booking validation rules: self-booking, insufficient credits, taken/past slot, >3 active limit, overlapping times', () => {
    const { members } = localStore.getMembers();
    const aarav = members.find((m) => m.name === 'Aarav Sharma')!;
    const rohan = members.find((m) => m.name === 'Rohan Verma')!;
    const ananya = members.find((m) => m.name === 'Ananya Iyer')!;
    const kabir = members.find((m) => m.name === 'Kabir Das')!;
    const { items: offers } = localStore.getOffers({});

    // 1. Self-booking blocked
    const aaravOffer = offers.find(
      (o) => o.mentorId === aarav.id && !o.isFullyBooked,
    )!;
    const { offer: aaravDetail } = localStore.getOfferById(aaravOffer.id);
    const openSlot = aaravDetail.slots.find((s) => s.isAvailable)!;
    expect(() =>
      localStore.createBooking(aarav.id, {
        offerId: aaravOffer.id,
        slotId: openSlot.id,
      }),
    ).toThrowError(ApiError);

    // 2. Past slot blocked
    const offerWithPastSlot = offers
      .map((o) => localStore.getOfferById(o.id).offer)
      .find((d) => d.slots.some((s) => s.isPast && !s.isBooked));
    expect(offerWithPastSlot).toBeDefined();
    const pastSlot = offerWithPastSlot!.slots.find(
      (s) => s.isPast && !s.isBooked,
    )!;
    const pastLearner = members.find(
      (m) => m.id !== offerWithPastSlot!.mentorId,
    )!;
    expect(() =>
      localStore.createBooking(pastLearner.id, {
        offerId: offerWithPastSlot!.id,
        slotId: pastSlot.id,
      }),
    ).toThrowError(/in the past/i);

    // 3. Taken slot blocked
    localStore.createBooking(rohan.id, {
      offerId: aaravOffer.id,
      slotId: openSlot.id,
    });
    expect(() =>
      localStore.createBooking(kabir.id, {
        offerId: aaravOffer.id,
        slotId: openSlot.id,
      }),
    ).toThrowError(/no longer available/i);

    // 4. Overlapping session time blocked
    const overlapStart = new Date(
      Date.now() + 95 * 60 * 60 * 1000,
    ).toISOString();
    const overlapStart2 = new Date(
      Date.now() + 95 * 60 * 60 * 1000 + 15 * 60 * 1000,
    ).toISOString();
    const created1 = localStore.createOffer(aarav.id, {
      title: 'Overlap Test Session A',
      description: 'Test offer A',
      category: 'Programming',
      level: 'Beginner',
      durationMinutes: 60,
      creditCost: 1,
      slots: [overlapStart],
    });
    const created2 = localStore.createOffer(rohan.id, {
      title: 'Overlap Test Session B',
      description: 'Test offer B',
      category: 'Design',
      level: 'Beginner',
      durationMinutes: 60,
      creditCost: 1,
      slots: [overlapStart2],
    });
    const { offer: c1Detail } = localStore.getOfferById(created1.offer.id);
    const { offer: c2Detail } = localStore.getOfferById(created2.offer.id);
    localStore.createBooking(ananya.id, {
      offerId: c1Detail.id,
      slotId: c1Detail.slots[0].id,
    });
    expect(() =>
      localStore.createBooking(ananya.id, {
        offerId: c2Detail.id,
        slotId: c2Detail.slots[0].id,
      }),
    ).toThrowError(/overlaps/i);

    // 5. > 3 active booked sessions blocked for Kabir (use 1-credit non-overlapping slots)
    const cheapSlots = [
      new Date(Date.now() + 101 * 60 * 60 * 1000).toISOString(),
      new Date(Date.now() + 104 * 60 * 60 * 1000).toISOString(),
      new Date(Date.now() + 107 * 60 * 60 * 1000).toISOString(),
      new Date(Date.now() + 110 * 60 * 60 * 1000).toISOString(),
    ];
    const fourSlotOffer = localStore.createOffer(aarav.id, {
      title: 'Budget Coding Lab',
      category: 'Programming',
      level: 'Beginner',
      durationMinutes: 30,
      creditCost: 1,
      slots: cheapSlots,
    });
    const { offer: fourDetail } = localStore.getOfferById(
      fourSlotOffer.offer.id,
    );
    localStore.createBooking(kabir.id, {
      offerId: fourDetail.id,
      slotId: fourDetail.slots[0].id,
    });
    localStore.createBooking(kabir.id, {
      offerId: fourDetail.id,
      slotId: fourDetail.slots[1].id,
    });
    localStore.createBooking(kabir.id, {
      offerId: fourDetail.id,
      slotId: fourDetail.slots[2].id,
    });
    expect(() =>
      localStore.createBooking(kabir.id, {
        offerId: fourDetail.id,
        slotId: fourDetail.slots[3].id,
      }),
    ).toThrowError(/3 active sessions/i);

    // 6. Insufficient credits blocked (Ananya currently has 9 credits; book two 5-credit sessions -> 2nd fails)
    const expOffer = localStore.createOffer(kabir.id, {
      title: 'High-Cost Executive Coaching',
      category: 'Business',
      level: 'Advanced',
      durationMinutes: 60,
      creditCost: 5,
      slots: [
        new Date(Date.now() + 114 * 60 * 60 * 1000).toISOString(),
        new Date(Date.now() + 118 * 60 * 60 * 1000).toISOString(),
      ],
    });
    const { offer: expDetail } = localStore.getOfferById(expOffer.offer.id);
    localStore.createBooking(ananya.id, {
      offerId: expDetail.id,
      slotId: expDetail.slots[0].id,
    }); // 9 -> 4 credits
    expect(() =>
      localStore.createBooking(ananya.id, {
        offerId: expDetail.id,
        slotId: expDetail.slots[1].id,
      }),
    ).toThrowError(/insufficient credits/i);
  });

  it('enforces the 2-hour cancellation refund rule (100% >= 2h, floor(50%) < 2h) and reopens slots', () => {
    const { members } = localStore.getMembers();
    const rohan = members.find((m) => m.name === 'Rohan Verma')!;
    const { items: offers } = localStore.getOffers({});

    // Pick a seeded offer with an available slot < 1h away (not owned by Rohan)
    let subHourOfferId = '';
    let subHourSlotId = '';
    let subHourCost = 0;
    let farOfferId = '';
    let farSlotId = '';
    let farCost = 0;

    for (const offer of offers) {
      if (offer.mentorId === rohan.id) continue;
      const { offer: detail } = localStore.getOfferById(offer.id);
      for (const slot of detail.slots) {
        if (
          !subHourSlotId &&
          slot.isAvailable &&
          slot.minutesUntilStart > 0 &&
          slot.minutesUntilStart < 60
        ) {
          subHourOfferId = detail.id;
          subHourSlotId = slot.id;
          subHourCost = detail.creditCost;
        }
        if (
          !farSlotId &&
          slot.isAvailable &&
          slot.minutesUntilStart > 5 * 60
        ) {
          farOfferId = detail.id;
          farSlotId = slot.id;
          farCost = detail.creditCost;
        }
      }
    }

    expect(subHourSlotId).toBeTruthy();
    expect(farSlotId).toBeTruthy();

    // Book & cancel far slot (> 5h) -> 100% refund
    const farBooking = localStore.createBooking(rohan.id, {
      offerId: farOfferId,
      slotId: farSlotId,
    });
    expect(localStore.getWallet(rohan.id).currentBalance).toBe(10 - farCost);

    const farCancel = localStore.cancelBooking(rohan.id, farBooking.booking.id);
    expect(farCancel.refundAmount).toBe(farCost);
    expect(farCancel.newBalance).toBe(10);
    expect(localStore.getWallet(rohan.id).currentBalance).toBe(10);

    // Slot reopened
    const { offer: afterFarDetail } = localStore.getOfferById(farOfferId);
    expect(
      afterFarDetail.slots.find((s) => s.id === farSlotId)!.isBooked,
    ).toBe(false);

    // Book & cancel near slot (< 1h) -> Math.floor(cost * 0.5) refund
    const nearBooking = localStore.createBooking(rohan.id, {
      offerId: subHourOfferId,
      slotId: subHourSlotId,
    });
    expect(localStore.getWallet(rohan.id).currentBalance).toBe(
      10 - subHourCost,
    );

    const expectedHalfRefund = Math.floor(subHourCost * 0.5);
    const nearCancel = localStore.cancelBooking(
      rohan.id,
      nearBooking.booking.id,
    );
    expect(nearCancel.refundAmount).toBe(expectedHalfRefund);
    expect(nearCancel.newBalance).toBe(10 - subHourCost + expectedHalfRefund);
    expect(localStore.getWallet(rohan.id).currentBalance).toBe(
      10 - subHourCost + expectedHalfRefund,
    );

    // Near slot reopened as well
    const { offer: afterNearDetail } = localStore.getOfferById(subHourOfferId);
    expect(
      afterNearDetail.slots.find((s) => s.id === subHourSlotId)!.isBooked,
    ).toBe(false);

    const wallet = localStore.getWallet(rohan.id);
    expect(wallet.startingBalance + wallet.ledgerSum).toBe(
      wallet.currentBalance,
    );
    expect(
      wallet.transactions.some(
        (t) => t.transactionType === 'Cancellation Refund',
      ),
    ).toBe(true);
  });

  it('allows mentor completion ONLY after start time, transfers credits, and updates ratings immediately', () => {
    const { members } = localStore.getMembers();
    const aarav = members.find((m) => m.name === 'Aarav Sharma')!;
    const priya = members.find((m) => m.name === 'Priya Nair')!;
    const rohan = members.find((m) => m.name === 'Rohan Verma')!;

    // 1. Future session CANNOT be completed before start time
    const futureOffer = localStore.createOffer(aarav.id, {
      title: 'Future Mentoring Slot',
      category: 'Programming',
      level: 'Intermediate',
      durationMinutes: 30,
      creditCost: 2,
      slots: [new Date(Date.now() + 130 * 60 * 60 * 1000).toISOString()],
    });
    const { offer: futureDetail } = localStore.getOfferById(
      futureOffer.offer.id,
    );
    const futureBooking = localStore.createBooking(rohan.id, {
      offerId: futureDetail.id,
      slotId: futureDetail.slots[0].id,
    });
    expect(() =>
      localStore.completeBooking(aarav.id, futureBooking.booking.id),
    ).toThrowError(/before its scheduled start time/i);

    // 2. Cancelled session CANNOT be completed
    localStore.cancelBooking(rohan.id, futureBooking.booking.id);
    expect(() =>
      localStore.completeBooking(aarav.id, futureBooking.booking.id),
    ).toThrowError(/cancelled sessions cannot/i);

    // 3. Seeded past-start session CAN be completed immediately by mentor Aarav
    const aaravBefore = localStore.getWallet(aarav.id).currentBalance;
    const mentorBookings = localStore.getMentorBookings(aarav.id).bookings;
    const pastStarted = mentorBookings.find(
      (b) => b.status === 'Booked' && b.canComplete,
    )!;
    expect(pastStarted).toBeDefined();

    const completed = localStore.completeBooking(aarav.id, pastStarted.id);
    expect(completed.creditsEarned).toBe(pastStarted.creditCost);
    expect(completed.newMentorBalance).toBe(
      aaravBefore + pastStarted.creditCost,
    );
    expect(localStore.getWallet(aarav.id).currentBalance).toBe(
      aaravBefore + pastStarted.creditCost,
    );

    // 4. Learner Priya submits 1 rating (5 stars) and offer average updates immediately
    const reviewRes = localStore.submitReview(priya.id, pastStarted.id, {
      rating: 5,
      comment: 'Crystal clear whiteboard walkthrough!',
    });
    expect(reviewRes.review.rating).toBe(5);

    const { offer: updatedOffer } = localStore.getOfferById(
      pastStarted.offerId,
    );
    expect(
      updatedOffer.reviews.some((r) => r.bookingId === pastStarted.id),
    ).toBe(true);
    expect(updatedOffer.averageRating).toBe(
      reviewRes.offerRating.averageRating,
    );
    expect(updatedOffer.ratingCount).toBe(reviewRes.offerRating.ratingCount);

    // 5. Duplicate rating blocked
    expect(() =>
      localStore.submitReview(priya.id, pastStarted.id, {
        rating: 4,
        comment: 'Trying again',
      }),
    ).toThrowError(/already submitted a rating/i);
  });

  it('persists changes across reloads and resets cleanly via resetDemo()', () => {
    const { members } = localStore.getMembers();
    const aarav = members.find((m) => m.name === 'Aarav Sharma')!;

    localStore.createOffer(aarav.id, {
      title: 'Temporary Offer Before Reset',
      category: 'Music',
      level: 'Beginner',
      durationMinutes: 30,
      creditCost: 1,
      slots: [new Date(Date.now() + 140 * 60 * 60 * 1000).toISOString()],
    });
    expect(
      localStore.getOffers({ search: 'Temporary Offer Before Reset' }).items,
    ).toHaveLength(1);

    // Reset wipes localStorage and restores initial 15 offers
    localStore.resetDemo();
    expect(
      localStore.getOffers({ search: 'Temporary Offer Before Reset' }).items,
    ).toHaveLength(0);
    expect(localStore.getOffers({}).items.length).toBeGreaterThanOrEqual(14);
  });
});
