import type { FastifyBaseLogger } from 'fastify';
import { db } from '../db/client.js';
import { auditLogs } from '../db/schema/index.js';

export type AuditInput = {
  actorUserId: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
};

/**
 * Audit writes are intentionally best-effort: an audit failure must never turn
 * an otherwise successful authenticated action into a 500. Failures are logged
 * with enough context for operators to investigate.
 */
export async function recordAudit(
  input: AuditInput,
  logger?: Pick<FastifyBaseLogger, 'error'>,
): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorUserId: input.actorUserId,
      action: input.action,
      resource: input.resource,
      resourceId: input.resourceId ?? null,
      metadata: input.metadata ?? null,
      ipAddress: input.ipAddress ?? null,
    });
  } catch (error) {
    logger?.error({ err: error, auditAction: input.action }, 'Failed to write audit log');
  }
}
