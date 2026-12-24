import {
  formatJobFunctionLabel,
  formatLogisticsTeamTemplateItemLabel,
  logisticsTeamTemplateItemSchema,
  logisticsTeamTemplateScopeSchema,
  normalizeFunctionGroupBase,
  type LogisticsTeamTemplate,
  type LogisticsTeamTemplateItem,
  type LogisticsTeamTemplateItemInput,
  type LogisticsTeamTemplateScope,
  type LogisticsTeamTemplateUpsertRequest,
  type LogisticsTeamTemplatesCatalogResponse,
} from '@portalone/shared';
import { and, asc, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { db } from '../../db/client.js';
import {
  crmEventComplexities,
  crmEventTypes,
  logisticsTeamTemplateItems,
  logisticsTeamTemplates,
  userJobFunctions,
  userJobRoles,
} from '../../db/schema/index.js';
import { compareCatalogReferenceNamesPtBr } from '../../lib/catalog-reference.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';

type LogisticsTeamTemplateDb = Pick<
  typeof db,
  'select' | 'insert' | 'update' | 'delete'
>;

type ResolvedTemplateItemInsert = {
  scope: LogisticsTeamTemplateScope;
  jobRoleId: string | null;
  jobFunctionId: string | null;
  functionGroupName: string | null;
  minLevel: number | null;
  quantity: number;
  sortOrder: number;
};

async function loadTemplates(
  executor: LogisticsTeamTemplateDb,
  templateId?: string,
): Promise<LogisticsTeamTemplate[]> {
  const templateRows = await executor
    .select({
      id: logisticsTeamTemplates.id,
      eventTypeId: logisticsTeamTemplates.eventTypeId,
      eventTypeName: crmEventTypes.name,
      eventComplexityId: logisticsTeamTemplates.eventComplexityId,
      eventComplexityName: crmEventComplexities.name,
      createdAt: logisticsTeamTemplates.createdAt,
      updatedAt: logisticsTeamTemplates.updatedAt,
    })
    .from(logisticsTeamTemplates)
    .innerJoin(
      crmEventTypes,
      eq(crmEventTypes.id, logisticsTeamTemplates.eventTypeId),
    )
    .innerJoin(
      crmEventComplexities,
      eq(crmEventComplexities.id, logisticsTeamTemplates.eventComplexityId),
    )
    .where(
      templateId
        ? eq(logisticsTeamTemplates.id, templateId)
        : undefined,
    )
    .orderBy(
      asc(crmEventTypes.sortOrder),
      asc(crmEventTypes.name),
      asc(crmEventComplexities.sortOrder),
      asc(crmEventComplexities.name),
    );

  if (templateRows.length === 0) {
    return [];
  }

  const functionRole = alias(userJobRoles, 'template_item_function_role');
  const itemRows = await executor
    .select({
      item: logisticsTeamTemplateItems,
      jobRoleName: userJobRoles.name,
      jobRoleSlug: userJobRoles.slug,
      jobRoleIsTechnicalExecution: userJobRoles.isTechnicalExecution,
      functionRoleName: functionRole.name,
      functionRoleSlug: functionRole.slug,
      functionLevel: userJobFunctions.level,
    })
    .from(logisticsTeamTemplateItems)
    .leftJoin(
      userJobRoles,
      eq(userJobRoles.id, logisticsTeamTemplateItems.jobRoleId),
    )
    .leftJoin(
      userJobFunctions,
      eq(userJobFunctions.id, logisticsTeamTemplateItems.jobFunctionId),
    )
    .leftJoin(
      functionRole,
      eq(functionRole.id, userJobFunctions.roleId),
    )
    .where(
      templateId
        ? eq(logisticsTeamTemplateItems.templateId, templateId)
        : undefined,
    )
    .orderBy(
      asc(logisticsTeamTemplateItems.sortOrder),
      asc(logisticsTeamTemplateItems.createdAt),
    );

  const itemsByTemplate = new Map<string, LogisticsTeamTemplateItem[]>();
  for (const row of itemRows) {
    const item = row.item;
    const scope = logisticsTeamTemplateScopeSchema.parse(item.scope);
    const minLevel = item.minLevel ?? row.functionLevel ?? null;
    const jobRoleName =
      scope === 'TECHNICAL_EXECUTION'
        ? row.jobRoleName ?? row.functionRoleName ?? null
        : row.jobRoleName ?? null;
    const functionGroupLabel =
      row.functionRoleName ?? row.jobRoleName ?? item.functionGroupName ?? null;
    const resolvedItem: LogisticsTeamTemplateItem = {
      id: item.id,
      templateId: item.templateId,
      scope,
      jobRoleId: item.jobRoleId,
      jobRoleName,
      jobFunctionId: item.jobFunctionId,
      jobFunctionLabel:
        row.functionRoleName && row.functionLevel !== null
          ? formatJobFunctionLabel(row.functionRoleName, row.functionLevel)
          : null,
      functionGroupName:
        item.functionGroupName ??
        (row.functionRoleName
          ? normalizeFunctionGroupBase(row.functionRoleName)
          : null),
      functionGroupLabel,
      minLevel,
      quantity: item.quantity,
      sortOrder: item.sortOrder,
      label: formatLogisticsTeamTemplateItemLabel({
        scope,
        jobRoleName,
        jobRoleId: item.jobRoleId,
        functionGroupLabel,
        functionGroupName: item.functionGroupName,
        jobFunctionLabel:
          row.functionRoleName && row.functionLevel !== null
            ? formatJobFunctionLabel(row.functionRoleName, row.functionLevel)
            : null,
        minLevel,
      }),
    };
    const list = itemsByTemplate.get(item.templateId) ?? [];
    list.push(logisticsTeamTemplateItemSchema.parse(resolvedItem));
    itemsByTemplate.set(item.templateId, list);
  }

  return templateRows.map((row) => ({
    id: row.id,
    eventTypeId: row.eventTypeId,
    eventTypeName: row.eventTypeName,
    eventComplexityId: row.eventComplexityId,
    eventComplexityName: row.eventComplexityName,
    items: itemsByTemplate.get(row.id) ?? [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function listLogisticsTeamTemplates(
  executor: LogisticsTeamTemplateDb = db,
): Promise<LogisticsTeamTemplate[]> {
  return loadTemplates(executor);
}

export async function getLogisticsTeamTemplatesCatalog(): Promise<LogisticsTeamTemplatesCatalogResponse> {
  const [templates, eventTypeRows, complexityRows, roleRows, functionRows] =
    await Promise.all([
      listLogisticsTeamTemplates(db),
      db
        .select({
          id: crmEventTypes.id,
          name: crmEventTypes.name,
          slug: crmEventTypes.slug,
          isActive: crmEventTypes.isActive,
          sortOrder: crmEventTypes.sortOrder,
        })
        .from(crmEventTypes)
        .orderBy(asc(crmEventTypes.sortOrder), asc(crmEventTypes.name)),
      db
        .select({
          id: crmEventComplexities.id,
          name: crmEventComplexities.name,
          isActive: crmEventComplexities.isActive,
          sortOrder: crmEventComplexities.sortOrder,
        })
        .from(crmEventComplexities)
        .orderBy(
          asc(crmEventComplexities.sortOrder),
          asc(crmEventComplexities.name),
        ),
      db
        .select({
          id: userJobRoles.id,
          name: userJobRoles.name,
          slug: userJobRoles.slug,
          isActive: userJobRoles.isActive,
          isSystem: userJobRoles.isSystem,
          isTechnicalExecution: userJobRoles.isTechnicalExecution,
          sortOrder: userJobRoles.sortOrder,
        })
        .from(userJobRoles)
        .orderBy(asc(userJobRoles.sortOrder), asc(userJobRoles.name)),
      db
        .select({
          id: userJobFunctions.id,
          roleId: userJobRoles.id,
          roleName: userJobRoles.name,
          roleSlug: userJobRoles.slug,
          roleIsActive: userJobRoles.isActive,
          roleIsTechnicalExecution: userJobRoles.isTechnicalExecution,
          level: userJobFunctions.level,
          isActive: userJobFunctions.isActive,
        })
        .from(userJobFunctions)
        .innerJoin(userJobRoles, eq(userJobRoles.id, userJobFunctions.roleId))
        .orderBy(
          asc(userJobRoles.name),
          asc(userJobFunctions.level),
        ),
    ]);

  return {
    templates,
    eventTypes: eventTypeRows,
    eventComplexities: complexityRows,
    jobRoles: [...roleRows].sort(compareCatalogReferenceNamesPtBr),
    jobFunctions: functionRows
      .map((row) => ({
        id: row.id,
        roleId: row.roleId,
        roleName: row.roleName,
        roleSlug: row.roleSlug,
        roleIsActive: row.roleIsActive,
        roleIsTechnicalExecution: row.roleIsTechnicalExecution,
        level: row.level,
        label: formatJobFunctionLabel(row.roleName, row.level),
        isActive: row.isActive,
      }))
      .sort(
        (left, right) =>
          compareCatalogReferenceNamesPtBr(
            { name: left.roleName },
            { name: right.roleName },
          ) || left.level - right.level,
      ),
  };
}

function resolveTemplateItem(
  input: LogisticsTeamTemplateItemInput,
  index: number,
  context: {
    rolesById: Map<string, typeof userJobRoles.$inferSelect>;
    functionsById: Map<string, typeof userJobFunctions.$inferSelect>;
    functions: Array<typeof userJobFunctions.$inferSelect>;
  },
): ResolvedTemplateItemInsert {
  const requestedRole = input.jobRoleId
    ? context.rolesById.get(input.jobRoleId)
    : null;
  if (input.jobRoleId && !requestedRole) {
    throw new HttpError(
      400,
      'INVALID_JOB_ROLE',
      'Cargo informado não existe.',
    );
  }

  const requestedFunction = input.jobFunctionId
    ? context.functionsById.get(input.jobFunctionId)
    : null;
  if (input.jobFunctionId && !requestedFunction) {
    throw new HttpError(
      400,
      'INVALID_JOB_FUNCTION',
      'Função informada não existe.',
    );
  }

  if (
    requestedRole &&
    requestedFunction &&
    requestedFunction.roleId !== requestedRole.id
  ) {
    throw new HttpError(
      400,
      'INCONSISTENT_JOB_FUNCTION',
      'A função informada não pertence ao cargo selecionado.',
    );
  }

  let role = requestedRole ?? null;
  let jobFunction = requestedFunction ?? null;

  if (!role && jobFunction) {
    role = context.rolesById.get(jobFunction.roleId) ?? null;
  }

  if (!role && input.functionGroupName) {
    const normalizedGroup = normalizeFunctionGroupBase(input.functionGroupName);
    const groupRoles = [...context.rolesById.values()].filter(
      (candidate) =>
        normalizeFunctionGroupBase(candidate.name) === normalizedGroup,
    );
    const groupRoleIds = new Set(groupRoles.map((candidate) => candidate.id));
    const candidateFunctions = context.functions.filter(
      (fn) =>
        groupRoleIds.has(fn.roleId) &&
        (input.minLevel === null ||
          input.minLevel === undefined ||
          fn.level === input.minLevel),
    );
    const chosenFunction =
      candidateFunctions.find((fn) => fn.isActive) ?? candidateFunctions[0];
    if (chosenFunction) {
      jobFunction = chosenFunction;
      role = context.rolesById.get(chosenFunction.roleId) ?? null;
    } else if (groupRoles.length === 1) {
      role = groupRoles[0] ?? null;
    }
  }

  if (!role) {
    throw new HttpError(
      400,
      'JOB_ROLE_OR_FUNCTION_REQUIRED',
      'Selecione um cargo ou função para o item da equipe sugerida.',
    );
  }

  const sortOrder = input.sortOrder ?? (index + 1) * 10;

  if (role.isTechnicalExecution) {
    const technicalFunction = jobFunction;
    if (technicalFunction) {
      const roleFunctions = context.functions.filter(
        (fn) => fn.roleId === role.id,
      );
      if (!roleFunctions.some((fn) => fn.id === technicalFunction.id)) {
        throw new HttpError(
          400,
          'INCONSISTENT_JOB_FUNCTION',
          'A função informada não pertence ao cargo técnico selecionado.',
        );
      }
    }

    let minLevel: number | null =
      input.minLevel !== undefined ? input.minLevel : null;
    if (
      minLevel === null &&
      input.minLevel === undefined &&
      jobFunction
    ) {
      minLevel = jobFunction.level;
    }

    if (minLevel !== null) {
      const hasLevel = context.functions.some(
        (fn) => fn.roleId === role.id && fn.level === minLevel,
      );
      if (!hasLevel) {
        throw new HttpError(
          400,
          'INVALID_JOB_LEVEL',
          'O nível informado não existe para este cargo técnico.',
        );
      }
    }

    return {
      scope: 'TECHNICAL_EXECUTION',
      jobRoleId: role.id,
      jobFunctionId: minLevel !== null && !jobFunction ? null : jobFunction?.id ?? null,
      functionGroupName: null,
      minLevel,
      quantity: input.quantity,
      sortOrder,
    };
  }

  if (!jobFunction) {
    if (input.minLevel !== null && input.minLevel !== undefined) {
      const roleFunctions = context.functions.filter(
        (fn) => fn.roleId === role.id && fn.level === input.minLevel,
      );
      jobFunction =
        roleFunctions.find((fn) => fn.isActive) ?? roleFunctions[0] ?? null;
      if (!jobFunction) {
        throw new HttpError(
          400,
          'INVALID_JOB_LEVEL',
          'O nível informado não existe para este cargo.',
        );
      }
    } else {
      const activeRoleFunctions = context.functions.filter(
        (fn) => fn.roleId === role.id && fn.isActive,
      );
      if (activeRoleFunctions.length === 1) {
        jobFunction = activeRoleFunctions[0] ?? null;
      }
    }
  }

  if (!jobFunction) {
    throw new HttpError(
      400,
      'JOB_FUNCTION_REQUIRED',
      'Selecione a função/nível para o cargo regular.',
    );
  }

  if (
    input.minLevel !== null &&
    input.minLevel !== undefined &&
    input.minLevel !== jobFunction.level
  ) {
    throw new HttpError(
      400,
      'INVALID_JOB_LEVEL',
      'O nível informado não corresponde à função selecionada.',
    );
  }

  return {
    scope: 'REGULAR',
    jobRoleId: null,
    jobFunctionId: jobFunction.id,
    functionGroupName: normalizeFunctionGroupBase(role.name),
    minLevel: jobFunction.level,
    quantity: input.quantity,
    sortOrder,
  };
}

export async function upsertLogisticsTeamTemplate(
  input: LogisticsTeamTemplateUpsertRequest,
): Promise<{ template: LogisticsTeamTemplate; created: boolean }> {
  try {
    const result = await db.transaction(async (tx) => {
      const [eventType] = await tx
        .select({ id: crmEventTypes.id })
        .from(crmEventTypes)
        .where(eq(crmEventTypes.id, input.eventTypeId))
        .limit(1);
      if (!eventType) {
        throw new HttpError(
          400,
          'INVALID_EVENT_TYPE',
          'Tipo de evento informado não existe.',
        );
      }
      const [complexity] = await tx
        .select({ id: crmEventComplexities.id })
        .from(crmEventComplexities)
        .where(eq(crmEventComplexities.id, input.eventComplexityId))
        .limit(1);
      if (!complexity) {
        throw new HttpError(
          400,
          'INVALID_EVENT_COMPLEXITY',
          'Complexidade de evento informada não existe.',
        );
      }

      const [roles, functions] = await Promise.all([
        tx.select().from(userJobRoles),
        tx.select().from(userJobFunctions),
      ]);
      const context = {
        rolesById: new Map(roles.map((role) => [role.id, role])),
        functionsById: new Map(functions.map((fn) => [fn.id, fn])),
        functions,
      };

      const seenItemKeys = new Set<string>();
      const resolvedItems = input.items.map((item, index) => {
        const resolved = resolveTemplateItem(item, index, context);
        const key =
          resolved.scope === 'TECHNICAL_EXECUTION'
            ? `TECH:${resolved.jobRoleId}:${resolved.minLevel ?? 0}`
            : `REG:${resolved.jobFunctionId}`;
        if (seenItemKeys.has(key)) {
          throw new HttpError(
            409,
            'DUPLICATE_TEMPLATE_ITEM',
            'Já existe um item com este cargo/função e nível neste template.',
          );
        }
        seenItemKeys.add(key);
        return resolved;
      });

      const [matchedExisting] = await tx
        .select()
        .from(logisticsTeamTemplates)
        .where(
          and(
            eq(logisticsTeamTemplates.eventTypeId, input.eventTypeId),
            eq(
              logisticsTeamTemplates.eventComplexityId,
              input.eventComplexityId,
            ),
          ),
        )
        .limit(1);

      let templateId: string;
      let created = false;
      if (matchedExisting) {
        templateId = matchedExisting.id;
        await tx
          .update(logisticsTeamTemplates)
          .set({ updatedAt: new Date() })
          .where(eq(logisticsTeamTemplates.id, templateId));
        await tx
          .delete(logisticsTeamTemplateItems)
          .where(eq(logisticsTeamTemplateItems.templateId, templateId));
      } else {
        const [inserted] = await tx
          .insert(logisticsTeamTemplates)
          .values({
            eventTypeId: input.eventTypeId,
            eventComplexityId: input.eventComplexityId,
            updatedAt: new Date(),
          })
          .returning({ id: logisticsTeamTemplates.id });
        if (!inserted) {
          throw new Error('Unable to create logistics team template');
        }
        templateId = inserted.id;
        created = true;
      }

      if (resolvedItems.length > 0) {
        await tx.insert(logisticsTeamTemplateItems).values(
          resolvedItems.map((item) => ({
            templateId,
            ...item,
            updatedAt: new Date(),
          })),
        );
      }

      const [template] = await loadTemplates(tx, templateId);
      if (!template) {
        throw new Error('Logistics team template could not be loaded');
      }
      return { template, created };
    });

    return result;
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(
        409,
        'DUPLICATE_TEMPLATE_ITEM',
        'Já existe um item com este cargo/função e nível neste template.',
      );
    }
    throw error;
  }
}

export async function deleteLogisticsTeamTemplate(
  templateId: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(logisticsTeamTemplates)
      .where(eq(logisticsTeamTemplates.id, templateId))
      .limit(1);
    if (!existing) {
      throw new HttpError(
        404,
        'TEAM_TEMPLATE_NOT_FOUND',
        'Equipe sugerida não encontrada.',
      );
    }

    await tx
      .delete(logisticsTeamTemplates)
      .where(eq(logisticsTeamTemplates.id, templateId));
    await recordDeleteAuditTx(tx, {
      actorUserId: auditContext.actorUserId,
      ipAddress: auditContext.ipAddress,
      module: 'settings',
      entityType: 'logistics_team_template',
      entityId: templateId,
      snapshot: {
        id: templateId,
        eventTypeId: existing.eventTypeId,
        eventComplexityId: existing.eventComplexityId,
      },
    });
  });
}
