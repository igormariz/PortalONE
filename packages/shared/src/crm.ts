import { z } from 'zod';
import { contractStatusSchema } from './contracts.js';
import { eventLifecycleFieldsShape } from './event-lifecycle.js';
import { personPhoneSchema } from './people.js';
import { slugSchema } from './settings.js';

export const crmStageKindSchema = z.enum([
  'TRIAGE',
  'NORMAL',
  'CLOSING',
  'WON',
  'LOST',
]);
export const crmAutoAdvanceTriggerSchema = z.enum([
  'ON_OWNER_ASSIGNED',
  'MANUAL_COMPLETE',
  'ON_BUDGET_UPLOAD',
  'ON_BUDGET_APPROVED',
  'ON_SIGNED_CONTRACT_UPLOAD',
  'NONE',
]);
export const crmContractPartyTypeSchema = z.enum(['PF', 'PJ']);
export const SINGLE_EVENT_LINE_MESSAGE =
  'Selecione no máximo uma linha do evento.';
export const crmDocumentKindSchema = z.enum(['BUDGET', 'PROJECT']);
export const crmActivityTypeSchema = z.enum(['STAGE_TASK', 'USER_TASK', 'NOTE']);
export const crmBoardTaskStatusSchema = z.enum([
  'PENDING',
  'OVERDUE',
  'COMPLETED',
  'READY',
]);

const nullableText = (max: number) =>
  z
    .union([z.string(), z.null()])
    .transform((value) => {
      if (value === null) {
        return null;
      }

      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine((value) => value === null || value.length <= max, {
      message: `Use no máximo ${max} caracteres.`,
    });

// ---------------------------------------------------------------------------
// Kanban configuration
// ---------------------------------------------------------------------------

export const crmStageSchema = z.object({
  id: z.uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
  color: z.string().min(1),
  sortOrder: z.number().int(),
  stageKind: crmStageKindSchema,
  isActive: z.boolean(),
  autoAdvanceOnComplete: z.boolean(),
  autoAdvanceTrigger: crmAutoAdvanceTriggerSchema,
  autoTaskEnabled: z.boolean(),
  autoTaskTitle: z.string().min(1),
  autoTaskInstructions: z.string().nullable(),
  autoTaskDeadlineDays: z.number().int().positive(),
  requireObservationToComplete: z.boolean(),
  requireBudgetToAdvance: z.boolean(),
  requireApprovedBudgetToAdvance: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const crmReferenceItemSchema = z.object({
  id: z.uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const crmStageCreateRequestSchema = z.object({
  slug: slugSchema,
  name: z.string().trim().min(2, 'Informe o nome da etapa.').max(120),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use uma cor hexadecimal no formato #RRGGBB.')
    .default('#334155'),
  sortOrder: z.number().int().min(0).max(10_000).default(0),
  stageKind: crmStageKindSchema.default('NORMAL'),
  isActive: z.boolean().default(true),
  autoAdvanceOnComplete: z.boolean().default(true),
  autoAdvanceTrigger: crmAutoAdvanceTriggerSchema.default('MANUAL_COMPLETE'),
  autoTaskEnabled: z.boolean().default(true),
  autoTaskTitle: z
    .string()
    .trim()
    .min(2, 'Informe o título da tarefa automática.')
    .max(200)
    .default('FOLLOW-UP DA ETAPA'),
  autoTaskInstructions: nullableText(5_000).default(null),
  autoTaskDeadlineDays: z.number().int().min(1).max(365).default(4),
  requireObservationToComplete: z.boolean().default(false),
  requireBudgetToAdvance: z.boolean().default(false),
  requireApprovedBudgetToAdvance: z.boolean().default(false),
});

export const crmStageUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome da etapa.').max(120).optional(),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9a-fA-F]{6}$/, 'Use uma cor hexadecimal no formato #RRGGBB.')
      .optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
    stageKind: crmStageKindSchema.optional(),
    isActive: z.boolean().optional(),
    autoAdvanceOnComplete: z.boolean().optional(),
    autoAdvanceTrigger: crmAutoAdvanceTriggerSchema.optional(),
    autoTaskEnabled: z.boolean().optional(),
    autoTaskTitle: z
      .string()
      .trim()
      .min(2, 'Informe o título da tarefa automática.')
      .max(200)
      .optional(),
    autoTaskInstructions: nullableText(5_000).optional(),
    autoTaskDeadlineDays: z.number().int().min(1).max(365).optional(),
    requireObservationToComplete: z.boolean().optional(),
    requireBudgetToAdvance: z.boolean().optional(),
    requireApprovedBudgetToAdvance: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const crmStageReorderRequestSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.uuid(),
        sortOrder: z.number().int().min(0).max(10_000),
      }),
    )
    .min(1),
});

export const crmReferenceCreateRequestSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(120),
  isActive: z.boolean().optional(),
});

