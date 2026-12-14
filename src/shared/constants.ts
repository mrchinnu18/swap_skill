export const ROLL_NUMBER = '2601040059' as const;

export const SKILL_CATEGORIES = [
  'Programming',
  'Design',
  'Music',
  'Languages',
  'Academics',
  'Business',
  'Fitness',
  'Communication',
] as const;

export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

export const SKILL_LEVELS = ['Beginner', 'Intermediate', 'Advanced'] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

export const SESSION_DURATIONS = [30, 60] as const;
export type SessionDuration = (typeof SESSION_DURATIONS)[number];

export const BOOKING_STATUSES = ['Booked', 'Completed', 'Cancelled'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const TRANSACTION_TYPES = [
  'Booking Deduction',
  'Cancellation Refund',
  'Session Earning',
] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const STARTING_CREDITS = 10;
export const MAX_ACTIVE_BOOKINGS = 3;
export const FULL_REFUND_WINDOW_HOURS = 2;

export const DEMO_MEMBER_AVATARS: Record<string, string> = {
  'aarav.sharma@skillswap.edu': '/src/assets/images/avatar_aarav_sharma_1797241208575.jpg',
  'priya.nair@skillswap.edu': '/src/assets/images/avatar_priya_nair_1797241210562.jpg',
  'rohan.verma@skillswap.edu': '/src/assets/images/avatar_rohan_verma_1797241210237.jpg',
  'ananya.iyer@skillswap.edu': '/src/assets/images/avatar_ananya_iyer_1797241211401.jpg',
  'kabir.das@skillswap.edu': '/src/assets/images/avatar_kabir_das_1797241210698.jpg',
};
