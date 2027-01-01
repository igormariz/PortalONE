import { z } from 'zod';

export const maintenanceOrderStatusSchema = z.enum([
  'OPEN',
  'IN_PROGRESS',
  'RESOLVED',
  'DISCARDED',
]);
export type MaintenanceOrderStatus = z.infer<
  typeof maintenanceOrderStatusSchema
>;

export const maintenanceOrderStatusFilterSchema = z.enum([
  'ALL',
  'OPEN',
  'IN_PROGRESS',
  'RESOLVED',
  'DISCARDED',
]);

export const maintenanceOrderOriginSchema = z.enum([
  'RETURN_CHECK',
  'MANUAL',
]);
export type MaintenanceOrderOrigin = z.infer<
  typeof maintenanceOrderOriginSchema
>;

export const maintenanceOrderOriginFilterSchema = z.enum([
  'ALL',
  'RETURN_CHECK',
  'MANUAL',
]);

export const maintenanceTypeSchema = z.enum(['INTERNAL', 'EXTERNAL']);
export type MaintenanceType = z.infer<typeof maintenanceTypeSchema>;

export const maintenanceTypeFilterSchema = z.enum([
  'ALL',
  'INTERNAL',
  'EXTERNAL',
]);

export const maintenanceCostCategorySchema = z.enum([
  'PECA',
  'MAO_DE_OBRA',
  'FRETE',
  'DIAGNOSTICO',
  'OUTRO',
]);
export type MaintenanceCostCategory = z.infer<
  typeof maintenanceCostCategorySchema
>;

export const maintenanceTargetTypeSchema = z.enum([
  'CASE',
  'ASSET',
  'MODEL_QUANTITY',
]);
export type MaintenanceTargetType = z.infer<typeof maintenanceTargetTypeSchema>;

const optionalQueryText = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((value) => (value ? value : undefined));

const optionalText = (max: number) =>
  z
    .union([z.string().trim().max(max), z.null()])
    .transform((value) => (value === null || value === '' ? null : value))
    .optional();

const nullableUuid = z
  .union([z.uuid(), z.literal(''), z.null()])
  .transform((value) => (value === '' || value === null ? null : value))
  .optional();

const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida.')
  .refine((value) => {
    const date = new Date(`${value}T12:00:00Z`);
    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, 'Informe uma data válida.');

const nullableDateOnlyInput = z
  .union([z.string().trim(), z.null()])
  .transform((value) => (value === null || value === '' ? null : value))
  .refine(
    (value) => {
      if (value === undefined || value === null) return true;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const date = new Date(`${value}T12:00:00Z`);
      return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    },
    { message: 'Informe uma data válida.' },
  )
  .optional();

const optionalDateTimeInput = z
  .union([z.string().trim().max(40), z.null()])
  .transform((value) => (value === null || value === '' ? null : value))
  .refine(
    (value) => {
      if (value === undefined || value === null) return true;
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return !Number.isNaN(Date.parse(`${value}T12:00:00Z`));
      return !Number.isNaN(Date.parse(value));
    },
    { message: 'Informe uma data e hora válidas.' },
  )
  .optional();

export const maintenancePersonSummarySchema = z.object({
  id: z.uuid(),
  displayName: z.string().min(1),
  isPf: z.boolean(),
  isPj: z.boolean(),
  cpf: z.string().nullable(),
  cnpj: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
});
export type MaintenancePersonSummary = z.infer<
  typeof maintenancePersonSummarySchema
>;

export const maintenanceUnitSummarySchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  city: z.string().nullable(),
  state: z.string().nullable(),
});
export type MaintenanceUnitSummary = z.infer<
  typeof maintenanceUnitSummarySchema
>;

export const maintenanceCostCenterSummarySchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  costCenterCode: z.string().nullable(),
});
export type MaintenanceCostCenterSummary = z.infer<
  typeof maintenanceCostCenterSummarySchema
>;

export const maintenanceSourceEventSummarySchema = z.object({
  id: z.uuid(),
  eventCode: z.string().min(1),
  name: z.string().min(1),
});
export type MaintenanceSourceEventSummary = z.infer<
  typeof maintenanceSourceEventSummarySchema
>;

export const maintenanceKpiSchema = z.object({
  openCount: z.number().int().nonnegative(),
  inProgressCount: z.number().int().nonnegative(),
  externalCount: z.number().int().nonnegative(),
  overdueReturnCount: z.number().int().nonnegative(),
  resolvedLast30DaysCount: z.number().int().nonnegative(),
  totalOpenCostCents: z.number().int().nonnegative(),
  totalPeriodCostCents: z.number().int().nonnegative(),
});
export type MaintenanceKpi = z.infer<typeof maintenanceKpiSchema>;

