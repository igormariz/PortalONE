import type { AuthSession } from '@portalone/shared';
import { and, eq, gt, isNull, ne } from 'drizzle-orm';
import { loadAuthContext } from '../../auth/auth-context.js';
import { getDummyPasswordHash, hashPassword, verifyPassword } from '../../auth/password.js';
import {
  createOpaqueRefreshToken,
  getRefreshTokenExpiry,
  hashRefreshToken,
  signAccessToken,
} from '../../auth/tokens.js';
import { db } from '../../db/client.js';
import { users, userSessions } from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import type { RequestMetadata } from '../../lib/request-meta.js';

export type LoginSuccess = {
  session: AuthSession;
  refreshToken: string;
  userId: string;
};

export type LoginFailureReason = 'invalid_credentials' | 'inactive';

export type LoginResult =
  | { ok: true; data: LoginSuccess }
  | { ok: false; reason: LoginFailureReason };

async function buildSession(
  userId: string,
  sessionId: string,
): Promise<AuthSession> {
  const accessToken = await signAccessToken(userId, sessionId);
  const context = await loadAuthContext(userId, sessionId);

  if (!context) {
    throw new Error('Unable to load authorization context for a new session');
  }

  return {
    accessToken,
    user: context.user,
    roles: context.roles,
    permissions: context.permissions,
  };
}

export async function loginUser(
  email: string,
  password: string,
  metadata: RequestMetadata,
): Promise<LoginResult> {
  const [record] = await db
    .select({
      id: users.id,
      passwordHash: users.passwordHash,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  const storedHash = record?.passwordHash ?? (await getDummyPasswordHash());
  const passwordValid = await verifyPassword(password, storedHash);

  if (!record || !passwordValid) {
    return { ok: false, reason: 'invalid_credentials' };
  }

  if (!record.isActive) {
    return { ok: false, reason: 'inactive' };
  }

  const now = new Date();
  const refreshToken = createOpaqueRefreshToken();
  const refreshTokenHash = hashRefreshToken(refreshToken);
  const expiresAt = getRefreshTokenExpiry();

  const [session] = await db
    .insert(userSessions)
    .values({
      userId: record.id,
      refreshTokenHash,
      userAgent: metadata.userAgent,
      ipAddress: metadata.ipAddress,
      expiresAt,
    })
    .returning({ id: userSessions.id });

  if (!session) {
    throw new Error('Unable to create user session');
  }

  await db
    .update(users)
    .set({ lastLoginAt: now })
    .where(eq(users.id, record.id));

  return {
    ok: true,
    data: {
      session: await buildSession(record.id, session.id),
      refreshToken,
      userId: record.id,
    },
  };
}

export type RotatedSession = {
  session: AuthSession;
  refreshToken: string;
  userId: string;
};

/**
 * Rotates the opaque refresh token in place. The old token becomes invalid as
 * soon as the update succeeds; a concurrent replay can win at most once.
 */
export async function rotateRefreshSession(
  rawRefreshToken: string,
  metadata: RequestMetadata,
): Promise<RotatedSession | null> {
  const currentHash = hashRefreshToken(rawRefreshToken);
  const now = new Date();

  const [record] = await db
    .select({
      sessionId: userSessions.id,
      userId: userSessions.userId,
    })
    .from(userSessions)
    .innerJoin(users, eq(users.id, userSessions.userId))
    .where(
      and(
        eq(userSessions.refreshTokenHash, currentHash),
        isNull(userSessions.revokedAt),
        gt(userSessions.expiresAt, now),
        eq(users.isActive, true),
      ),
    )
    .limit(1);

  if (!record) {
    return null;
  }

  const nextRefreshToken = createOpaqueRefreshToken();
  const nextRefreshTokenHash = hashRefreshToken(nextRefreshToken);
  const nextExpiresAt = getRefreshTokenExpiry();

  const updated = await db
    .update(userSessions)
    .set({
      refreshTokenHash: nextRefreshTokenHash,
      expiresAt: nextExpiresAt,
      userAgent: metadata.userAgent,
      ipAddress: metadata.ipAddress,
    })
    .where(
      and(
        eq(userSessions.id, record.sessionId),
        eq(userSessions.refreshTokenHash, currentHash),
        isNull(userSessions.revokedAt),
        gt(userSessions.expiresAt, now),
      ),
    )
    .returning({ id: userSessions.id });

  if (updated.length === 0) {
    return null;
  }

  const session = await buildSession(record.userId, record.sessionId);

  return {
    session,
    refreshToken: nextRefreshToken,
    userId: record.userId,
  };
}

export async function revokeRefreshSession(
  rawRefreshToken: string,
): Promise<{ userId: string } | null> {
  const refreshTokenHash = hashRefreshToken(rawRefreshToken);

  const [session] = await db
    .select({ id: userSessions.id, userId: userSessions.userId })
    .from(userSessions)
    .where(eq(userSessions.refreshTokenHash, refreshTokenHash))
    .limit(1);

  if (!session) {
    return null;
  }

  await db
    .update(userSessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(userSessions.id, session.id), isNull(userSessions.revokedAt)));

  return { userId: session.userId };
}

export async function changeOwnPassword(
  userId: string,
  currentSessionId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const [record] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!record) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.');
  }

  const currentPasswordValid = await verifyPassword(currentPassword, record.passwordHash);

  if (!currentPasswordValid) {
    throw new HttpError(400, 'INVALID_CURRENT_PASSWORD', 'Senha atual incorreta.');
  }

  if (await verifyPassword(newPassword, record.passwordHash)) {
    throw new HttpError(
      400,
      'PASSWORD_UNCHANGED',
      'A nova senha deve ser diferente da senha atual.',
    );
  }

  const passwordHash = await hashPassword(newPassword);
  const now = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ passwordHash, updatedAt: now })
      .where(eq(users.id, userId));

    await tx
      .update(userSessions)
      .set({ revokedAt: now })
      .where(
        and(
          eq(userSessions.userId, userId),
          ne(userSessions.id, currentSessionId),
          isNull(userSessions.revokedAt),
        ),
      );
  });
}
