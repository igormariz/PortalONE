import { z } from 'zod';

export const LOGISTICS_TEAM_TEMPLATE_SCOPES = [
  'REGULAR',
  'TECHNICAL_EXECUTION',
] as const;

export const logisticsTeamTemplateScopeSchema = z.enum(
  LOGISTICS_TEAM_TEMPLATE_SCOPES,
);

export type LogisticsTeamTemplateScope = z.infer<
  typeof logisticsTeamTemplateScopeSchema
>;

export function normalizeFunctionGroupBase(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+nivel\s*\d+$/g, '')
    .replace(/\s+\d+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const logisticsTeamTemplateItemInputSchema = z.object({
  jobRoleId: z.uuid().nullable().optional(),
  jobFunctionId: z.uuid().nullable().optional(),
  functionGroupName: z.string().trim().min(1).max(120).nullable().optional(),
  minLevel: z.number().int().min(1).max(99).nullable().optional(),
  quantity: z.number().int().min(1, 'Informe uma quantidade maior ou igual a 1.').max(999),
  sortOrder: z.number().int().optional(),
  // O servidor deriva o escopo real a partir do cargo/função; o campo é aceito
  // apenas para compatibilidade de payload e nunca é confiado.
  scope: logisticsTeamTemplateScopeSchema.optional(),
});

export const logisticsTeamTemplateUpsertRequestSchema = z.object({
  eventTypeId: z.uuid(),
  eventComplexityId: z.uuid(),
  items: z.array(logisticsTeamTemplateItemInputSchema).max(100),
});

export const logisticsTeamTemplateItemSchema = z.object({
  id: z.uuid(),
  templateId: z.uuid(),
  scope: logisticsTeamTemplateScopeSchema,
  jobRoleId: z.uuid().nullable(),
  jobRoleName: z.string().nullable(),
  jobFunctionId: z.uuid().nullable(),
  jobFunctionLabel: z.string().nullable(),
  functionGroupName: z.string().nullable(),
  functionGroupLabel: z.string().nullable(),
  minLevel: z.number().int().positive().nullable(),
  quantity: z.number().int().positive(),
  sortOrder: z.number().int(),
  label: z.string().min(1),
});

export const logisticsTeamTemplateSchema = z.object({
  id: z.uuid(),
  eventTypeId: z.uuid(),
  eventTypeName: z.string().min(1),
  eventComplexityId: z.uuid(),
  eventComplexityName: z.string().min(1),
  items: z.array(logisticsTeamTemplateItemSchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const logisticsTeamTemplateResponseSchema = z.object({
  success: z.literal(true),
  template: logisticsTeamTemplateSchema,
});

export const logisticsTeamTemplatesCatalogResponseSchema = z.object({
  templates: z.array(logisticsTeamTemplateSchema),
  eventTypes: z.array(
    z.object({
      id: z.uuid(),
      name: z.string().min(1),
      slug: z.string().min(1),
      isActive: z.boolean(),
      sortOrder: z.number().int(),
    }),
  ),
  eventComplexities: z.array(
    z.object({
      id: z.uuid(),
      name: z.string().min(1),
      isActive: z.boolean(),
      sortOrder: z.number().int(),
    }),
  ),
  jobRoles: z.array(
    z.object({
      id: z.uuid(),
      name: z.string().min(1),
      slug: z.string().min(1),
      isActive: z.boolean(),
      isSystem: z.boolean(),
      isTechnicalExecution: z.boolean(),
      sortOrder: z.number().int(),
    }),
  ),
  jobFunctions: z.array(
    z.object({
      id: z.uuid(),
      roleId: z.uuid(),
      roleName: z.string().min(1),
      roleSlug: z.string().min(1),
      roleIsActive: z.boolean(),
      roleIsTechnicalExecution: z.boolean(),
      level: z.number().int().positive(),
      label: z.string().min(1),
      isActive: z.boolean(),
    }),
  ),
});

export const logisticsTeamSuggestedTeamSchema = z.object({
  templateId: z.uuid(),
  eventTypeId: z.uuid(),
  eventTypeName: z.string().min(1),
  eventComplexityId: z.uuid(),
  eventComplexityName: z.string().min(1),
  regularItems: z.array(logisticsTeamTemplateItemSchema),
  technicalExecutionItems: z.array(logisticsTeamTemplateItemSchema),
});

export type LogisticsTeamTemplateItemInput = z.infer<
  typeof logisticsTeamTemplateItemInputSchema
>;
export type LogisticsTeamTemplateUpsertRequest = z.infer<
  typeof logisticsTeamTemplateUpsertRequestSchema
>;
export type LogisticsTeamTemplateItem = z.infer<
  typeof logisticsTeamTemplateItemSchema
>;
export type LogisticsTeamTemplate = z.infer<
  typeof logisticsTeamTemplateSchema
>;
export type LogisticsTeamTemplateResponse = z.infer<
  typeof logisticsTeamTemplateResponseSchema
>;
export type LogisticsTeamTemplatesCatalogResponse = z.infer<
  typeof logisticsTeamTemplatesCatalogResponseSchema
>;
export type LogisticsTeamSuggestedTeam = z.infer<
  typeof logisticsTeamSuggestedTeamSchema
>;

export type LogisticsTeamPlanItemForEvaluation = {
  id: string;
  scope: LogisticsTeamTemplateScope;
  jobRoleId?: string | null;
  jobRoleName?: string | null;
  jobFunctionId?: string | null;
  jobFunctionLabel?: string | null;
  functionGroupName?: string | null;
  functionGroupLabel?: string | null;
  minLevel?: number | null;
  quantity: number;
  label?: string;
};

export type LogisticsTeamPlanPersonFunction = {
  jobFunctionId?: string | null;
  roleId?: string | null;
  roleName: string;
  isTechnicalExecution?: boolean | null;
  level: number;
};

export type LogisticsTeamPlanSelectedPerson = {
  userId: string;
  name?: string;
  selectedTechnicalJobRoleId?: string | null;
  functions: LogisticsTeamPlanPersonFunction[];
};

export type LogisticsTeamPlanItemEvaluation = {
  itemId: string;
  scope: LogisticsTeamTemplateScope;
  label: string;
  groupKey: string;
  groupLabel: string;
  minLevel: number | null;
  quantity: number;
  filledCount: number;
  remainingCount: number;
  isCompleted: boolean;
  coveredByHigherLevelCount: number;
  isBelowPlannedLevel: boolean;
  isAbovePlannedCount: boolean;
};

export type LogisticsTeamPlanBelowLevelDetail = {
  scope: LogisticsTeamTemplateScope;
  groupKey: string;
  groupLabel: string;
  plannedLevels: number[];
  pendingLevels: number[];
  selectedLevels: number[];
};

export type LogisticsTeamPlanAboveCountDetail = {
  scope: LogisticsTeamTemplateScope | null;
  groupKey: string;
  groupLabel: string | null;
  plannedCount: number;
  selectedCount: number;
  kind: 'GROUP' | 'UNPLANNED' | 'TOTAL';
};

export type LogisticsTeamPlanEvaluation = {
  items: LogisticsTeamPlanItemEvaluation[];
  selectedPeopleCount: number;
  plannedPeopleCount: number;
  fulfilledCount: number;
  pendingCount: number;
  isBelowPlannedLevel: boolean;
  isAbovePlannedCount: boolean;
  belowPlannedLevelDetails: LogisticsTeamPlanBelowLevelDetail[];
  abovePlannedCountDetails: LogisticsTeamPlanAboveCountDetail[];
};

function formatPlanItemLabel(item: LogisticsTeamPlanItemForEvaluation): string {
  const base =
    item.scope === 'TECHNICAL_EXECUTION'
      ? item.jobRoleName?.trim() ||
        item.functionGroupLabel?.trim() ||
        item.jobRoleId ||
        'Cargo técnico'
      : item.functionGroupLabel?.trim() ||
        item.jobRoleName?.trim() ||
        item.jobFunctionLabel?.trim() ||
        'Função';
  if (item.minLevel !== null && item.minLevel !== undefined) {
    return item.scope === 'TECHNICAL_EXECUTION'
      ? `${base} Nível ${item.minLevel}+`
      : `${base} Nível ${item.minLevel}`;
  }
  return base;
}

export function formatLogisticsTeamTemplateItemLabel(item: {
  scope: LogisticsTeamTemplateScope;
  jobRoleName?: string | null;
  jobRoleId?: string | null;
  jobFunctionLabel?: string | null;
  functionGroupLabel?: string | null;
  functionGroupName?: string | null;
  minLevel?: number | null;
}): string {
  const base =
    item.scope === 'TECHNICAL_EXECUTION'
      ? item.jobRoleName?.trim() ||
        item.functionGroupLabel?.trim() ||
        item.jobRoleId ||
        'Cargo técnico'
      : item.functionGroupLabel?.trim() ||
        item.jobRoleName?.trim() ||
        item.functionGroupName?.trim() ||
        item.jobFunctionLabel?.trim() ||
        'Função';
  if (item.minLevel !== null && item.minLevel !== undefined) {
    return item.scope === 'TECHNICAL_EXECUTION'
      ? `${base} Nível ${item.minLevel}+`
      : `${base} Nível ${item.minLevel}`;
  }
  return base;
}

function resolvePlanGroupKey(
  item: LogisticsTeamPlanItemForEvaluation,
): { key: string; label: string } {
  if (item.scope === 'TECHNICAL_EXECUTION') {
    const roleKey =
      item.jobRoleId?.trim() ||
      normalizeFunctionGroupBase(item.jobRoleName ?? 'cargo-tecnico');
    const label = item.jobRoleName?.trim() || 'Cargo técnico';
    return { key: `technical:${roleKey}`, label };
  }

  const groupName =
    normalizeFunctionGroupBase(
      item.functionGroupName ??
        item.functionGroupLabel ??
        item.jobRoleName ??
        item.jobFunctionLabel ??
        'funcao',
    ) || 'funcao';
  const label =
    item.functionGroupLabel?.trim() ||
    item.jobRoleName?.trim() ||
    item.jobFunctionLabel?.trim() ||
    groupName;
  return { key: `regular:${groupName}`, label };
}

function personLevelForGroup(
  person: LogisticsTeamPlanSelectedPerson,
  item: LogisticsTeamPlanItemForEvaluation,
  groupKey: string,
): number | null {
  if (item.scope === 'TECHNICAL_EXECUTION') {
    const roleKey = groupKey.replace(/^technical:/, '');
    if (
      person.selectedTechnicalJobRoleId !== undefined &&
      person.selectedTechnicalJobRoleId !== null &&
      person.selectedTechnicalJobRoleId !== roleKey
    ) {
      return null;
    }
    const levels = person.functions
      .filter(
        (fn) =>
          fn.isTechnicalExecution !== false &&
          (fn.roleId === roleKey ||
            (!fn.roleId &&
              normalizeFunctionGroupBase(fn.roleName) ===
                normalizeFunctionGroupBase(item.jobRoleName ?? ''))),
      )
      .map((fn) => fn.level)
      .filter((level) => Number.isFinite(level) && level >= 1);
    return levels.length > 0 ? Math.max(...levels) : null;
  }

  const groupBase = groupKey.replace(/^regular:/, '');
  const levels = person.functions
    .filter(
      (fn) =>
        fn.isTechnicalExecution !== true &&
        normalizeFunctionGroupBase(fn.roleName) === groupBase,
    )
    .map((fn) => fn.level)
    .filter((level) => Number.isFinite(level) && level >= 1);
  return levels.length > 0 ? Math.max(...levels) : null;
}

type PlanVacancy = {
  itemIndex: number;
  requiredLevel: number | null;
};

type PlanGroup = {
  key: string;
  scope: LogisticsTeamTemplateScope;
  label: string;
  itemIndexes: number[];
  items: LogisticsTeamPlanItemForEvaluation[];
};

export function evaluateLogisticsTeamPlan(input: {
  items: LogisticsTeamPlanItemForEvaluation[];
  people: LogisticsTeamPlanSelectedPerson[];
}): LogisticsTeamPlanEvaluation {
  const { items, people } = input;
  const itemFilledCounts = new Array<number>(items.length).fill(0);
  const itemCoveredByHigherCounts = new Array<number>(items.length).fill(0);
  const itemGroupFlags = new Array<{
    below: boolean;
    above: boolean;
  }>(items.length).fill({ below: false, above: false });

  const groups = new Map<string, PlanGroup>();
  items.forEach((item, index) => {
    const resolved = resolvePlanGroupKey(item);
    const existing = groups.get(resolved.key) ?? {
      key: resolved.key,
      scope: item.scope,
      label: resolved.label,
      itemIndexes: [],
      items: [],
    };
    existing.itemIndexes.push(index);
    existing.items.push(item);
    groups.set(resolved.key, existing);
  });

  const belowDetails: LogisticsTeamPlanBelowLevelDetail[] = [];
  const aboveDetails: LogisticsTeamPlanAboveCountDetail[] = [];
  const matchedPersonIndexes = new Set<number>();
  let totalFulfilledCount = 0;
  let totalPendingCount = 0;

  for (const group of groups.values()) {
    const personMatches: Array<{ personIndex: number; level: number }> = [];
    people.forEach((person, personIndex) => {
      const level = personLevelForGroup(person, group.items[0]!, group.key);
      if (level !== null) {
        personMatches.push({ personIndex, level });
        matchedPersonIndexes.add(personIndex);
      }
    });
    personMatches.sort((left, right) => right.level - left.level);

    const vacancies: PlanVacancy[] = [];
    for (const item of group.items) {
      const itemIndex = items.indexOf(item);
      const requiredLevel =
        item.minLevel !== null && item.minLevel !== undefined
          ? item.minLevel
          : null;
      for (let unit = 0; unit < item.quantity; unit += 1) {
        vacancies.push({ itemIndex, requiredLevel });
      }
    }
    vacancies.sort((left, right) => {
      const leftLevel = left.requiredLevel ?? 0;
      const rightLevel = right.requiredLevel ?? 0;
      return rightLevel - leftLevel || left.itemIndex - right.itemIndex;
    });

    const availablePeople = personMatches.map((match) => ({
      ...match,
      used: false,
    }));
    const vacancyFilled = new Array<boolean>(vacancies.length).fill(false);

    for (let vacancyIndex = 0; vacancyIndex < vacancies.length; vacancyIndex += 1) {
      const vacancy = vacancies[vacancyIndex]!;
      let chosenIndex = -1;
      for (let personIndex = 0; personIndex < availablePeople.length; personIndex += 1) {
        const candidate = availablePeople[personIndex]!;
        if (candidate.used) continue;
        if (
          vacancy.requiredLevel === null ||
          candidate.level >= vacancy.requiredLevel
        ) {
          chosenIndex = personIndex;
          break;
        }
      }
      if (chosenIndex === -1) continue;

      const chosen = availablePeople[chosenIndex]!;
      chosen.used = true;
      vacancyFilled[vacancyIndex] = true;
      itemFilledCounts[vacancy.itemIndex] =
        (itemFilledCounts[vacancy.itemIndex] ?? 0) + 1;
      if (
        vacancy.requiredLevel !== null &&
        chosen.level > vacancy.requiredLevel
      ) {
        itemCoveredByHigherCounts[vacancy.itemIndex] =
          (itemCoveredByHigherCounts[vacancy.itemIndex] ?? 0) + 1;
      }
    }

    const leftoverPeople = availablePeople.filter((entry) => !entry.used);
    const pendingVacancies = vacancies
      .map((vacancy, index) => ({ vacancy, index }))
      .filter(({ index }) => !vacancyFilled[index])
      .map(({ vacancy }) => vacancy);

    const groupBelow = leftoverPeople.some((person) =>
      pendingVacancies.some(
        (vacancy) =>
          vacancy.requiredLevel !== null &&
          vacancy.requiredLevel !== undefined &&
          vacancy.requiredLevel > person.level,
      ),
    );
    const plannedCount = vacancies.length;
    const selectedCount = personMatches.length;
    const groupAbove = selectedCount > plannedCount;

    if (groupBelow) {
      belowDetails.push({
        scope: group.scope,
        groupKey: group.key,
        groupLabel: group.label,
        plannedLevels: group.items
          .flatMap((item) =>
            Array.from(
              { length: item.quantity },
              () => item.minLevel ?? 0,
            ),
          )
          .sort((left, right) => right - left),
        pendingLevels: pendingVacancies
          .map((vacancy) => vacancy.requiredLevel ?? 0)
          .sort((left, right) => right - left),
        selectedLevels: leftoverPeople
          .map((person) => person.level)
          .sort((left, right) => right - left),
      });
    }
    if (groupAbove) {
      aboveDetails.push({
        scope: group.scope,
        groupKey: group.key,
        groupLabel: group.label,
        plannedCount,
        selectedCount,
        kind: 'GROUP',
      });
    }
    for (const itemIndex of group.itemIndexes) {
      itemGroupFlags[itemIndex] = { below: groupBelow, above: groupAbove };
    }
    totalFulfilledCount += vacancyFilled.filter(Boolean).length;
    totalPendingCount += pendingVacancies.length;
  }

  const totalPlannedCount = items.reduce(
    (total, item) => total + item.quantity,
    0,
  );
  const selectedPeopleCount = people.length;
  if (selectedPeopleCount > totalPlannedCount) {
    aboveDetails.push({
      scope: null,
      groupKey: 'total',
      groupLabel: null,
      plannedCount: totalPlannedCount,
      selectedCount: selectedPeopleCount,
      kind: 'TOTAL',
    });
  }
  for (let index = 0; index < people.length; index += 1) {
    if (matchedPersonIndexes.has(index)) continue;
    aboveDetails.push({
      scope: null,
      groupKey: `unplanned:${people[index]!.userId}`,
      groupLabel: people[index]!.name ?? null,
      plannedCount: 0,
      selectedCount: 1,
      kind: 'UNPLANNED',
    });
  }

  const belowSet = new Set(belowDetails.map((detail) => detail.groupKey));
  const aboveSet = new Set(
    aboveDetails
      .filter((detail) => detail.kind === 'GROUP')
      .map((detail) => detail.groupKey),
  );
  const itemEvaluations: LogisticsTeamPlanItemEvaluation[] = items.map(
    (item, index) => {
      const resolved = resolvePlanGroupKey(item);
      const filledCount = itemFilledCounts[index] ?? 0;
      const groupFlags = itemGroupFlags[index] ?? {
        below: false,
        above: false,
      };
      return {
        itemId: item.id,
        scope: item.scope,
        label: item.label?.trim() || formatPlanItemLabel(item),
        groupKey: resolved.key,
        groupLabel: resolved.label,
        minLevel: item.minLevel ?? null,
        quantity: item.quantity,
        filledCount,
        remainingCount: Math.max(0, item.quantity - filledCount),
        isCompleted: filledCount >= item.quantity,
        coveredByHigherLevelCount:
          itemCoveredByHigherCounts[index] ?? 0,
        isBelowPlannedLevel: groupFlags.below || belowSet.has(resolved.key),
        isAbovePlannedCount: groupFlags.above || aboveSet.has(resolved.key),
      };
    },
  );

  return {
    items: itemEvaluations,
    selectedPeopleCount,
    plannedPeopleCount: totalPlannedCount,
    fulfilledCount: totalFulfilledCount,
    pendingCount: totalPendingCount,
    isBelowPlannedLevel: belowDetails.length > 0,
    isAbovePlannedCount: aboveDetails.length > 0,
    belowPlannedLevelDetails: belowDetails,
    abovePlannedCountDetails: aboveDetails,
  };
}

export function evaluateLogisticsTeamPlanForScope(input: {
  scope: LogisticsTeamTemplateScope;
  items: LogisticsTeamPlanItemForEvaluation[];
  people: LogisticsTeamPlanSelectedPerson[];
}): LogisticsTeamPlanEvaluation {
  return evaluateLogisticsTeamPlan({
    items: input.items.filter((item) => item.scope === input.scope),
    people: input.people,
  });
}
