import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { members, users } from '../db/schema.ts';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../server/errors.ts';

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  activeMember?: {
    id: string;
    name: string;
    email: string;
  };
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isDemoModeEnabled(): boolean {
  return process.env['DEMO_MODE'] !== 'false';
}

export async function upsertFirebaseUser(
  uid: string,
  email: string,
  displayName?: string,
) {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email, displayName: displayName ?? null })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName: displayName ?? null },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

/**
 * Production-grade Firebase ID token verification middleware.
 * Cryptographically verifies Google-signed JWTs via firebase-admin.
 */
export const requireFirebaseAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(new UnauthorizedError('Unauthorized: Missing Bearer token.'));
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next(new UnauthorizedError('Unauthorized: Empty token.'));
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    await upsertFirebaseUser(
      decoded.uid,
      decoded.email ?? '',
      typeof decoded.name === 'string' ? decoded.name : undefined,
    );
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    next(new UnauthorizedError('Unauthorized: Invalid authentication token.'));
  }
};

/**
 * Resolves the active SkillSwap member for API mutations and member-scoped queries.
 *
 * Separation of concerns:
 * - If a Firebase Bearer token is sent, it is cryptographically verified and synced.
 * - In college demo mode (DEMO_MODE !== 'false'), the `x-member-id` header selects
 *   among verified demo members in PostgreSQL (never trusting client balance/price).
 * - In locked production mode (DEMO_MODE === 'false'), unrestricted member switching
 *   is disabled and a verified Firebase Bearer token is strictly required.
 */
export const resolveActiveMember = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      if (token) {
        try {
          const decoded = await adminAuth.verifyIdToken(token);
          req.firebaseUser = decoded;
          await upsertFirebaseUser(
            decoded.uid,
            decoded.email ?? '',
            typeof decoded.name === 'string' ? decoded.name : undefined,
          );
        } catch (error) {
          console.error('Error verifying Firebase ID token:', error);
          next(new UnauthorizedError('Unauthorized: Invalid authentication token.'));
          return;
        }
      }
    }

    const demoHeader = req.headers['x-member-id'];
    const rawMemberId = Array.isArray(demoHeader) ? demoHeader[0] : demoHeader;

    if (!isDemoModeEnabled()) {
      if (!req.firebaseUser) {
        next(
          new UnauthorizedError(
            'Production mode requires Firebase Authentication.',
          ),
        );
        return;
      }
      const userEmail = req.firebaseUser.email;
      if (!userEmail) {
        next(new ForbiddenError('Authenticated account has no verified email.'));
        return;
      }
      const [member] = await db
        .select({ id: members.id, name: members.name, email: members.email })
        .from(members)
        .where(eq(members.email, userEmail))
        .limit(1);
      if (!member) {
        next(new ForbiddenError('No active SkillSwap member profile found for this account.'));
        return;
      }
      req.activeMember = member;
      next();
      return;
    }

    // Demo mode: resolve member from verified database record
    if (!rawMemberId || typeof rawMemberId !== 'string') {
      next(
        new BadRequestError(
          'Active member ID is required in x-member-id header.',
          'MISSING_MEMBER_ID',
        ),
      );
      return;
    }

    if (!UUID_REGEX.test(rawMemberId.trim())) {
      next(new BadRequestError('Invalid member ID format.', 'INVALID_MEMBER_ID'));
      return;
    }

    const [member] = await db
      .select({
        id: members.id,
        name: members.name,
        email: members.email,
        isActive: members.isActive,
      })
      .from(members)
      .where(eq(members.id, rawMemberId.trim()))
      .limit(1);

    if (!member || !member.isActive) {
      next(new NotFoundError('Active member account not found.', 'MEMBER_NOT_FOUND'));
      return;
    }

    req.activeMember = {
      id: member.id,
      name: member.name,
      email: member.email,
    };
    next();
  } catch (error) {
    next(error);
  }
};
