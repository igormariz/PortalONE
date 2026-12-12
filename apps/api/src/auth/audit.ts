import type { FastifyBaseLogger } from 'fastify';
import { db } from '../db/client.js';
import { auditLogs } from '../db/schema/index.js';

export type AuditTx = Pick<typeof db, 'insert'>;

export type AuditInput = {
  actorUserId: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
};

export type DeleteAuditContext = {
  actorUserId: string;
  ipAddress: string | null;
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

/**
 * Mandatory transactional audit record for permanent record deletions.
 * Executes inside the caller's database transaction so the delete and its
 * audit snapshot commit or roll back atomically.
 */
export async function recordDeleteAuditTx(
  tx: AuditTx,
  input: {
    actorUserId: string;
    ipAddress: string | null;
    module: string;
    entityType: string;
    entityId: string;
    snapshot: Record<string, unknown>;
  },
): Promise<void> {
  await tx.insert(auditLogs).values({
    actorUserId: input.actorUserId,
    action: 'DELETE',
    resource: input.module,
    resourceId: input.entityId,
    metadata: {
      entityType: input.entityType,
      snapshot: input.snapshot,
    },
    ipAddress: input.ipAddress,
  });
}