export const crmReferenceUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(120).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (value) => value.name !== undefined || value.isActive !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  );

export const crmEventTypeCreateRequestSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(120),
  isActive: z.boolean().optional(),
});

export const crmEventTypeUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(120).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (value) => value.name !== undefined || value.isActive !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  );

export const crmEventComplexitySchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const crmEventComplexityCreateRequestSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(120),
  isActive: z.boolean().optional(),
});

export const crmEventComplexityUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(120).optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.sortOrder !== undefined ||
      value.isActive !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  );

export const crmEventComplexitiesResponseSchema = z.object({
  eventComplexities: z.array(crmEventComplexitySchema),
});

export const crmEventComplexityResponseSchema = z.object({
  eventComplexity: crmEventComplexitySchema,
});

export const crmStagesResponseSchema = z.object({
  stages: z.array(crmStageSchema),
});

export const crmStageResponseSchema = z.object({
  stage: crmStageSchema,
});

export const crmLeadSourcesResponseSchema = z.object({
  leadSources: z.array(crmReferenceItemSchema),
});

export const crmLeadSourceResponseSchema = z.object({
  leadSource: crmReferenceItemSchema,
});

export const crmEventLinesResponseSchema = z.object({
  eventLines: z.array(crmReferenceItemSchema),
});

export const crmEventLineResponseSchema = z.object({
  eventLine: crmReferenceItemSchema,
});

export const crmEventTypesResponseSchema = z.object({
  eventTypes: z.array(crmReferenceItemSchema),
});

export const crmEventTypeResponseSchema = z.object({
  eventType: crmReferenceItemSchema,
});

export const crmLossReasonsResponseSchema = z.object({
  lossReasons: z.array(crmReferenceItemSchema),
});

export const crmLossReasonResponseSchema = z.object({
  lossReason: crmReferenceItemSchema,
});

// ---------------------------------------------------------------------------
// Lead summaries and board
// ---------------------------------------------------------------------------

export const crmPersonSummarySchema = z.object({
  id: z.uuid(),
  displayName: z.string().min(1),
  isPf: z.boolean(),
  isPj: z.boolean(),
  cpf: z.string().nullable(),
  cnpj: z.string().nullable(),
  email: z.string().nullable(),
  phones: z.array(personPhoneSchema),
});

export const crmUserSummarySchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
});

export const crmVenueSummarySchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  cityName: z.string().nullable(),
  stateUf: z.string().nullable(),
});

export const crmStageRefSchema = z.object({
  id: z.uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
  color: z.string().min(1),
  sortOrder: z.number().int(),
  stageKind: crmStageKindSchema,
});

const optionalBooleanQuery = z
  .enum(['true', 'false'])
  .optional()
  .transform((value) => value === 'true');

export const crmBoardQuerySchema = z
  .object({
    q: z
      .string()
      .trim()
      .max(200)
      .optional()
      .transform((value) => (value ? value : undefined)),
    ownerUserId: z.uuid().optional(),
    scope: z.enum(['ALL', 'MINE', 'COLLAB']).default('ALL'),
    leadSourceId: z.uuid().optional(),
    eventTypeId: z.uuid().optional(),
    stageId: z.uuid().optional(),
    includeLost: optionalBooleanQuery,
    includeWon: optionalBooleanQuery,
    overdueTasksOnly: optionalBooleanQuery,
    limit: z.coerce.number().int().min(1).max(50).default(10),
    offset: z.coerce.number().int().min(0).default(0),
  });

