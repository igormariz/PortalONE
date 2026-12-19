import { apiErrorSchema } from '@portalone/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { loadAuthContext } from './auth-context.js';
import { verifyAccessToken } from './tokens.js';

function unauthorized(reply: FastifyReply, message: string): FastifyReply {
  return reply.code(401).send(
    apiErrorSchema.parse({
      error: { code: 'UNAUTHORIZED', message },
    }),
  );
}

/**
 * Global authentication hook for every route under /api/private.
 * A valid JWT is not enough: the session must still be active and the user
 * must still exist, be active, and have permissions loaded from the database.
 */
export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply | void> {
  const authorization = request.headers.authorization;
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  let rawToken = match?.[1];

  // Native browser EventSource cannot send custom headers. Only the dedicated
  // SSE stream route accepts the in-memory access token via query string.
  if (!rawToken) {
    const [pathname, queryString] = request.url.split('?');
    if (
      pathname === '/api/private/realtime/stream' &&
      typeof queryString === 'string'
    ) {
      rawToken =
        new URLSearchParams(queryString).get('access_token') ?? undefined;
    }
  }

  if (!rawToken) {
    return unauthorized(reply, 'Autenticação necessária.');
  }

  let claims;

  try {
    claims = await verifyAccessToken(rawToken);
  } catch {
    return unauthorized(reply, 'Sessão inválida ou expirada.');
  }

  const context = await loadAuthContext(claims.sub, claims.sid);

  if (!context) {
    return unauthorized(reply, 'Sessão inválida ou expirada.');
  }

  request.auth = context;
}
