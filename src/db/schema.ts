import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const bookingStatusEnum = pgEnum('booking_status', [
  'Booked',
  'Completed',
  'Cancelled',
]);

export const transactionTypeEnum = pgEnum('transaction_type', [
  'Booking Deduction',
  'Cancellation Refund',
  'Session Earning',
]);

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const members = pgTable(
  'members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 120 }).notNull(),
    email: varchar('email', { length: 255 }).notNull().unique(),
    avatarUrl: varchar('avatar_url', { length: 512 }),
    bio: text('bio'),
    startingCredits: integer('starting_credits').notNull().default(10),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('members_starting_credits_non_negative', sql`${table.startingCredits} >= 0`),
    index('idx_members_email').on(table.email),
  ],
);

export const offers = pgTable(
  'offers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    mentorId: uuid('mentor_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 200 }).notNull(),
    description: text('description').notNull().default(''),
    category: varchar('category', { length: 60 }).notNull(),
    level: varchar('level', { length: 30 }).notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    creditCost: integer('credit_cost').notNull(),
    seedRatingSum: integer('seed_rating_sum').notNull().default(0),
    seedRatingCount: integer('seed_rating_count').notNull().default(0),
    averageRating: numeric('average_rating', { precision: 3, scale: 2 })
      .notNull()
      .default('0.00'),
    ratingCount: integer('rating_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('offers_duration_valid', sql`${table.durationMinutes} IN (30, 60)`),
    check(
      'offers_credit_cost_range',
      sql`${table.creditCost} >= 1 AND ${table.creditCost} <= 5`,
    ),
    check('offers_rating_count_non_negative', sql`${table.ratingCount} >= 0`),
    index('idx_offers_mentor_id').on(table.mentorId),
    index('idx_offers_category').on(table.category),
    index('idx_offers_level').on(table.level),
    index('idx_offers_credit_cost').on(table.creditCost),
    index('idx_offers_average_rating').on(table.averageRating),
  ],
);

export const slots = pgTable(
  'slots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    offerId: uuid('offer_id')
      .notNull()
      .references(() => offers.id, { onDelete: 'cascade' }),
    startTime: timestamp('start_time', { withTimezone: true }).notNull(),
    isBooked: boolean('is_booked').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_slots_offer_id').on(table.offerId),
    index('idx_slots_start_time').on(table.startTime),
    index('idx_slots_offer_booked').on(table.offerId, table.isBooked),
  ],
);

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingCode: varchar('booking_code', { length: 32 }).notNull().unique(),
    offerId: uuid('offer_id')
      .notNull()
      .references(() => offers.id, { onDelete: 'restrict' }),
    slotId: uuid('slot_id')
      .notNull()
      .references(() => slots.id, { onDelete: 'restrict' }),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => members.id, { onDelete: 'restrict' }),
    mentorId: uuid('mentor_id')
      .notNull()
      .references(() => members.id, { onDelete: 'restrict' }),
    creditCost: integer('credit_cost').notNull(),
    status: bookingStatusEnum('status').notNull().default('Booked'),
    bookedAt: timestamp('booked_at', { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    refundAmount: integer('refund_amount').notNull().default(0),
  },
  (table) => [
    check(
      'bookings_credit_cost_range',
      sql`${table.creditCost} >= 1 AND ${table.creditCost} <= 5`,
    ),
    check('bookings_refund_non_negative', sql`${table.refundAmount} >= 0`),
    check('bookings_no_self_booking', sql`${table.learnerId} <> ${table.mentorId}`),
    uniqueIndex('uq_bookings_active_slot')
      .on(table.slotId)
      .where(sql`${table.status} = 'Booked'`),
    index('idx_bookings_learner_id').on(table.learnerId),
    index('idx_bookings_mentor_id').on(table.mentorId),
    index('idx_bookings_slot_id').on(table.slotId),
    index('idx_bookings_status').on(table.status),
  ],
);

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id').references(() => bookings.id, {
      onDelete: 'set null',
    }),
    transactionType: transactionTypeEnum('transaction_type').notNull(),
    amount: integer('amount').notNull(),
    description: text('description').notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 160 }).notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_transactions_member_id').on(table.memberId),
    index('idx_transactions_booking_id').on(table.bookingId),
    index('idx_transactions_created_at').on(table.createdAt),
  ],
);

export const reviews = pgTable(
  'reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .unique()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    offerId: uuid('offer_id')
      .notNull()
      .references(() => offers.id, { onDelete: 'cascade' }),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    mentorId: uuid('mentor_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    rating: integer('rating').notNull(),
    comment: text('comment'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('reviews_rating_range', sql`${table.rating} >= 1 AND ${table.rating} <= 5`),
    index('idx_reviews_offer_id').on(table.offerId),
    index('idx_reviews_mentor_id').on(table.mentorId),
    index('idx_reviews_learner_id').on(table.learnerId),
  ],
);

export const membersRelations = relations(members, ({ many }) => ({
  offers: many(offers),
  learnerBookings: many(bookings, { relationName: 'learnerBookings' }),
  mentorBookings: many(bookings, { relationName: 'mentorBookings' }),
  transactions: many(transactions),
  reviewsWritten: many(reviews, { relationName: 'reviewsWritten' }),
  reviewsReceived: many(reviews, { relationName: 'reviewsReceived' }),
}));

export const offersRelations = relations(offers, ({ one, many }) => ({
  mentor: one(members, {
    fields: [offers.mentorId],
    references: [members.id],
  }),
  slots: many(slots),
  bookings: many(bookings),
  reviews: many(reviews),
}));

export const slotsRelations = relations(slots, ({ one, many }) => ({
  offer: one(offers, {
    fields: [slots.offerId],
    references: [offers.id],
  }),
  bookings: many(bookings),
}));

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  offer: one(offers, {
    fields: [bookings.offerId],
    references: [offers.id],
  }),
  slot: one(slots, {
    fields: [bookings.slotId],
    references: [slots.id],
  }),
  learner: one(members, {
    fields: [bookings.learnerId],
    references: [members.id],
    relationName: 'learnerBookings',
  }),
  mentor: one(members, {
    fields: [bookings.mentorId],
    references: [members.id],
    relationName: 'mentorBookings',
  }),
  transactions: many(transactions),
  review: one(reviews),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  member: one(members, {
    fields: [transactions.memberId],
    references: [members.id],
  }),
  booking: one(bookings, {
    fields: [transactions.bookingId],
    references: [bookings.id],
  }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  booking: one(bookings, {
    fields: [reviews.bookingId],
    references: [bookings.id],
  }),
  offer: one(offers, {
    fields: [reviews.offerId],
    references: [offers.id],
  }),
  learner: one(members, {
    fields: [reviews.learnerId],
    references: [members.id],
    relationName: 'reviewsWritten',
  }),
  mentor: one(members, {
    fields: [reviews.mentorId],
    references: [members.id],
    relationName: 'reviewsReceived',
  }),
}));
