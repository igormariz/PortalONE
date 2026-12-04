import { createHash, randomBytes } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { z } from 'zod';
import { env } from '../env.js';

const JWT_ISSUER = 'portalone';
const JWT_AUDIENCE = 'portalone-api';
const JWT_SECRET = new TextEncoder().encode(env.JWT_SECRET);

const accessTokenClaimsSchema = z.object({
  sub: z.uuid(),
  sid: z.uuid(),
  typ: z.literal('access'),
});

export type AccessTokenClaims = z.infer<typeof accessTokenClaimsSchema>;

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createOpaqueRefreshToken(): string {
  return randomBytes(48).toString('base64url');
}

export function getRefreshTokenExpiry(): Date {
  return new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1_000);
}

export async function signAccessToken(userId: string, sessionId: string): Promise<string> {
  const now = Math.floor(Date.now() / 1_000);

  return new SignJWT({ sid: sessionId, typ: 'access' })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt(now)
    .setExpirationTime(now + env.ACCESS_TOKEN_TTL_MINUTES * 60)
    .sign(JWT_SECRET);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenClaims> {
  const { payload } = await jwtVerify(token, JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  const claims = accessTokenClaimsSchema.safeParse(payload);

  if (!claims.success) {
    throw new Error('Invalid access token claims');
  }

  return claims.data;
}