export const crmActiveContractSchema = z.object({
  id: z.uuid(),
  contractNumber: z.string().min(1),
  status: contractStatusSchema,
  canView: z.boolean(),
  currentVersionId: z.uuid().nullable(),
  currentVersionNumber: z.number().int().positive().nullable(),
  latestVersionId: z.uuid().nullable(),
  latestVersionNumber: z.number().int().positive().nullable(),
  hasOpenDraft: z.boolean(),
  approvedForSignatureAt: z.iso.datetime().nullable(),
  hasSignedPdf: z.boolean(),
  signedAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime(),
});

export const crmLinkedEventSchema = z.object({
  id: z.uuid(),
  eventNumber: z.number().int().positive(),
  eventCode: z.string().min(1),
  status: z.enum(['PLANEJAMENTO', 'CONFIRMADO', 'EM_EXECUCAO', 'FINALIZADO', 'CANCELADO']),
});

export const crmBoardCardSchema = z.object({
  id: z.uuid(),
  leadNumber: z.number().int().positive(),
  leadCode: z.string().min(1),
  stageId: z.uuid(),
  eventName: z.string().min(1),
  eventComplexityId: z.uuid().nullable(),
  eventComplexityName: z.string().min(1).nullable(),
  client: crmPersonSummarySchema.nullable(),
  tempClientName: z.string().nullable(),
  tempClientPhone: z.string().nullable(),
  tempClientEmail: z.string().nullable(),
  clientBudgetCents: z.number().int().nullable(),
  agency: crmPersonSummarySchema.nullable(),
  clientPendingViaAgency: z.boolean(),
  expectedEventAt: z.iso.datetime().nullable(),
  estimatedValueCents: z.number().int().nullable(),
  latestBudgetAmountCents: z.number().int().nullable(),
  owner: crmUserSummarySchema.nullable(),
  collaborators: z.array(crmUserSummarySchema),
  canEdit: z.boolean(),
  taskStatus: crmBoardTaskStatusSchema,
  taskDueAt: z.iso.datetime().nullable(),
  pendingChecklistItems: z.number().int().min(0),
  activeContract: crmActiveContractSchema.nullable(),
  linkedEvent: crmLinkedEventSchema.nullable(),
  ...eventLifecycleFieldsShape,
  isLockedWon: z.boolean(),
  isLockedForEditing: z.boolean(),
  canMarkAsWon: z.boolean(),
  isLost: z.boolean(),
  wonAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime(),
});

export const crmBoardStageColumnSchema = z.object({
  stage: crmStageSchema,
  stageId: z.uuid(),
  totalCount: z.number().int().nonnegative(),
  totalValue: z.number().int().nonnegative(),
  hasMore: z.boolean(),
  items: z.array(crmBoardCardSchema),
});

export const crmBoardResponseSchema = z.object({
  stages: z.array(crmStageSchema),
  columns: z.array(crmBoardStageColumnSchema),
  cards: z.array(crmBoardCardSchema),
  owners: z.array(crmUserSummarySchema),
});

export const crmOptionsResponseSchema = z.object({
  stages: z.array(crmStageSchema),
  leadSources: z.array(crmReferenceItemSchema),
  eventLines: z.array(crmReferenceItemSchema),
  eventTypes: z.array(crmReferenceItemSchema),
  eventComplexities: z.array(crmEventComplexitySchema),
  lossReasons: z.array(crmReferenceItemSchema),
  owners: z.array(crmUserSummarySchema),
});

// ---------------------------------------------------------------------------
// Lead detail
// ---------------------------------------------------------------------------

