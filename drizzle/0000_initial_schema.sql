-- SkillSwap PostgreSQL Initial Schema Migration
-- Matches src/db/schema.ts applied via Drizzle ORM

CREATE TYPE "public"."booking_status" AS ENUM('Booked', 'Completed', 'Cancelled');
CREATE TYPE "public"."transaction_type" AS ENUM('Booking Deduction', 'Cancellation Refund', 'Session Earning');

CREATE TABLE IF NOT EXISTS "users" (
  "id" serial PRIMARY KEY NOT NULL,
  "uid" text NOT NULL UNIQUE,
  "email" text NOT NULL,
  "display_name" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "members" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(120) NOT NULL,
  "email" varchar(255) NOT NULL UNIQUE,
  "avatar_url" varchar(512),
  "bio" text,
  "starting_credits" integer DEFAULT 10 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "members_starting_credits_non_negative" CHECK ("starting_credits" >= 0)
);

CREATE TABLE IF NOT EXISTS "offers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "mentor_id" uuid NOT NULL REFERENCES "public"."members"("id") ON DELETE cascade,
  "title" varchar(200) NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "category" varchar(60) NOT NULL,
  "level" varchar(30) NOT NULL,
  "duration_minutes" integer NOT NULL,
  "credit_cost" integer NOT NULL,
  "seed_rating_sum" integer DEFAULT 0 NOT NULL,
  "seed_rating_count" integer DEFAULT 0 NOT NULL,
  "average_rating" numeric(3, 2) DEFAULT '0.00' NOT NULL,
  "rating_count" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "offers_duration_valid" CHECK ("duration_minutes" IN (30, 60)),
  CONSTRAINT "offers_credit_cost_range" CHECK ("credit_cost" >= 1 AND "credit_cost" <= 5),
  CONSTRAINT "offers_rating_count_non_negative" CHECK ("rating_count" >= 0)
);

CREATE TABLE IF NOT EXISTS "slots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "offer_id" uuid NOT NULL REFERENCES "public"."offers"("id") ON DELETE cascade,
  "start_time" timestamp with time zone NOT NULL,
  "is_booked" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "bookings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "booking_code" varchar(32) NOT NULL UNIQUE,
  "offer_id" uuid NOT NULL REFERENCES "public"."offers"("id") ON DELETE restrict,
  "slot_id" uuid NOT NULL REFERENCES "public"."slots"("id") ON DELETE restrict,
  "learner_id" uuid NOT NULL REFERENCES "public"."members"("id") ON DELETE restrict,
  "mentor_id" uuid NOT NULL REFERENCES "public"."members"("id") ON DELETE restrict,
  "credit_cost" integer NOT NULL,
  "status" "booking_status" DEFAULT 'Booked' NOT NULL,
  "booked_at" timestamp with time zone DEFAULT now() NOT NULL,
  "completed_at" timestamp with time zone,
  "cancelled_at" timestamp with time zone,
  "refund_amount" integer DEFAULT 0 NOT NULL,
  CONSTRAINT "bookings_credit_cost_range" CHECK ("credit_cost" >= 1 AND "credit_cost" <= 5),
  CONSTRAINT "bookings_refund_non_negative" CHECK ("refund_amount" >= 0),
  CONSTRAINT "bookings_no_self_booking" CHECK ("learner_id" <> "mentor_id")
);

CREATE TABLE IF NOT EXISTS "transactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "member_id" uuid NOT NULL REFERENCES "public"."members"("id") ON DELETE cascade,
  "booking_id" uuid REFERENCES "public"."bookings"("id") ON DELETE set null,
  "transaction_type" "transaction_type" NOT NULL,
  "amount" integer NOT NULL,
  "description" text NOT NULL,
  "idempotency_key" varchar(160) NOT NULL UNIQUE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "booking_id" uuid NOT NULL UNIQUE REFERENCES "public"."bookings"("id") ON DELETE cascade,
  "offer_id" uuid NOT NULL REFERENCES "public"."offers"("id") ON DELETE cascade,
  "learner_id" uuid NOT NULL REFERENCES "public"."members"("id") ON DELETE cascade,
  "mentor_id" uuid NOT NULL REFERENCES "public"."members"("id") ON DELETE cascade,
  "rating" integer NOT NULL,
  "comment" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "reviews_rating_range" CHECK ("rating" >= 1 AND "rating" <= 5)
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_bookings_active_slot" ON "bookings" USING btree ("slot_id") WHERE "status" = 'Booked';
CREATE INDEX IF NOT EXISTS "idx_bookings_learner_id" ON "bookings" USING btree ("learner_id");
CREATE INDEX IF NOT EXISTS "idx_bookings_mentor_id" ON "bookings" USING btree ("mentor_id");
CREATE INDEX IF NOT EXISTS "idx_bookings_slot_id" ON "bookings" USING btree ("slot_id");
CREATE INDEX IF NOT EXISTS "idx_bookings_status" ON "bookings" USING btree ("status");
CREATE INDEX IF NOT EXISTS "idx_members_email" ON "members" USING btree ("email");
CREATE INDEX IF NOT EXISTS "idx_offers_mentor_id" ON "offers" USING btree ("mentor_id");
CREATE INDEX IF NOT EXISTS "idx_offers_category" ON "offers" USING btree ("category");
CREATE INDEX IF NOT EXISTS "idx_offers_level" ON "offers" USING btree ("level");
CREATE INDEX IF NOT EXISTS "idx_offers_credit_cost" ON "offers" USING btree ("credit_cost");
CREATE INDEX IF NOT EXISTS "idx_offers_average_rating" ON "offers" USING btree ("average_rating");
CREATE INDEX IF NOT EXISTS "idx_reviews_offer_id" ON "reviews" USING btree ("offer_id");
CREATE INDEX IF NOT EXISTS "idx_reviews_mentor_id" ON "reviews" USING btree ("mentor_id");
CREATE INDEX IF NOT EXISTS "idx_reviews_learner_id" ON "reviews" USING btree ("learner_id");
CREATE INDEX IF NOT EXISTS "idx_slots_offer_id" ON "slots" USING btree ("offer_id");
CREATE INDEX IF NOT EXISTS "idx_slots_start_time" ON "slots" USING btree ("start_time");
CREATE INDEX IF NOT EXISTS "idx_slots_offer_booked" ON "slots" USING btree ("offer_id", "is_booked");
CREATE INDEX IF NOT EXISTS "idx_transactions_member_id" ON "transactions" USING btree ("member_id");
CREATE INDEX IF NOT EXISTS "idx_transactions_booking_id" ON "transactions" USING btree ("booking_id");
CREATE INDEX IF NOT EXISTS "idx_transactions_created_at" ON "transactions" USING btree ("created_at");
