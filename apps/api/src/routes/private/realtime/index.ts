import { randomUUID } from 'node:crypto';
import { REALTIME_CONNECTED_EVENT_NAME } from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { getAuthContext } from '../../../auth/rbac.js';
import { env } from '../../../env.js';
import { realtimeBroker } from '../../../modules/realtime/realtime.broker.js';

function allowedCorsOrigin(origin: string | undefined): string | null {
  if (!origin) return null;
  const allowed = env.CORS_ORIGIN.split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  return allowed.includes(origin) ? origin : null;
}

export const realtimeRoutes: FastifyPluginAsync = async (app) => {
  app.get('/stream', async (request, reply) => {
    const auth = getAuthContext(request);
    const corsOrigin = allowedCorsOrigin(request.headers.origin);

    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff',
      ...(corsOrigin
        ? {
            'Access-Control-Allow-Origin': corsOrigin,
            'Access-Control-Allow-Credentials': 'true',
            Vary: 'Origin',
          }
        : {}),
    });
    raw.flushHeaders?.();
    try {
      raw.socket?.setTimeout(0);
      raw.socket?.setNoDelay(true);
      raw.socket?.setKeepAlive(true);
    } catch {
      // socket tuning is best-effort
    }

    raw.write(
      `event: ${REALTIME_CONNECTED_EVENT_NAME}\ndata: {"ok":true}\n\n`,
    );

    const clientId = randomUUID();
    let cleanedUp = false;
    const cleanup = (): void => {
      if (cleanedUp) return;
      cleanedUp = true;
      realtimeBroker.removeClient(clientId);
      try {
        if (!raw.writableEnded && !raw.destroyed) {
          raw.end();
        }
      } catch {
        // connection already gone
      }
    };

    realtimeBroker.addClient({
      id: clientId,
      userId: auth.user.id,
      permissions: new Set(auth.permissions),
      write: (chunk) => {
        if (cleanedUp || raw.destroyed || raw.writableEnded) {
          throw new Error('SSE connection is closed');
        }
        raw.write(chunk);
      },
      close: cleanup,
    });

    request.raw.on('close', cleanup);
    request.raw.on('aborted', cleanup);
    raw.on('close', cleanup);
    raw.on('error', cleanup);
  });
};
