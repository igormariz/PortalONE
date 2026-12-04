import type { AuditLogsResponse } from '@portalone/shared';
import { count, desc, eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { auditLogs, users } from '../../db/schema/index.js';

export async function listAuditLogs(
  page: number,
  pageSize: number,
): Promise<AuditLogsResponse> {
  const offset = (page - 1) * pageSize;

  const totalRow = await db.select({ value: count() }).from(auditLogs);
  const rows = await db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      resource: auditLogs.resource,
      resourceId: auditLogs.resourceId,
      metadata: auditLogs.metadata,
      ipAddress: auditLogs.ipAddress,
      createdAt: auditLogs.createdAt,
      actorId: users.id,
      actorName: users.name,
      actorEmail: users.email,
    })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.actorUserId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(pageSize)
    .offset(offset);

  const total = totalRow[0]?.value ?? 0;

  return {
    items: rows.map((row) => ({
      id: row.id,
      action: row.action,
      resource: row.resource,
      resourceId: row.resourceId,
      metadata: row.metadata ?? null,
      ipAddress: row.ipAddress,
      createdAt: row.createdAt.toISOString(),
      actor:
        row.actorId && row.actorName && row.actorEmail
          ? {
              id: row.actorId,
              name: row.actorName,
              email: row.actorEmail,
            }
          : null,
    })),
    page,
    pageSize,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
  };
}
