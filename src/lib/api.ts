import { getOptionalIdToken } from './firebase.ts';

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

export interface OfferDetailDTO extends Omit<OfferCardDTO, 'totalSlotsCount' | 'nextAvailableSlot'> {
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

async function request<T>(
  path: string,
  options: RequestInit & { memberId?: string | null } = {},
): Promise<T> {
  const { memberId, headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders);

  if (memberId) {
    headers.set('x-member-id', memberId);
  }

  try {
    const idToken = await getOptionalIdToken();
    if (idToken) {
      headers.set('Authorization', `Bearer ${idToken}`);
    }
  } catch {
    // Firebase auth is optional in demo mode
  }

  if (typeof rest.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, { ...rest, headers });
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json()
    : null;

  if (!response.ok) {
    throw new ApiError(
      data?.error || `Request failed (${response.status})`,
      response.status,
      data?.code || 'API_ERROR',
      data?.details,
    );
  }

  return data as T;
}

export const api = {
  getMembers: () => request<{ members: MemberDTO[]; demoMode: boolean }>('/api/members'),

  getOffers: (params: {
    search?: string;
    category?: string;
    level?: string;
    sort?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.category && params.category !== 'All') qs.set('category', params.category);
    if (params.level && params.level !== 'All') qs.set('level', params.level);
    if (params.sort) qs.set('sort', params.sort);
    return request<{
      items: OfferCardDTO[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/api/offers?${qs.toString()}`);
  },

  getOfferById: (offerId: string) =>
    request<{ offer: OfferDetailDTO }>(`/api/offers/${offerId}`),

  createOffer: (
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
  ) =>
    request<{ offer: MemberOfferDTO; message: string }>('/api/offers', {
      method: 'POST',
      memberId,
      body: JSON.stringify(payload),
    }),

  getMemberOffers: (memberId: string) =>
    request<{ offers: MemberOfferDTO[] }>(`/api/members/${memberId}/offers`),

  createBooking: (
    memberId: string,
    payload: { offerId: string; slotId: string },
  ) =>
    request<{ booking: { bookingCode: string; newBalance: number }; message: string }>(
      '/api/bookings',
      {
        method: 'POST',
        memberId,
        body: JSON.stringify(payload),
      },
    ),

  getLearnerBookings: (memberId: string) =>
    request<{ bookings: LearnerBookingDTO[] }>(`/api/members/${memberId}/bookings`),

  getMentorBookings: (memberId: string) =>
    request<{ bookings: MentorBookingDTO[] }>('/api/mentor/bookings', { memberId }),

  cancelBooking: (memberId: string, bookingId: string) =>
    request<{
      id: string;
      status: 'Cancelled';
      refundAmount: number;
      message: string;
    }>(`/api/bookings/${bookingId}/cancel`, {
      method: 'POST',
      memberId,
    }),

  completeBooking: (memberId: string, bookingId: string) =>
    request<{
      id: string;
      status: 'Completed';
      creditsEarned: number;
      message: string;
    }>(`/api/bookings/${bookingId}/complete`, {
      method: 'POST',
      memberId,
    }),

  submitReview: (
    memberId: string,
    bookingId: string,
    payload: { rating: number; comment?: string },
  ) =>
    request<{
      review: { id: string; rating: number; comment: string | null };
      offerRating: { averageRating: number; ratingCount: number };
      message: string;
    }>(`/api/bookings/${bookingId}/review`, {
      method: 'POST',
      memberId,
      body: JSON.stringify(payload),
    }),

  getWallet: (memberId: string) => request<WalletDTO>(`/api/wallet/${memberId}`),

  getLeaderboard: () =>
    request<{ leaderboard: LeaderboardEntryDTO[] }>('/api/leaderboard'),

  resetDemo: () =>
    request<{ message: string; membersCount: number; offersCount: number; slotsCount: number }>(
      '/api/demo/reset',
      { method: 'POST' },
    ),
};
