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

  if (!match?.[1]) {
    return unauthorized(reply, 'Autenticação necessária.');
  }

  let claims;

  try {
    claims = await verifyAccessToken(match[1]);
  } catch {
    return unauthorized(reply, 'Sessão inválida ou expirada.');
  }

  const context = await loadAuthContext(claims.sub, claims.sid);

  if (!context) {
    return unauthorized(reply, 'Sessão inválida ou expirada.');
  }

  request.auth = context;
}
