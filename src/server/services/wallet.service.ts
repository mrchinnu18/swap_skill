import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  bookings,
  members,
  offers,
  transactions,
} from '../../db/schema.ts';
import { NotFoundError } from '../errors.ts';

export interface MemberSummary {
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

export interface WalletLedgerItem {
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

export interface MemberWallet {
  memberId: string;
  memberName: string;
  startingBalance: number;
  currentBalance: number;
  earnedCredits: number;
  spentCredits: number;
  refundedCredits: number;
  ledgerSum: number;
  transactions: WalletLedgerItem[];
}

export async function getAllMembersWithBalances(): Promise<MemberSummary[]> {
  try {
    const memberRows = await db
      .select()
      .from(members)
      .where(eq(members.isActive, true))
      .orderBy(members.createdAt);

    const txSums = await db
      .select({
        memberId: transactions.memberId,
        total: sql<number>`COALESCE(SUM(${transactions.amount}), 0)::int`,
      })
      .from(transactions)
      .groupBy(transactions.memberId);

    const activeBookingCounts = await db
      .select({
        learnerId: bookings.learnerId,
        activeCount: sql<number>`COUNT(*)::int`,
      })
      .from(bookings)
      .where(eq(bookings.status, 'Booked'))
      .groupBy(bookings.learnerId);

    const sumMap = new Map(txSums.map((row) => [row.memberId, Number(row.total)]));
    const activeMap = new Map(
      activeBookingCounts.map((row) => [row.learnerId, Number(row.activeCount)]),
    );

    return memberRows.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email,
      avatarUrl: m.avatarUrl,
      bio: m.bio,
      startingCredits: m.startingCredits,
      currentBalance: m.startingCredits + (sumMap.get(m.id) ?? 0),
      activeBookingsCount: activeMap.get(m.id) ?? 0,
      isActive: m.isActive,
      createdAt: m.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Failed to fetch members with balances:', error);
    throw new Error('Failed to load member accounts.', { cause: error });
  }
}

export async function getMemberById(memberId: string): Promise<MemberSummary> {
  const [member] = await db
    .select()
    .from(members)
    .where(eq(members.id, memberId))
    .limit(1);

  if (!member) {
    throw new NotFoundError('Member not found.');
  }

  const [txAgg] = await db
    .select({
      total: sql<number>`COALESCE(SUM(${transactions.amount}), 0)::int`,
    })
    .from(transactions)
    .where(eq(transactions.memberId, memberId));

  const [activeAgg] = await db
    .select({
      activeCount: sql<number>`COUNT(*)::int`,
    })
    .from(bookings)
    .where(
      sql`${bookings.learnerId} = ${memberId} AND ${bookings.status} = 'Booked'`,
    );

  return {
    id: member.id,
    name: member.name,
    email: member.email,
    avatarUrl: member.avatarUrl,
    bio: member.bio,
    startingCredits: member.startingCredits,
    currentBalance: member.startingCredits + Number(txAgg?.total ?? 0),
    activeBookingsCount: Number(activeAgg?.activeCount ?? 0),
    isActive: member.isActive,
    createdAt: member.createdAt.toISOString(),
  };
}

export async function getMemberWallet(memberId: string): Promise<MemberWallet> {
  const [member] = await db
    .select()
    .from(members)
    .where(eq(members.id, memberId))
    .limit(1);

  if (!member) {
    throw new NotFoundError('Member not found.');
  }

  const rows = await db
    .select({
      id: transactions.id,
      memberId: transactions.memberId,
      bookingId: transactions.bookingId,
      bookingCode: bookings.bookingCode,
      skillTitle: offers.title,
      transactionType: transactions.transactionType,
      amount: transactions.amount,
      description: transactions.description,
      idempotencyKey: transactions.idempotencyKey,
      createdAt: transactions.createdAt,
    })
    .from(transactions)
    .leftJoin(bookings, eq(transactions.bookingId, bookings.id))
    .leftJoin(offers, eq(bookings.offerId, offers.id))
    .where(eq(transactions.memberId, memberId))
    .orderBy(desc(transactions.createdAt));

  let ledgerSum = 0;
  let earnedCredits = 0;
  let spentCredits = 0;
  let refundedCredits = 0;

  for (const row of rows) {
    ledgerSum += row.amount;
    if (row.transactionType === 'Session Earning') {
      earnedCredits += row.amount;
    } else if (row.transactionType === 'Booking Deduction') {
      spentCredits += Math.abs(row.amount);
    } else if (row.transactionType === 'Cancellation Refund') {
      refundedCredits += row.amount;
    }
  }

  const currentBalance = member.startingCredits + ledgerSum;

  return {
    memberId: member.id,
    memberName: member.name,
    startingBalance: member.startingCredits,
    currentBalance,
    earnedCredits,
    spentCredits,
    refundedCredits,
    ledgerSum,
    transactions: rows.map((row) => ({
      id: row.id,
      memberId: row.memberId,
      bookingId: row.bookingId,
      bookingCode: row.bookingCode ?? null,
      skillTitle: row.skillTitle ?? null,
      transactionType: row.transactionType,
      amount: row.amount,
      description: row.description,
      idempotencyKey: row.idempotencyKey,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export async function getMentorLeaderboard() {
  const rows = await db
    .select({
      memberId: members.id,
      name: members.name,
      avatarUrl: members.avatarUrl,
      offersCount: sql<number>`COUNT(DISTINCT ${offers.id})::int`,
      totalRatings: sql<number>`COALESCE(SUM(${offers.ratingCount}), 0)::int`,
      weightedAvg: sql<number>`
        CASE
          WHEN COALESCE(SUM(${offers.ratingCount}), 0) > 0
          THEN ROUND(SUM(${offers.averageRating}::numeric * ${offers.ratingCount}) / SUM(${offers.ratingCount}), 2)::float
          ELSE 0
        END
      `,
    })
    .from(members)
    .leftJoin(offers, eq(offers.mentorId, members.id))
    .where(eq(members.isActive, true))
    .groupBy(members.id, members.name, members.avatarUrl);

  const completedCounts = await db
    .select({
      mentorId: bookings.mentorId,
      completedSessions: sql<number>`COUNT(*)::int`,
      creditsEarned: sql<number>`COALESCE(SUM(${bookings.creditCost}), 0)::int`,
    })
    .from(bookings)
    .where(eq(bookings.status, 'Completed'))
    .groupBy(bookings.mentorId);

  const completedMap = new Map(
    completedCounts.map((c) => [
      c.mentorId,
      {
        completedSessions: Number(c.completedSessions),
        creditsEarned: Number(c.creditsEarned),
      },
    ]),
  );

  return rows
    .map((r) => ({
      memberId: r.memberId,
      name: r.name,
      avatarUrl: r.avatarUrl,
      offersCount: Number(r.offersCount),
      totalRatings: Number(r.totalRatings),
      averageRating: Number(r.weightedAvg),
      completedSessions: completedMap.get(r.memberId)?.completedSessions ?? 0,
      creditsEarned: completedMap.get(r.memberId)?.creditsEarned ?? 0,
    }))
    .sort((a, b) => {
      if (b.completedSessions !== a.completedSessions) {
        return b.completedSessions - a.completedSessions;
      }
      if (b.averageRating !== a.averageRating) {
        return b.averageRating - a.averageRating;
      }
      return b.totalRatings - a.totalRatings;
    });
}
