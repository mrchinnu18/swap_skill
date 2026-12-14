import { z } from 'zod';
import {
  SKILL_CATEGORIES,
  SKILL_LEVELS,
} from '../shared/constants.ts';

export const uuidSchema = z.string().uuid('Invalid UUID identifier.');

export const offersQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(''),
  category: z.string().trim().optional().default('All'),
  level: z.string().trim().optional().default('All'),
  sort: z
    .enum(['cost_asc', 'cost_desc', 'rating_desc', 'newest'])
    .optional()
    .default('rating_desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});

export const createOfferSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Skill title must be at least 3 characters.')
    .max(200, 'Skill title cannot exceed 200 characters.'),
  description: z
    .string()
    .trim()
    .max(1000, 'Description cannot exceed 1000 characters.')
    .optional()
    .default(''),
  category: z.enum(SKILL_CATEGORIES, {
    message: 'Please choose a valid skill category.',
  }),
  level: z.enum(SKILL_LEVELS, {
    message: 'Level must be Beginner, Intermediate, or Advanced.',
  }),
  durationMinutes: z
    .number({ message: 'Duration must be 30 or 60 minutes.' })
    .int('Duration must be an integer.')
    .refine((val) => val === 30 || val === 60, {
      message: 'Session duration must be exactly 30 or 60 minutes.',
    }),
  creditCost: z
    .number({ message: 'Credit cost must be an integer between 1 and 5.' })
    .int('Credit cost must be a whole number.')
    .min(1, 'Credit cost must be at least 1 credit.')
    .max(5, 'Credit cost cannot exceed 5 credits.'),
  slots: z
    .array(
      z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
        message: 'Each slot must be a valid ISO date/time.',
      }),
    )
    .min(1, 'Please add at least one available time slot.')
    .max(20, 'You can add up to 20 slots at once.'),
});

export const createBookingSchema = z.object({
  offerId: uuidSchema,
  slotId: uuidSchema,
});

export const createReviewSchema = z.object({
  rating: z
    .number({ message: 'Rating must be an integer between 1 and 5.' })
    .int('Rating must be a whole number between 1 and 5.')
    .min(1, 'Rating must be at least 1 star.')
    .max(5, 'Rating cannot exceed 5 stars.'),
  comment: z
    .string()
    .trim()
    .max(1000, 'Feedback comment cannot exceed 1000 characters.')
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
});

export type CreateOfferInput = z.infer<typeof createOfferSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type OffersQueryInput = z.infer<typeof offersQuerySchema>;
