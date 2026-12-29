import { z } from 'zod';
import { contractStatusSchema } from './contracts.js';
import {
  crmProductionFieldsInputShape,
  crmProductionFieldsShape,
  crmReferenceItemSchema,
  crmUserSummarySchema,
  SINGLE_EVENT_LINE_MESSAGE,
} from './crm.js';
import {
  equipmentStatusFilterSchema,
  equipmentStatusSchema,
  eventStatusSummarySchema,
  fieldStatusSchema,
} from './equipment-status.js';
import { eventLifecycleFieldsShape } from './event-lifecycle.js';

export const eventStatusSchema = z.enum([
  'PLANEJAMENTO',
  'CONFIRMADO',
  'EM_EXECUCAO',
  'FINALIZADO',
  'CANCELADO',
]);

export const eventStatusFilterSchema = z.enum([
  'ALL',
  'PLANEJAMENTO',
  'CONFIRMADO',
  'EM_EXECUCAO',
  'FINALIZADO',
  'CANCELADO',
]);

export const eventContractStatusFilterSchema = z.enum([
  'ALL',
  'PENDING',
  'DRAFT',
  'ACTIVE',
  'SIGNED',
]);

export const eventLogisticsWindowFilterSchema = z.enum([
  'ALL',
  'PENDING',
  'DEFINED',
]);

export const eventScopeSchema = z.enum(['ALL', 'MINE', 'COLLAB']);

const optionalQueryText = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((value) => (value ? value : undefined));

const optionalDateTime = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined))
  .refine((value) => value === undefined || !Number.isNaN(Date.parse(value)), {
    message: 'Data inválida.',
  });

