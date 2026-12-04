import { getPersonDisplayName, type AuditLogsResponse } from '@portalone/shared';
import { count, desc, eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { auditLogs, people, users } from '../../db/schema/index.js';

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
      actorPersonId: people.id,
      actorIsPf: people.isPf,
      actorIsPj: people.isPj,
      actorPersonName: people.name,
      actorTradeName: people.tradeName,
      actorLegalName: people.legalName,
      actorEmail: users.email,
    })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.actorUserId))
    .leftJoin(people, eq(people.id, users.personId))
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
        row.actorId && row.actorPersonId && row.actorEmail
          ? {
              id: row.actorId,
              personId: row.actorPersonId,
              name: getPersonDisplayName({
                isPf: row.actorIsPf ?? false,
                isPj: row.actorIsPj ?? false,
                name: row.actorPersonName,
                tradeName: row.actorTradeName,
                legalName: row.actorLegalName,
              }),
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