export const crmLeadDocumentSchema = z.object({
  id: z.uuid(),
  leadId: z.uuid(),
  kind: crmDocumentKindSchema,
  versionNumber: z.number().int().positive(),
  amountCents: z.number().int().nullable(),
  isApproved: z.boolean(),
  notes: z.string().nullable(),
  originalFilename: z.string().min(1),
  mimeType: z.string().min(1),
  fileSizeBytes: z.number().int().min(0),
  uploadedBy: z.uuid().nullable(),
  uploadedByName: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export const crmLeadActivitySchema = z.object({
  id: z.uuid(),
  leadId: z.uuid(),
  seq: z.number().int().positive(),
  activityType: crmActivityTypeSchema,
  stageId: z.uuid().nullable(),
  stageName: z.string().nullable(),
  title: z.string().min(1),
  description: z.string().nullable(),
  dueAt: z.iso.datetime().nullable(),
  completedAt: z.iso.datetime().nullable(),
  completedBy: z.uuid().nullable(),
  completedByName: z.string().nullable(),
  completionNotes: z.string().nullable(),
  requireObservation: z.boolean(),
  createdBy: z.uuid().nullable(),
  createdByName: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const crmContractReadinessItemSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  satisfied: z.boolean(),
  category: z.enum(['CLIENT', 'EVENT']),
});

export const crmContractReadinessSchema = z.object({
  isReady: z.boolean(),
  partyType: crmContractPartyTypeSchema.nullable(),
  requiresPartyChoice: z.boolean(),
  items: z.array(crmContractReadinessItemSchema),
});

export const crmProductionPersonTypeSchema = z.enum(['PF', 'PJ']);

export const crmProductionFieldsShape = {
  video: z.string().max(5_000),
  pisoLightWay: z.string().max(5_000),
  pixelLine: z.string().max(5_000),
  djPersonId: z.uuid().nullable(),
  djName: z.string().max(2_000),
  djPersonType: crmProductionPersonTypeSchema.nullable(),
  vjPersonId: z.uuid().nullable(),
  vjName: z.string().max(2_000),
  vjPersonType: crmProductionPersonTypeSchema.nullable(),
  bandPersonId: z.uuid().nullable(),
  bandName: z.string().max(2_000),
  bandPersonType: crmProductionPersonTypeSchema.nullable(),
};

export const crmProductionFieldsSchema = z.object(crmProductionFieldsShape);

export const crmProductionFieldsInputShape = {
  video: z.string().max(5_000).nullable().optional(),
  pisoLightWay: z.string().max(5_000).nullable().optional(),
  pixelLine: z.string().max(5_000).nullable().optional(),
  djPersonId: z.uuid().nullable().optional(),
  djName: z.string().max(2_000).nullable().optional(),
  vjPersonId: z.uuid().nullable().optional(),
  vjName: z.string().max(2_000).nullable().optional(),
  bandPersonId: z.uuid().nullable().optional(),
  bandName: z.string().max(2_000).nullable().optional(),
};

export const crmPersonSuggestionSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  secondaryName: z.string().nullable().optional(),
  personType: crmProductionPersonTypeSchema,
  documentMasked: z.string().nullable().optional(),
});

export const crmPeopleSuggestionsQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  q: z.string().trim().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(20).default(15),
});

export const crmPeopleSuggestionsResponseSchema = z.object({
  items: z.array(crmPersonSuggestionSchema),
  suggestions: z.array(crmPersonSuggestionSchema),
});

