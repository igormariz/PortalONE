import { apiErrorSchema, RECORDS_DELETE_PERMISSION } from '@portalone/shared';
import type { FastifyReply, FastifyRequest, preHandlerHookHandler } from 'fastify';
import { HttpError } from '../lib/http-error.js';
import type { AuthContext } from './types.js';

export function getAuthContext(request: FastifyRequest): AuthContext {
  if (!request.auth) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Autenticação necessária.');
  }

  return request.auth;
}

export function requirePermission(permissionCode: string): preHandlerHookHandler {
  return requireAnyPermission([permissionCode]);
}

export function requireAnyPermission(permissionCodes: string[]): preHandlerHookHandler {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const auth = request.auth;

    if (!auth) {
      return reply.code(401).send(
        apiErrorSchema.parse({
          error: { code: 'UNAUTHORIZED', message: 'Autenticação necessária.' },
        }),
      );
    }

    if (!permissionCodes.some((code) => auth.permissions.includes(code))) {
      return reply.code(403).send(
        apiErrorSchema.parse({
          error: {
            code: 'FORBIDDEN',
            message: 'Você não tem permissão para executar esta ação.',
          },
        }),
      );
    }
  };
}

/**
 * Enforces the dedicated `records:delete` permission with ZERO admin bypass.
 * Optionally also verifies that the caller holds at least one read/manage
 * permission for the target module so callers without module access cannot
 * probe or delete unrelated resources.
 */
export function requireDeletePermission(
  modulePermissionCodes?: string[],
): preHandlerHookHandler {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const auth = request.auth;

    if (!auth) {
      return reply.code(401).send(
        apiErrorSchema.parse({
          error: { code: 'UNAUTHORIZED', message: 'Autenticação necessária.' },
        }),
      );
    }

    if (!auth.permissions.includes(RECORDS_DELETE_PERMISSION)) {
      return reply.code(403).send(
        apiErrorSchema.parse({
          error: {
            code: 'FORBIDDEN',
            message: 'Seu perfil não tem permissão para excluir registros.',
          },
        }),
      );
    }

    if (
      modulePermissionCodes &&
      modulePermissionCodes.length > 0 &&
      !modulePermissionCodes.some((code) => auth.permissions.includes(code))
    ) {
      return reply.code(403).send(
        apiErrorSchema.parse({
          error: {
            code: 'FORBIDDEN',
            message: 'Você não tem permissão para acessar este módulo.',
          },
        }),
      );
    }
  };
}
