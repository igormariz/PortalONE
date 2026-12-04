import type { FastifyRequest } from 'fastify';

export type RequestMetadata = {
  ipAddress: string | null;
  userAgent: string | null;
};

export function getRequestMetadata(request: FastifyRequest): RequestMetadata {
  const userAgent = request.headers['user-agent'];

  return {
    ipAddress: request.ip.slice(0, 128),
    userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 512) : null,
  };
}