export const crmLeadSchema = z.object({
  ...crmProductionFieldsShape,
  id: z.uuid(),
  leadNumber: z.number().int().positive(),
  leadCode: z.string().min(1),
  stage: crmStageRefSchema,
  previousStageId: z.uuid().nullable(),
  owner: crmUserSummarySchema.nullable(),
  eventName: z.string().min(1),
  leadSource: crmReferenceItemSchema.nullable(),
  eventType: crmReferenceItemSchema.nullable(),
  eventComplexityId: z.uuid().nullable(),
  eventComplexity: crmEventComplexitySchema.nullable(),
  agency: crmPersonSummarySchema.nullable(),
  client: crmPersonSummarySchema.nullable(),
  clientPendingViaAgency: z.boolean(),
  tempClientName: z.string().nullable(),
  tempClientPhone: z.string().nullable(),
  tempClientEmail: z.string().nullable(),
  clientBudgetCents: z.number().int().nullable(),
  contractPartyType: crmContractPartyTypeSchema.nullable(),
  venue: crmVenueSummarySchema.nullable(),
  expectedEventAt: z.iso.datetime().nullable(),
  eventDurationMinutes: z.number().int().nullable(),
  estimatedValueCents: z.number().int().nullable(),
  notes: z.string().nullable(),
  wonAt: z.iso.datetime().nullable(),
  lostAt: z.iso.datetime().nullable(),
  lossReason: crmReferenceItemSchema.nullable(),
  lossNotes: z.string().nullable(),
  createdBy: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  eventLines: z.array(crmReferenceItemSchema),
  collaborators: z.array(crmUserSummarySchema),
  canEdit: z.boolean(),
  documents: z.object({
    budgets: z.array(crmLeadDocumentSchema),
    projects: z.array(crmLeadDocumentSchema),
  }),
  activities: z.array(crmLeadActivitySchema),
  contractReadiness: crmContractReadinessSchema,
  activeContract: crmActiveContractSchema.nullable(),
  linkedEvent: crmLinkedEventSchema.nullable(),
  ...eventLifecycleFieldsShape,
  isLockedWon: z.boolean(),
  isLockedForEditing: z.boolean(),
  canMarkAsWon: z.boolean(),
});

export const crmLeadCreateRequestSchema = z
  .object({
    ...crmProductionFieldsInputShape,
    stageId: z.uuid().optional(),
    ownerUserId: z.uuid().nullable().default(null),
    eventName: z.string().trim().min(2, 'Informe o nome do evento.').max(200),
    leadSourceId: z.uuid().nullable().default(null),
    eventTypeId: z.uuid('Informe o tipo do evento.'),
    eventComplexityId: z.uuid().nullable().default(null),
    agencyPersonId: z.uuid().nullable().default(null),
    clientPersonId: z.uuid().nullable().default(null),
    clientPendingViaAgency: z.boolean().default(false),
    tempClientName: nullableText(200).default(null),
    tempClientPhone: nullableText(30).default(null),
    tempClientEmail: nullableText(320).default(null),
    clientBudgetCents: z.number().int().min(0).nullable().default(null),
    contractPartyType: crmContractPartyTypeSchema.nullable().default(null),
    venueId: z.uuid().nullable().default(null),
    expectedEventAt: z.iso.datetime().nullable().default(null),
    eventDurationMinutes: z.number().int().positive().nullable().default(null),
    notes: nullableText(5_000).default(null),
    collaboratorUserIds: z
      .array(z.uuid())
      .default([])
      .transform((ids) => [...new Set(ids)]),
    eventLineIds: z
      .array(z.uuid())
      .max(1, SINGLE_EVENT_LINE_MESSAGE)
      .default([])
      .transform((ids) => [...new Set(ids)]),
  })
  .superRefine((value, context) => {
    if (value.clientPendingViaAgency && !value.agencyPersonId) {
      context.addIssue({
        code: 'custom',
        path: ['agencyPersonId'],
        message: 'Informe a assessoria quando o lead não possuir dados do cliente.',
      });
    }

    if (!value.clientPendingViaAgency && !value.clientPersonId) {
      if (!value.tempClientName || (!value.tempClientPhone && !value.tempClientEmail)) {
        context.addIssue({
          code: 'custom',
          path: ['clientPersonId'],
          message:
            'Vincule um cliente cadastrado ou informe nome temporário e telefone/e-mail do cliente.',
        });
      }
    }
  });