export const eventListQuerySchema = z.object({
  q: optionalQueryText,
  scope: eventScopeSchema.default('ALL'),
  ownerUserId: z.uuid().optional(),
  status: eventStatusFilterSchema.default('ALL'),
  equipmentStatus: equipmentStatusFilterSchema.default('ALL'),
  contractStatus: eventContractStatusFilterSchema.default('ALL'),
  logisticsWindow: eventLogisticsWindowFilterSchema.default('ALL'),
  dateFrom: optionalDateTime,
  dateTo: optionalDateTime,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const eventContractSummarySchema = z.object({
  id: z.uuid(),
  contractNumber: z.string().min(1),
  status: contractStatusSchema,
  hasSignedPdf: z.boolean(),
  canView: z.boolean(),
  approvedForSignatureAt: z.iso.datetime().nullable(),
  signedAt: z.iso.datetime().nullable(),
});

export const eventListItemSchema = z.object({
  id: z.uuid(),
  eventNumber: z.number().int().positive(),
  eventCode: z.string().min(1),
  leadId: z.uuid(),
  leadCode: z.string().min(1),
  name: z.string().min(1),
  status: eventStatusSchema,
  equipmentStatus: equipmentStatusSchema,
  fieldStatus: fieldStatusSchema.nullable(),
  statusSummary: eventStatusSummarySchema,
  ...eventLifecycleFieldsShape,
  eventStartAt: z.iso.datetime(),
  eventEndAt: z.iso.datetime(),
  logisticsDepartureAt: z.iso.datetime().nullable(),
  logisticsReturnAt: z.iso.datetime().nullable(),
  isTravel: z.boolean(),
  clientDisplayName: z.string().min(1),
  clientPartyType: z.enum(['PF', 'PJ']).nullable(),
  venueName: z.string().min(1),
  venueCityUf: z.string().nullable(),
  owner: crmUserSummarySchema,
  collaborators: z.array(crmUserSummarySchema),
  eventTypeName: z.string().min(1),
  eventComplexityName: z.string().min(1).nullable(),
  eventLines: z.array(
    z.object({
      id: z.uuid(),
      name: z.string().min(1),
    }),
  ),
  contractSummary: eventContractSummarySchema.nullable(),
  hasTeam: z.boolean(),
  coordinatorName: z.string().nullable(),
  teamDaysCount: z.number().int().nonnegative(),
  teamMembersCount: z.number().int().nonnegative(),
  canEdit: z.boolean(),
});

export const eventListResponseSchema = z.object({
  items: z.array(eventListItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  canViewAll: z.boolean(),
  producers: z.array(crmUserSummarySchema),
});

export const eventActivitySchema = z.object({
  id: z.uuid(),
  seq: z.number().int().positive(),
  kind: z.enum(['SYSTEM', 'NOTE', 'STATUS_CHANGE', 'LOGISTICS_WINDOW']),
  title: z.string().min(1),
  body: z.string().nullable(),
  createdBy: z
    .object({
      id: z.uuid(),
      name: z.string().min(1),
    })
    .nullable(),
  createdAt: z.iso.datetime(),
});

export const eventProjectDocumentSchema = z.object({
  id: z.uuid(),
  versionNumber: z.number().int().positive(),
  originalFilename: z.string().min(1),
  notes: z.string().nullable(),
  isApproved: z.boolean(),
  createdAt: z.iso.datetime(),
});

export const eventAddressSchema = z.object({
  zipCode: z.string().nullable(),
  street: z.string().min(1),
  number: z.string().nullable(),
  complement: z.string().nullable(),
  neighborhood: z.string().min(1),
  cityName: z.string().min(1),
  stateUf: z.string().min(1),
  googleMapsUrl: z.string().nullable(),
});

export const eventDetailSchema = z.object({
  ...crmProductionFieldsShape,
  id: z.uuid(),
  eventNumber: z.number().int().positive(),
  eventCode: z.string().min(1),
  leadId: z.uuid(),
  name: z.string().min(1),
  status: eventStatusSchema,
  equipmentStatus: equipmentStatusSchema,
  fieldStatus: fieldStatusSchema.nullable(),
  statusSummary: eventStatusSummarySchema,
  ...eventLifecycleFieldsShape,
  eventStartAt: z.iso.datetime(),
  eventEndAt: z.iso.datetime(),
  eventDurationMinutes: z.number().int().positive(),
  leadSource: crmReferenceItemSchema.nullable(),
  clientBudgetCents: z.number().int().nonnegative().nullable(),
  estimatedValueCents: z.number().int().nonnegative().nullable(),
  contractPartyType: z.enum(['PF', 'PJ']).nullable(),
  dateChangedAt: z.iso.datetime().nullable(),
  isDateRecentlyChanged: z.boolean(),
  contractSigned: z.boolean(),
  coordinator: crmUserSummarySchema.nullable(),
  logisticsDepartureAt: z.iso.datetime().nullable(),
  logisticsReturnAt: z.iso.datetime().nullable(),
  isTravel: z.boolean(),
  logisticsWindowUpdatedBy: z
    .object({
      id: z.uuid(),
      name: z.string().min(1),
    })
    .nullable(),
  logisticsWindowUpdatedAt: z.iso.datetime().nullable(),
  logisticsListStatus: z.enum(['RASCUNHO', 'ENVIADA']),
  logisticsListSentAt: z.iso.datetime().nullable(),
  logisticsListSentBy: z
    .object({
      id: z.uuid(),
      name: z.string().min(1),
    })
    .nullable(),
  logisticsListUpdatedAt: z.iso.datetime().nullable(),
  operationalNotes: z.string().nullable(),
  cancellationReason: z.string().nullable(),
  canceledAt: z.iso.datetime().nullable(),
  finishedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  client: z.object({
    id: z.uuid(),
    displayName: z.string().min(1),
    partyType: z.enum(['PF', 'PJ']).nullable(),
    email: z.string().nullable(),
    phones: z.array(z.string()),
  }),
  agency: z
    .object({
      id: z.uuid(),
      displayName: z.string().min(1),
    })
    .nullable(),
  venue: z.object({
    id: z.uuid(),
    name: z.string().min(1),
    isTravel: z.boolean(),
    address: eventAddressSchema,
  }),
  owner: crmUserSummarySchema,
  collaborators: z.array(crmUserSummarySchema),
  eventType: z.object({ id: z.uuid(), name: z.string().min(1) }),
  eventComplexity: z
    .object({ id: z.uuid(), name: z.string().min(1) })
    .nullable(),
  eventLines: z.array(
    z.object({
      id: z.uuid(),
      name: z.string().min(1),
    }),
  ),
  leadSummary: z.object({
    id: z.uuid(),
    leadCode: z.string().min(1),
    wonAt: z.iso.datetime().nullable(),
    approvedBudgetValueCents: z.number().int().nonnegative().nullable(),
  }),
  contractSummary: eventContractSummarySchema.nullable(),
  projectDocuments: z.array(eventProjectDocumentSchema),
  allowedNextStatuses: z.array(eventStatusSchema),
  activities: z.array(eventActivitySchema),
  canEdit: z.boolean(),
});

export const eventResponseSchema = z.object({ event: eventDetailSchema });

export const eventUpdateRequestSchema = z
  .object({
    ...crmProductionFieldsInputShape,
    name: z.string().trim().min(2).max(200).optional(),
    eventStartAt: z.iso.datetime().optional(),
    eventEndAt: z.iso.datetime().optional(),
    eventDurationMinutes: z.number().int().positive().max(43_200).optional(),
    leadSourceId: z.uuid().nullable().optional(),
    clientBudgetCents: z.number().int().nonnegative().nullable().optional(),
    contractPartyType: z.enum(['PF', 'PJ']).nullable().optional(),
    clientPersonId: z.uuid().optional(),
    agencyPersonId: z.uuid().nullable().optional(),
    venueId: z.uuid().optional(),
    isTravel: z.boolean().optional(),
    eventTypeId: z.uuid().optional(),
    eventComplexityId: z.uuid().nullable().optional(),
    coordinatorUserId: z.uuid().nullable().optional(),
    eventLineIds: z
      .array(z.uuid())
      .max(1, SINGLE_EVENT_LINE_MESSAGE)
      .transform((ids) => [...new Set(ids)])
      .optional(),
    ownerUserId: z.uuid().optional(),
    collaboratorUserIds: z
      .array(z.uuid())
      .transform((ids) => [...new Set(ids)])
      .optional(),
    operationalNotes: z
      .union([z.string().max(5_000), z.null()])
      .transform((value) => {
        if (value === null) return null;
        const trimmed = value.trim();
        return trimmed ? trimmed : null;
      })
      .optional(),
    fieldStatus: fieldStatusSchema.nullable().optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const eventLogisticsWindowRequestSchema = z
  .object({
    logisticsDepartureAt: z.iso.datetime().nullable(),
    logisticsReturnAt: z.iso.datetime().nullable(),
  })
  .superRefine((value, context) => {
    if (
      (value.logisticsDepartureAt === null) !==
      (value.logisticsReturnAt === null)
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Informe saída e retorno juntos, ou limpe os dois campos.',
        path: ['logisticsDepartureAt'],
      });
      return;
    }

    if (
      value.logisticsDepartureAt &&
      value.logisticsReturnAt &&
      new Date(value.logisticsReturnAt) <= new Date(value.logisticsDepartureAt)
    ) {
      context.addIssue({
        code: 'custom',
        message: 'O retorno ao armazém deve ser posterior à saída.',
        path: ['logisticsReturnAt'],
      });
    }
  });

export const eventStatusChangeRequestSchema = z.object({
  status: eventStatusSchema,
  reason: z
    .union([z.string().max(2_000), z.null()])
    .transform((value) => {
      if (value === null) return null;
      const trimmed = value.trim();
      return trimmed ? trimmed : null;
    })
    .optional(),
});

export const eventActivityCreateRequestSchema = z.object({
  body: z.string().trim().min(2, 'Escreva a anotação operacional.').max(5_000),
});

export const eventTravelUpdateRequestSchema = z.object({
  isTravel: z.boolean(),
  syncVenue: z.boolean().optional(),
});

export const eventTravelUpdateResponseSchema = z.object({
  success: z.literal(true),
  event: z.object({
    id: z.uuid(),
    name: z.string().min(1),
    isTravel: z.boolean(),
  }),
  venue: z
    .object({
      id: z.uuid(),
      name: z.string().min(1),
      isTravel: z.boolean(),
    })
    .nullable(),
});

export type EventStatus = z.infer<typeof eventStatusSchema>;
export type EventStatusFilter = z.infer<typeof eventStatusFilterSchema>;
export type EventContractStatusFilter = z.infer<
  typeof eventContractStatusFilterSchema
>;
export type EventLogisticsWindowFilter = z.infer<
  typeof eventLogisticsWindowFilterSchema
>;
export type EventScope = z.infer<typeof eventScopeSchema>;
export type EventListQuery = z.infer<typeof eventListQuerySchema>;
export type EventContractSummary = z.infer<typeof eventContractSummarySchema>;
export type EventListItem = z.infer<typeof eventListItemSchema>;
export type EventListResponse = z.infer<typeof eventListResponseSchema>;
export type EventActivity = z.infer<typeof eventActivitySchema>;
export type EventProjectDocument = z.infer<typeof eventProjectDocumentSchema>;
export type EventDetail = z.infer<typeof eventDetailSchema>;
export type EventResponse = z.infer<typeof eventResponseSchema>;
export type EventUpdateRequest = z.infer<typeof eventUpdateRequestSchema>;
export type EventLogisticsWindowRequest = z.infer<
  typeof eventLogisticsWindowRequestSchema
>;
export type EventStatusChangeRequest = z.infer<
  typeof eventStatusChangeRequestSchema
>;
export type EventActivityCreateRequest = z.infer<
  typeof eventActivityCreateRequestSchema
>;
export type EventTravelUpdateRequest = z.infer<
  typeof eventTravelUpdateRequestSchema
>;
export type EventTravelUpdateResponse = z.infer<
  typeof eventTravelUpdateResponseSchema
>;
