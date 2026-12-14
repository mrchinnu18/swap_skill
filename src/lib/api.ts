import { ApiError, localStore } from './localStore.ts';

export { ApiError };

export interface MemberDTO {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  bio: string | null;
  startingCredits: number;
  currentBalance: number;
  activeBookingsCount: number;
  isActive: boolean;
  createdAt: string;
}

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

export interface OfferSlotDTO {
  id: string;
  offerId: string;
  startTime: string;
  endTime: string;
  isBooked: boolean;
  isPast: boolean;
  isAvailable: boolean;
  minutesUntilStart: number;
}

export interface OfferReviewDTO {
  id: string;
  bookingId: string;
  rating: number;
  comment: string | null;
  learnerName: string;
  learnerAvatarUrl: string | null;
  createdAt: string;
}

export interface OfferDetailDTO
  extends Omit<OfferCardDTO, 'totalSlotsCount' | 'nextAvailableSlot'> {
  mentorBio: string | null;
  slots: OfferSlotDTO[];
  reviews: OfferReviewDTO[];
}

export interface WalletTransactionDTO {
  id: string;
  memberId: string;
  bookingId: string | null;
  bookingCode: string | null;
  skillTitle: string | null;
  transactionType: 'Booking Deduction' | 'Cancellation Refund' | 'Session Earning';
  amount: number;
  description: string;
  idempotencyKey: string;
  createdAt: string;
}

export interface WalletDTO {
  memberId: string;
  memberName: string;
  startingBalance: number;
  currentBalance: number;
  earnedCredits: number;
  spentCredits: number;
  refundedCredits: number;
  ledgerSum: number;
  transactions: WalletTransactionDTO[];
}

export interface LearnerBookingDTO {
  id: string;
  bookingCode: string;
  offerId: string;
  slotId: string;
  learnerId: string;
  mentorId: string;
  skillTitle: string;
  category: string;
  level: string;
  durationMinutes: number;
  mentorName: string;
  mentorAvatarUrl: string | null;
  startTime: string;
  endTime: string;
  creditCost: number;
  status: 'Booked' | 'Completed' | 'Cancelled';
  bookedAt: string;
  completedAt: string | null;
  cancelledAt: string | null;
  refundAmount: number;
  estimatedRefund: number;
  isFullRefundWindow: boolean;
  review: {
    id: string;
    rating: number;
    comment: string | null;
  } | null;
}

export interface MentorBookingDTO {
  id: string;
  bookingCode: string;
  offerId: string;
  slotId: string;
  learnerId: string;
  mentorId: string;
  skillTitle: string;
  category: string;
  durationMinutes: number;
  learnerName: string;
  learnerAvatarUrl: string | null;
  startTime: string;
  endTime: string;
  creditCost: number;
  status: 'Booked' | 'Completed' | 'Cancelled';
  bookedAt: string;
  completedAt: string | null;
  cancelledAt: string | null;
  hasStarted: boolean;
  canComplete: boolean;
}

export interface MemberOfferDTO {
  id: string;
  mentorId: string;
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
  isFullyBooked: boolean;
  slots: Array<{
    id: string;
    startTime: string;
    isBooked: boolean;
    isPast: boolean;
  }>;
  createdAt: string;
}

export interface LeaderboardEntryDTO {
  memberId: string;
  name: string;
  avatarUrl: string | null;
  offersCount: number;
  totalRatings: number;
  averageRating: number;
  completedSessions: number;
  creditsEarned: number;
}

/**
 * 100% client-side localStorage-backed API layer (zero /api/... fetch calls).
 * Compatible with static Vercel hosting and persists across page refreshes.
 */
export const api = {
  getMembers: async () => localStore.getMembers(),

  getOffers: async (params: {
    search?: string;
    category?: string;
    level?: string;
    sort?: string;
  }) => localStore.getOffers(params),

  getOfferById: async (offerId: string) => localStore.getOfferById(offerId),

  createOffer: async (
    memberId: string,
    payload: {
      title: string;
      description?: string;
      category: string;
      level: string;
      durationMinutes: number;
      creditCost: number;
      slots: string[];
    },
  ) => localStore.createOffer(memberId, payload),

  getMemberOffers: async (memberId: string) =>
    localStore.getMemberOffers(memberId),

  createBooking: async (
    memberId: string,
    payload: { offerId: string; slotId: string },
  ) => localStore.createBooking(memberId, payload),

  getLearnerBookings: async (memberId: string) =>
    localStore.getLearnerBookings(memberId),

  getMentorBookings: async (memberId: string) =>
    localStore.getMentorBookings(memberId),

  cancelBooking: async (memberId: string, bookingId: string) =>
    localStore.cancelBooking(memberId, bookingId),

  completeBooking: async (memberId: string, bookingId: string) =>
    localStore.completeBooking(memberId, bookingId),

  submitReview: async (
    memberId: string,
    bookingId: string,
    payload: { rating: number; comment?: string },
  ) => localStore.submitReview(memberId, bookingId, payload),

  getWallet: async (memberId: string) => localStore.getWallet(memberId),

  getLeaderboard: async () => localStore.getLeaderboard(),

  resetDemo: async () => localStore.resetDemo(),
};
