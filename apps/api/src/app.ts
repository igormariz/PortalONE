import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { apiErrorSchema } from '@portalone/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { closeDb } from './db/client.js';
import { env } from './env.js';
import { HttpError } from './lib/http-error.js';
import { privateRoutes } from './routes/private/index.js';
import { publicRoutes } from './routes/public/index.js';
import { closeAllRealtimeClients } from './modules/realtime/realtime.broker.js';

const REDACT_PATHS = ['req.headers.authorization', 'req.headers.cookie'];

function getStatusCode(error: unknown): number {
  if (
    typeof error === 'object' &&
    error !== null &&
    'statusCode' in error &&
    typeof error.statusCode === 'number'
  ) {
    return error.statusCode;
  }

  return 500;
}

function getErrorCode(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    return error.code;
  }

  return 'REQUEST_ERROR';
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return 'Request failed.';
}

function parseAllowedOrigins(value: string): string[] {
  const origins = value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    throw new Error('CORS_ORIGIN must contain at least one origin');
  }

  if (origins.includes('*')) {
    throw new Error('CORS_ORIGIN cannot be "*" because credentials are enabled');
  }

  return origins;
}

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    trustProxy: true,
    logger:
      env.NODE_ENV === 'development'
        ? {
            level: env.LOG_LEVEL,
            redact: REDACT_PATHS,
            transport: {
              target: 'pino-pretty',
              options: {
                colorize: true,
                ignore: 'pid,hostname',
                translateTime: 'SYS:HH:MM:ss',
              },
            },
          }
        : {
            level: env.LOG_LEVEL,
            redact: REDACT_PATHS,
          },
  });

  await app.register(cors, {
    origin: parseAllowedOrigins(env.CORS_ORIGIN),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-warehouse-unit-id'],
    maxAge: 86_400,
  });

  await app.register(cookie);
  await app.register(multipart, {
    limits: {
      fileSize: 50 * 1024 * 1024,
      files: 10,
      fields: 20,
    },
  });
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: () =>
      new HttpError(
        429,
        'RATE_LIMITED',
        'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
      ),
  });

  app.decorateRequest('auth', null);

  app.addHook('onSend', async (_request, reply) => {
    reply.header(
      'Permissions-Policy',
      'camera=(self), microphone=(), geolocation=()',
    );
    reply.header('X-Content-Type-Options', 'nosniff');
  });

  app.setNotFoundHandler((_request, reply) => {
    return reply.code(404).send(
      apiErrorSchema.parse({
        error: { code: 'NOT_FOUND', message: 'Route not found.' },
      }),
    );
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      const message = error.issues
        .map((issue) => issue.message)
        .join('; ') || 'Dados inválidos.';

      return reply.code(400).send(
        apiErrorSchema.parse({
          error: { code: 'VALIDATION_ERROR', message },
        }),
      );
    }

    const statusCode = getStatusCode(error);

    if (statusCode >= 500) {
      request.log.error({ err: error }, 'Unhandled request error');
    }

    return reply.code(statusCode).send(
      apiErrorSchema.parse({
        error: {
          code: statusCode >= 500 ? 'INTERNAL_ERROR' : getErrorCode(error),
          message: statusCode >= 500 ? 'Internal server error.' : getErrorMessage(error),
          ...(error instanceof HttpError && error.details ? error.details : {}),
        },
      }),
    );
  });

  await app.register(publicRoutes, { prefix: '/api/public' });
  await app.register(privateRoutes, { prefix: '/api/private' });

  app.addHook('onClose', async () => {
    closeAllRealtimeClients();
    await closeDb();
  });

  return app;
}
