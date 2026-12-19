import { z } from 'zod';
import { contractStatusSchema } from './contracts.js';
import { crmStageKindSchema } from './crm.js';

export const dashboardPeriodSchema = z.enum([
  '7D',
  '30D',
  '90D',
  'THIS_MONTH',
  'THIS_YEAR',
  'ALL',
  'CUSTOM',
]);

export const dashboardScopeSchema = z.enum(['ALL', 'MINE', 'COLLAB']);

const dashboardDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use uma data no formato YYYY-MM-DD.')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
  }, 'Data inválida.');

export const crmDashboardQuerySchema = z
  .object({
    period: dashboardPeriodSchema.default('30D'),
    dateFrom: dashboardDateSchema.optional(),
    dateTo: dashboardDateSchema.optional(),
    scope: dashboardScopeSchema.default('ALL'),
    ownerUserId: z.uuid().optional(),
    sourceId: z.uuid().optional(),
    eventTypeId: z.uuid().optional(),
    eventLineId: z.uuid().optional(),
  })
  .refine(
    (value) =>
      !value.dateFrom ||
      !value.dateTo ||
      value.dateFrom <= value.dateTo,
    {
      message: 'A data inicial deve ser anterior ou igual à data final.',
      path: ['dateFrom'],
    },
  );

export const dashboardReferenceSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
});

export const crmDashboardMetaSchema = z.object({
  period: dashboardPeriodSchema,
  dateFrom: z.string().min(1),
  dateTo: z.string().min(1),
  canViewAll: z.boolean(),
  producers: z.array(dashboardReferenceSchema),
  sources: z.array(dashboardReferenceSchema),
  eventTypes: z.array(dashboardReferenceSchema),
  eventLines: z.array(dashboardReferenceSchema),
});

export const crmDashboardKpisSchema = z.object({
  activeLeadsCount: z.number().int().nonnegative(),
  activePipelineCents: z.number().int().nonnegative(),
  newLeadsInPeriodCount: z.number().int().nonnegative(),
  wonInPeriodCount: z.number().int().nonnegative(),
  wonRevenueCents: z.number().int().nonnegative(),
  averageTicketCents: z.number().int().nonnegative(),
  lostInPeriodCount: z.number().int().nonnegative(),
  conversionRatePct: z.number().nullable(),
  averageClosingDays: z.number().nullable(),
  overdueTasksCount: z.number().int().nonnegative(),
  dueSoonTasksCount: z.number().int().nonnegative(),
  triageUnassignedCount: z.number().int().nonnegative(),
});

export const crmDashboardFunnelItemSchema = z.object({
  stageId: z.uuid(),
  name: z.string().min(1),
  slug: z.string().min(1),
  stageKind: crmStageKindSchema,
  color: z.string().min(1),
  count: z.number().int().nonnegative(),
  totalValueCents: z.number().int().nonnegative(),
  sharePct: z.number(),
});

export const crmDashboardTimelineItemSchema = z.object({
  bucket: z.string().min(1),
  label: z.string().min(1),
  createdCount: z.number().int().nonnegative(),
  wonCount: z.number().int().nonnegative(),
  lostCount: z.number().int().nonnegative(),
  wonRevenueCents: z.number().int().nonnegative(),
});

export const crmDashboardSourceItemSchema = z.object({
  sourceId: z.uuid(),
  name: z.string().min(1),
  totalLeads: z.number().int().nonnegative(),
  activeLeads: z.number().int().nonnegative(),
  wonLeads: z.number().int().nonnegative(),
  lostLeads: z.number().int().nonnegative(),
  conversionRatePct: z.number(),
  pipelineCents: z.number().int().nonnegative(),
  wonRevenueCents: z.number().int().nonnegative(),
});

export const crmDashboardEventTypeItemSchema = z.object({
  eventTypeId: z.uuid(),
  name: z.string().min(1),
  totalLeads: z.number().int().nonnegative(),
  activeLeads: z.number().int().nonnegative(),
  wonLeads: z.number().int().nonnegative(),
  lostLeads: z.number().int().nonnegative(),
  conversionRatePct: z.number(),
  pipelineCents: z.number().int().nonnegative(),
  wonRevenueCents: z.number().int().nonnegative(),
});

export const crmDashboardEventLineItemSchema = z.object({
  eventLineId: z.uuid(),
  name: z.string().min(1),
  totalLeads: z.number().int().nonnegative(),
  activeLeads: z.number().int().nonnegative(),
  wonLeads: z.number().int().nonnegative(),
  wonRevenueCents: z.number().int().nonnegative(),
});

export const crmDashboardLossReasonItemSchema = z.object({
  lossReasonId: z.uuid(),
  name: z.string().min(1),
  count: z.number().int().nonnegative(),
  sharePct: z.number(),
  lostValueCents: z.number().int().nonnegative(),
});

export const crmDashboardProducerItemSchema = z.object({
  userId: z.uuid(),
  name: z.string().min(1),
  activeLeads: z.number().int().nonnegative(),
  wonLeads: z.number().int().nonnegative(),
  lostLeads: z.number().int().nonnegative(),
  conversionRatePct: z.number(),
  pipelineCents: z.number().int().nonnegative(),
  wonRevenueCents: z.number().int().nonnegative(),
  averageTicketCents: z.number().int().nonnegative(),
  overdueTasks: z.number().int().nonnegative(),
});