export const maintenanceOrderListItemSchema = z.object({
  id: z.uuid(),
  orderNumber: z.number().int().positive(),
  orderCode: z.string().min(1),
  status: maintenanceOrderStatusSchema,
  origin: maintenanceOrderOriginSchema,
  maintenanceType: maintenanceTypeSchema,
  targetType: maintenanceTargetTypeSchema,
  caseId: z.uuid().nullable(),
  assetId: z.uuid().nullable(),
  equipmentModelId: z.uuid().nullable().default(null),
  quantity: z.number().int().positive().default(1),
  itemCode: z.string().min(1),
  itemName: z.string().min(1),
  photoPath: z.string().nullable(),
  categoryName: z.string().nullable(),
  categoryColor: z.string().nullable(),
  unit: maintenanceUnitSummarySchema.nullable(),
  sourceEvent: maintenanceSourceEventSummarySchema.nullable(),
  externalProvider: maintenancePersonSummarySchema.nullable(),
  costCenter: maintenanceCostCenterSummarySchema.nullable(),
  assignedTechnicianName: z.string().nullable(),
  expectedReturnDate: z.string().nullable(),
  isOverdue: z.boolean(),
  sentToExternalAt: z.iso.datetime().nullable(),
  returnedFromExternalAt: z.iso.datetime().nullable(),
  totalCostCents: z.number().int().nonnegative(),
  costsCount: z.number().int().nonnegative(),
  reportedByName: z.string().min(1),
  reportedAt: z.iso.datetime(),
  resolvedByName: z.string().nullable(),
  resolvedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type MaintenanceOrderListItem = z.infer<
  typeof maintenanceOrderListItemSchema
>;

export const maintenanceOrderListQuerySchema = z.object({
  search: optionalQueryText,
  status: maintenanceOrderStatusFilterSchema.default('ALL'),
  maintenanceType: maintenanceTypeFilterSchema.default('ALL'),
  origin: maintenanceOrderOriginFilterSchema.default('ALL'),
  unitId: z.uuid().optional(),
  costCenterUnitId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});
export type MaintenanceOrderListQuery = z.infer<
  typeof maintenanceOrderListQuerySchema
>;

export const maintenanceOrderCostSchema = z.object({
  id: z.uuid(),
  maintenanceOrderId: z.uuid(),
  category: maintenanceCostCategorySchema,
  description: z.string().min(1),
  amountCents: z.number().int().positive(),
  costDate: z.string().min(1),
  supplier: maintenancePersonSummarySchema.nullable(),
  costCenter: maintenanceCostCenterSummarySchema.nullable(),
  invoiceNumber: z.string().nullable(),
  notes: z.string().nullable(),
  createdByUserId: z.uuid(),
  createdByName: z.string().min(1),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type MaintenanceOrderCost = z.infer<typeof maintenanceOrderCostSchema>;

export const maintenanceOrderLogSchema = z.object({
  id: z.uuid(),
  maintenanceOrderId: z.uuid(),
  action: z.string().min(1),
  summary: z.string().min(1),
  details: z.string().nullable(),
  actorUserId: z.uuid(),
  actorName: z.string().min(1),
  createdAt: z.iso.datetime(),
});
export type MaintenanceOrderLog = z.infer<typeof maintenanceOrderLogSchema>;

export const maintenanceOrderDetailSchema = maintenanceOrderListItemSchema.extend({
  reportedNotes: z.string().nullable(),
  diagnosisNotes: z.string().nullable(),
  resolutionNotes: z.string().nullable(),
  reportedByUserId: z.uuid().nullable(),
  resolvedByUserId: z.uuid().nullable(),
  costs: z.array(maintenanceOrderCostSchema),
  logs: z.array(maintenanceOrderLogSchema),
});
export type MaintenanceOrderDetail = z.infer<
  typeof maintenanceOrderDetailSchema
>;

export const maintenanceOrdersResponseSchema = z.object({
  items: z.array(maintenanceOrderListItemSchema),
  total: z.number().int().nonnegative(),
  kpis: maintenanceKpiSchema,
});
export type MaintenanceOrdersResponse = z.infer<
  typeof maintenanceOrdersResponseSchema
>;

export const maintenanceOrderResponseSchema = z.object({
  order: maintenanceOrderDetailSchema,
});
export type MaintenanceOrderResponse = z.infer<
  typeof maintenanceOrderResponseSchema
>;

export const maintenanceOrderCreateRequestSchema = z.object({
  targetType: maintenanceTargetTypeSchema,
  targetId: z.uuid(),
  quantity: z.coerce.number().int().min(1).max(9_999).optional(),
  maintenanceType: maintenanceTypeSchema.default('INTERNAL'),
  externalProviderPersonId: nullableUuid,
  costCenterUnitId: nullableUuid,
  assignedTechnicianName: optionalText(160),
  sentToExternalAt: optionalDateTimeInput,
  expectedReturnDate: nullableDateOnlyInput,
  reportedNotes: optionalText(2_000),
  status: z.enum(['OPEN', 'IN_PROGRESS']).default('OPEN'),
});
export type MaintenanceOrderCreateRequest = z.infer<
  typeof maintenanceOrderCreateRequestSchema
>;

export const maintenanceOrderUpdateRequestSchema = z
  .object({
    status: z.enum(['OPEN', 'IN_PROGRESS']).optional(),
    maintenanceType: maintenanceTypeSchema.optional(),
    externalProviderPersonId: nullableUuid,
    costCenterUnitId: nullableUuid,
    assignedTechnicianName: optionalText(160),
    sentToExternalAt: optionalDateTimeInput,
    expectedReturnDate: nullableDateOnlyInput,
    returnedFromExternalAt: optionalDateTimeInput,
    diagnosisNotes: optionalText(4_000),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });
export type MaintenanceOrderUpdateRequest = z.infer<
  typeof maintenanceOrderUpdateRequestSchema
>;

const maintenanceCostBaseSchema = z.object({
  category: maintenanceCostCategorySchema.default('OUTRO'),
  description: z.string().trim().min(2, 'Informe a descrição do custo.').max(500),
  amountCents: z.coerce.number().int().positive('Informe um valor maior que zero.'),
  costDate: dateOnlySchema,
  supplierPersonId: nullableUuid,
  costCenterUnitId: nullableUuid,
  invoiceNumber: optionalText(120),
  notes: optionalText(2_000),
});

export const maintenanceCostCreateRequestSchema = maintenanceCostBaseSchema;
export type MaintenanceCostCreateRequest = z.infer<
  typeof maintenanceCostCreateRequestSchema
>;

export const maintenanceCostUpdateRequestSchema = maintenanceCostBaseSchema
  .partial()
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });
export type MaintenanceCostUpdateRequest = z.infer<
  typeof maintenanceCostUpdateRequestSchema
>;

export const maintenanceResolveRequestSchema = z.object({
  resolutionNotes: optionalText(3_000),
});
export type MaintenanceResolveRequest = z.infer<
  typeof maintenanceResolveRequestSchema
>;

export const maintenanceDiscardRequestSchema = z.object({
  resolutionNotes: z
    .string()
    .trim()
    .min(2, 'Informe o motivo da baixa.')
    .max(3_000, 'O motivo deve ter no máximo 3.000 caracteres.'),
});
export type MaintenanceDiscardRequest = z.infer<
  typeof maintenanceDiscardRequestSchema
>;

export const maintenanceOrderIdParamsSchema = z.object({
  orderId: z.uuid(),
});

export const maintenanceCostParamsSchema = z.object({
  orderId: z.uuid(),
  costId: z.uuid(),
});

export const maintenanceCandidateSchema = z.object({
  targetType: maintenanceTargetTypeSchema,
  id: z.uuid(),
  code: z.string().min(1),
  name: z.string().min(1),
  categoryName: z.string().nullable(),
  categoryColor: z.string().nullable(),
  photoPath: z.string().nullable(),
  unit: maintenanceUnitSummarySchema.nullable(),
  currentStatus: z.string().min(1),
  availableStockQuantity: z.number().int().nonnegative().nullable().default(null),
});
export type MaintenanceCandidate = z.infer<typeof maintenanceCandidateSchema>;

export const maintenanceCandidatesQuerySchema = z.object({
  search: optionalQueryText,
  targetType: z
    .enum(['ALL', 'CASE', 'ASSET', 'MODEL_QUANTITY'])
    .default('ALL'),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const maintenanceCandidatesResponseSchema = z.object({
  items: z.array(maintenanceCandidateSchema),
});

export const maintenanceLookupQuerySchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Informe o código ou leia o QR Code.')
    .max(500),
});

export const maintenanceLookupResponseSchema = z.object({
  item: maintenanceCandidateSchema,
});

export const maintenanceProvidersQuerySchema = z.object({
  q: optionalQueryText,
  limit: z.coerce.number().int().min(1).max(50).default(30),
});

export const maintenanceProvidersResponseSchema = z.object({
  items: z.array(maintenancePersonSummarySchema),
});

export const maintenanceOptionsResponseSchema = z.object({
  costCenters: z.array(
    maintenanceCostCenterSummarySchema.extend({
      unitType: z.enum(['MATRIZ', 'FILIAL', 'UNIDADE']),
      isActive: z.boolean(),
    }),
  ),
  units: z.array(
    z.object({
      id: z.uuid(),
      name: z.string().min(1),
      unitType: z.enum(['MATRIZ', 'FILIAL', 'UNIDADE']),
      isActive: z.boolean(),
    }),
  ),
});
export type MaintenanceOptionsResponse = z.infer<
  typeof maintenanceOptionsResponseSchema
>;

export function formatMaintenanceOrderCode(orderNumber: number): string {
  return `OS${String(orderNumber).padStart(5, '0')}`;
}

export type NormalizedMaintenanceOrderCode = {
  orderNumber: number | null;
  orderCode: string | null;
  raw: string;
};

export function normalizeMaintenanceOrderCode(
  value: string | number | null | undefined,
): NormalizedMaintenanceOrderCode {
  const raw = String(value ?? '').trim();
  const match = /^(?:os)?[-\s]?0*(\d{1,9})$/i.exec(raw);
  if (!match) return { orderNumber: null, orderCode: null, raw };
  const numeric = Number(match[1]);
  if (!Number.isSafeInteger(numeric) || numeric < 1) {
    return { orderNumber: null, orderCode: null, raw };
  }
  return {
    orderNumber: numeric,
    orderCode: formatMaintenanceOrderCode(numeric),
    raw,
  };
}