export const crmLeadUpdateRequestSchema = z
  .object({
    ...crmProductionFieldsInputShape,
    ownerUserId: z.uuid().nullable().optional(),
    eventName: z.string().trim().min(2, 'Informe o nome do evento.').max(200).optional(),
    leadSourceId: z.uuid().nullable().optional(),
    eventTypeId: z.uuid().optional(),
    eventComplexityId: z.uuid().nullable().optional(),
    agencyPersonId: z.uuid().nullable().optional(),
    clientPersonId: z.uuid().nullable().optional(),
    clientPendingViaAgency: z.boolean().optional(),
    tempClientName: nullableText(200).optional(),
    tempClientPhone: nullableText(30).optional(),
    tempClientEmail: nullableText(320).optional(),
    clientBudgetCents: z.number().int().min(0).nullable().optional(),
    contractPartyType: crmContractPartyTypeSchema.nullable().optional(),
    venueId: z.uuid().nullable().optional(),
    expectedEventAt: z.iso.datetime().nullable().optional(),
    eventDurationMinutes: z.number().int().positive().nullable().optional(),
    notes: nullableText(5_000).optional(),
    collaboratorUserIds: z
      .array(z.uuid())
      .transform((ids) => [...new Set(ids)])
      .optional(),
    eventLineIds: z
      .array(z.uuid())
      .max(1, SINGLE_EVENT_LINE_MESSAGE)
      .transform((ids) => [...new Set(ids)])
      .optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const crmMoveStageRequestSchema = z.object({
  stageId: z.uuid(),
});

export const crmLoseLeadRequestSchema = z.object({
  lossReasonId: z.uuid().nullable().default(null),
  lossNotes: nullableText(5_000).default(null),
});

export const crmActivityCreateRequestSchema = z
  .object({
    activityType: z.enum(['USER_TASK', 'NOTE']),
    title: z.string().trim().min(2, 'Informe o título.').max(200),
    description: nullableText(5_000).default(null),
    dueAt: z.iso.datetime().nullable().default(null),
  })
  .superRefine((value, context) => {
    if (value.activityType === 'USER_TASK' && !value.dueAt) {
      context.addIssue({
        code: 'custom',
        path: ['dueAt'],
        message: 'Informe o prazo do follow-up.',
      });
    }

    if (value.activityType === 'NOTE' && value.dueAt) {
      context.addIssue({
        code: 'custom',
        path: ['dueAt'],
        message: 'Anotações não possuem prazo.',
      });
    }
  });

export const crmActivityCompleteRequestSchema = z.object({
  completionNotes: nullableText(10_000).default(null),
});

export const crmDocumentUploadRequestSchema = z.object({
  kind: crmDocumentKindSchema,
  amountCents: z.number().int().positive().nullable().default(null),
  notes: nullableText(5_000).default(null),
});

export const crmLeadResponseSchema = z.object({
  lead: crmLeadSchema,
});

export const crmLeadWinResponseSchema = crmLeadResponseSchema.extend({
  createdEventId: z.uuid().nullable(),
  eventId: z.uuid().nullable(),
});

export const crmDocumentResponseSchema = z.object({
  document: crmLeadDocumentSchema,
  lead: crmLeadSchema,
});

export const crmDocumentDownloadQuerySchema = z.object({
  download: z
    .enum(['0', '1', 'true', 'false'])
    .transform((value) => value === '1' || value === 'true')
    .optional(),
});

export type CrmStageKind = z.infer<typeof crmStageKindSchema>;
export type CrmAutoAdvanceTrigger = z.infer<typeof crmAutoAdvanceTriggerSchema>;
export type CrmContractPartyType = z.infer<typeof crmContractPartyTypeSchema>;
export type CrmDocumentKind = z.infer<typeof crmDocumentKindSchema>;
export type CrmActivityType = z.infer<typeof crmActivityTypeSchema>;
export type CrmStage = z.infer<typeof crmStageSchema>;
export type CrmReferenceItem = z.infer<typeof crmReferenceItemSchema>;
export type CrmStageCreateRequest = z.infer<typeof crmStageCreateRequestSchema>;
export type CrmStageUpdateRequest = z.infer<typeof crmStageUpdateRequestSchema>;
export type CrmStageReorderRequest = z.infer<typeof crmStageReorderRequestSchema>;
export type CrmReferenceCreateRequest = z.infer<
  typeof crmReferenceCreateRequestSchema
>;
export type CrmReferenceUpdateRequest = z.infer<
  typeof crmReferenceUpdateRequestSchema
>;
export type CrmEventTypeCreateRequest = z.infer<
  typeof crmEventTypeCreateRequestSchema
>;
export type CrmEventTypeUpdateRequest = z.infer<
  typeof crmEventTypeUpdateRequestSchema
>;
export type CrmEventComplexity = z.infer<typeof crmEventComplexitySchema>;
export type CrmEventComplexityCreateRequest = z.infer<
  typeof crmEventComplexityCreateRequestSchema
>;
export type CrmEventComplexityUpdateRequest = z.infer<
  typeof crmEventComplexityUpdateRequestSchema
>;
export type CrmStageRef = z.infer<typeof crmStageRefSchema>;
export type CrmPersonSummary = z.infer<typeof crmPersonSummarySchema>;
export type CrmUserSummary = z.infer<typeof crmUserSummarySchema>;
export type CrmVenueSummary = z.infer<typeof crmVenueSummarySchema>;
export type CrmBoardQuery = z.infer<typeof crmBoardQuerySchema>;
export type CrmActiveContract = z.infer<typeof crmActiveContractSchema>;
export type CrmLinkedEvent = z.infer<typeof crmLinkedEventSchema>;
export type CrmBoardCard = z.infer<typeof crmBoardCardSchema>;
export type CrmBoardStageColumn = z.infer<typeof crmBoardStageColumnSchema>;
export type CrmBoardResponse = z.infer<typeof crmBoardResponseSchema>;
export type CrmOptionsResponse = z.infer<typeof crmOptionsResponseSchema>;
export type CrmLeadDocument = z.infer<typeof crmLeadDocumentSchema>;
export type CrmLeadActivity = z.infer<typeof crmLeadActivitySchema>;
export type CrmContractReadiness = z.infer<typeof crmContractReadinessSchema>;
export type CrmContractReadinessItem = z.infer<
  typeof crmContractReadinessItemSchema
>;
export type CrmProductionFields = z.infer<typeof crmProductionFieldsSchema>;
export type CrmPersonSuggestion = z.infer<typeof crmPersonSuggestionSchema>;
export type CrmPeopleSuggestionsResponse = z.infer<
  typeof crmPeopleSuggestionsResponseSchema
>;
export type CrmLead = z.infer<typeof crmLeadSchema>;
export type CrmLeadWinResponse = z.infer<typeof crmLeadWinResponseSchema>;
export type CrmLeadCreateRequest = z.infer<typeof crmLeadCreateRequestSchema>;
export type CrmLeadUpdateRequest = z.infer<typeof crmLeadUpdateRequestSchema>;

export function getCrmAutoAdvanceHint(
  trigger: CrmAutoAdvanceTrigger,
): string | null {
  switch (trigger) {
    case 'ON_OWNER_ASSIGNED':
      return 'Atribua um produtor responsável para avançar automaticamente.';
    case 'ON_BUDGET_UPLOAD':
      return 'Anexe o primeiro orçamento para avançar automaticamente.';
    case 'ON_BUDGET_APPROVED':
      return 'Aprove um orçamento para avançar automaticamente.';
    case 'ON_SIGNED_CONTRACT_UPLOAD':
      return 'Envie o PDF assinado após a aprovação para avançar automaticamente.';
    default:
      return null;
  }
}

export type CrmMoveStageRequest = z.infer<typeof crmMoveStageRequestSchema>;
export type CrmLoseLeadRequest = z.infer<typeof crmLoseLeadRequestSchema>;
export type CrmActivityCreateRequest = z.infer<
  typeof crmActivityCreateRequestSchema
>;
export type CrmActivityCompleteRequest = z.infer<
  typeof crmActivityCompleteRequestSchema
>;
