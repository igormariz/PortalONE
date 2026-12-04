import type { FastifyReply } from 'fastify';
import { env } from '../env.js';
import { REFRESH_COOKIE_NAME } from './constants.js';

const REFRESH_COOKIE_PATH = '/api/public/auth';

function baseCookieOptions(): {
  httpOnly: true;
  secure: boolean;
  sameSite: 'lax' | 'none' | 'strict';
  path: string;
} {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: REFRESH_COOKIE_PATH,
  };
}

export function setRefreshCookie(reply: FastifyReply, token: string): void {
  reply.setCookie(REFRESH_COOKIE_NAME, token, {
    ...baseCookieOptions(),
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
  });
}

export function clearRefreshCookie(reply: FastifyReply): void {
  reply.clearCookie(REFRESH_COOKIE_NAME, baseCookieOptions());
}