export const crmDashboardPriorityLeadSchema = z.object({
  leadId: z.uuid(),
  leadCode: z.string().min(1),
  eventName: z.string().min(1),
  clientDisplayName: z.string().min(1),
  stageName: z.string().min(1),
  stageKind: crmStageKindSchema,
  stageColor: z.string().min(1),
  ownerName: z.string().nullable(),
  valueCents: z.number().int().nonnegative(),
  nextTaskTitle: z.string().nullable(),
  nextTaskDueAt: z.iso.datetime().nullable(),
  taskStatus: z.enum(['OVERDUE', 'DUE_SOON', 'ON_TRACK', 'NONE']),
  daysInStage: z.number().int().nonnegative(),
  expectedEventAt: z.iso.datetime().nullable(),
});

export const crmDashboardLeadRowSchema = z.object({
  leadId: z.uuid(),
  leadCode: z.string().min(1),
  eventName: z.string().min(1),
  clientDisplayName: z.string().min(1),
  isTempClient: z.boolean(),
  stageId: z.uuid(),
  stageName: z.string().min(1),
  stageKind: crmStageKindSchema,
  stageColor: z.string().min(1),
  ownerName: z.string().nullable(),
  collaboratorsCount: z.number().int().nonnegative(),
  sourceName: z.string().nullable(),
  eventTypeName: z.string().nullable(),
  valueCents: z.number().int().nonnegative(),
  expectedEventAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  wonAt: z.iso.datetime().nullable(),
  daysInStage: z.number().int().nonnegative(),
  openTasksCount: z.number().int().nonnegative(),
  overdueTasksCount: z.number().int().nonnegative(),
  activeContractStatus: contractStatusSchema.nullable(),
});

export const crmDashboardResponseSchema = z.object({
  meta: crmDashboardMetaSchema,
  kpis: crmDashboardKpisSchema,
  funnelByStage: z.array(crmDashboardFunnelItemSchema),
  timelineSeries: z.array(crmDashboardTimelineItemSchema),
  bySource: z.array(crmDashboardSourceItemSchema),
  byEventType: z.array(crmDashboardEventTypeItemSchema),
  byEventLine: z.array(crmDashboardEventLineItemSchema),
  byLossReason: z.array(crmDashboardLossReasonItemSchema),
  byProducer: z.array(crmDashboardProducerItemSchema),
  priorityQueue: z.array(crmDashboardPriorityLeadSchema),
  leadsTable: z.array(crmDashboardLeadRowSchema),
});

export const warehouseDashboardKpiSchema = z.object({
  awaitingSeparation: z.number().int().nonnegative(),
  readyForDispatch: z.number().int().nonnegative(),
  eventsInField: z.number().int().nonnegative(),
  withDamage: z.number().int().nonnegative(),
  activeEquipmentCount: z.number().int().nonnegative(),
  totalEquipmentCount: z.number().int().nonnegative(),
  completeCasesCount: z.number().int().nonnegative(),
  totalPhysicalCasesCount: z.number().int().nonnegative(),
  incompleteCasesCount: z.number().int().nonnegative(),
  maintenanceOrDamagedCount: z.number().int().nonnegative(),
  damagedEquipmentCount: z.number().int().nonnegative(),
  damagedCasesCount: z.number().int().nonnegative(),
});

export const warehouseDashboardResponseSchema = z.object({
  warehouse: warehouseDashboardKpiSchema,
});

export const dashboardOverviewResponseSchema = z.object({
  crm: crmDashboardResponseSchema.nullable(),
  warehouse: warehouseDashboardKpiSchema.nullable(),
});

export type DashboardPeriod = z.infer<typeof dashboardPeriodSchema>;
export type DashboardScope = z.infer<typeof dashboardScopeSchema>;
export type CrmDashboardQuery = z.infer<typeof crmDashboardQuerySchema>;
export type DashboardReference = z.infer<typeof dashboardReferenceSchema>;
export type CrmDashboardMeta = z.infer<typeof crmDashboardMetaSchema>;
export type CrmDashboardKpis = z.infer<typeof crmDashboardKpisSchema>;
export type CrmDashboardFunnelItem = z.infer<typeof crmDashboardFunnelItemSchema>;
export type CrmDashboardTimelineItem = z.infer<typeof crmDashboardTimelineItemSchema>;
export type CrmDashboardSourceItem = z.infer<typeof crmDashboardSourceItemSchema>;
export type CrmDashboardEventTypeItem = z.infer<
  typeof crmDashboardEventTypeItemSchema
>;
export type CrmDashboardEventLineItem = z.infer<
  typeof crmDashboardEventLineItemSchema
>;
export type CrmDashboardLossReasonItem = z.infer<
  typeof crmDashboardLossReasonItemSchema
>;
export type CrmDashboardProducerItem = z.infer<
  typeof crmDashboardProducerItemSchema
>;
export type CrmDashboardPriorityLead = z.infer<
  typeof crmDashboardPriorityLeadSchema
>;
export type CrmDashboardLeadRow = z.infer<typeof crmDashboardLeadRowSchema>;
export type CrmDashboardResponse = z.infer<typeof crmDashboardResponseSchema>;
export type WarehouseDashboardKpi = z.infer<typeof warehouseDashboardKpiSchema>;
export type WarehouseDashboardResponse = z.infer<
  typeof warehouseDashboardResponseSchema
>;
export type DashboardOverviewResponse = z.infer<
  typeof dashboardOverviewResponseSchema
>;
