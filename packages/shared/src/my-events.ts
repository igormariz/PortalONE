import { z } from 'zod';
import { eventTeamAttendanceStatusSchema } from './event-team.js';
import {
  myEventInvoiceSchema,
  myEventInvoiceSummarySchema,
} from './finance.js';

const CURRENT_YEAR_MIN = 2020;
const CURRENT_YEAR_MAX = 2100;

export const myEventsQuerySchema = z
  .object({
    year: z.coerce
      .number()
      .int()
      .min(CURRENT_YEAR_MIN)
      .max(CURRENT_YEAR_MAX)
      .optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
  })
  .strict();

export const myEventsFiltersSchema = z.object({
  year: z.number().int().min(CURRENT_YEAR_MIN).max(CURRENT_YEAR_MAX),
  month: z.number().int().min(1).max(12).nullable(),
});

export const myEventStageEarningSchema = z.object({
  assignmentId: z.string().min(1),
  stageType: z.enum(['MONTAGEM', 'EXECUCAO', 'DESMONTAGEM']),
  dayNumber: z.number().int().positive(),
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato YYYY-MM-DD.'),
  roleLabel: z.string().min(1).nullable(),
  isTechnicalExecution: z.boolean(),
  technicalJobRoleId: z.uuid().nullable(),
  technicalJobRoleName: z.string().min(1).nullable(),
  attendanceStatus: eventTeamAttendanceStatusSchema,
  attendanceMarkedAt: z.iso.datetime().nullable(),
  isAbsent: z.boolean(),
  isLate: z.boolean(),
  lateMinutes: z.number().int().nonnegative(),
  feeCents: z.number().int().nonnegative(),
  travelExtraCents: z.number().int().nonnegative(),
  otherExtraCents: z.number().int().nonnegative(),
  subtotalCents: z.number().int().nonnegative(),
});

export const myEventRowSchema = z
  .object({
    eventId: z.string().min(1),
    eventCode: z.string().min(1),
    eventDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato YYYY-MM-DD.'),
    eventName: z.string().min(1),
    totalEarnedCents: z.number().int().nonnegative(),
    totalValue: z.number().int().nonnegative(),
    earnedAmount: z.number().int().nonnegative(),
    hasAbsence: z.boolean(),
    allStagesAbsent: z.boolean(),
    absentStagesCount: z.number().int().nonnegative(),
    stageBreakdown: z.array(myEventStageEarningSchema),
    isCoordinator: z.boolean(),
    coordinatorFeeCents: z.number().int().nonnegative(),
    invoice: myEventInvoiceSummarySchema.nullable(),
    isLockedByInvoice: z.boolean(),
  })
  .superRefine((row, context) => {
    let stageTotalCents = 0;
    let absentStages = 0;
    for (const stage of row.stageBreakdown) {
      if (stage.isAbsent !== (stage.attendanceStatus === 'ABSENT')) {
        context.addIssue({
          code: 'custom',
          path: ['stageBreakdown'],
          message: 'A marcação de falta da etapa é inconsistente.',
        });
      }
      if (stage.isAbsent) {
        absentStages += 1;
        if (
          stage.feeCents !== 0 ||
          stage.travelExtraCents !== 0 ||
          stage.otherExtraCents !== 0
        ) {
          context.addIssue({
            code: 'custom',
            path: ['stageBreakdown'],
            message: 'Etapas com falta devem ter valores zerados.',
          });
        }
        if (stage.isLate || stage.lateMinutes !== 0) {
          context.addIssue({
            code: 'custom',
            path: ['stageBreakdown'],
            message: 'Etapas com falta não podem ter atraso.',
          });
        }
      }
      const expectedSubtotal =
        stage.feeCents + stage.travelExtraCents + stage.otherExtraCents;
      if (stage.subtotalCents !== expectedSubtotal) {
        context.addIssue({
          code: 'custom',
          path: ['stageBreakdown'],
          message: 'O subtotal da etapa não corresponde à soma dos componentes.',
        });
      }
      stageTotalCents += stage.subtotalCents;
    }

    const expectedHasAbsence = absentStages > 0;
    const expectedAllAbsent =
      row.stageBreakdown.length > 0 &&
      absentStages === row.stageBreakdown.length;
    if (row.hasAbsence !== expectedHasAbsence) {
      context.addIssue({
        code: 'custom',
        path: ['hasAbsence'],
        message: 'A indicação de falta não corresponde às etapas.',
      });
    }
    if (row.allStagesAbsent !== expectedAllAbsent) {
      context.addIssue({
        code: 'custom',
        path: ['allStagesAbsent'],
        message: 'A indicação de todas as etapas com falta é inconsistente.',
      });
    }
    if (row.absentStagesCount !== absentStages) {
      context.addIssue({
        code: 'custom',
        path: ['absentStagesCount'],
        message: 'A quantidade de etapas com falta é inconsistente.',
      });
    }

    if (!row.isCoordinator && row.coordinatorFeeCents !== 0) {
      context.addIssue({
        code: 'custom',
        path: ['coordinatorFeeCents'],
        message: 'O valor de coordenação deve ser zero quando o usuário não é coordenador.',
      });
    }

    const expectedTotal =
      stageTotalCents + (row.isCoordinator ? row.coordinatorFeeCents : 0);
    if (row.totalEarnedCents !== expectedTotal) {
      context.addIssue({
        code: 'custom',
        path: ['totalEarnedCents'],
        message: 'O total ganho não corresponde à soma das etapas e coordenação.',
      });
    }
    if (
      row.totalValue !== expectedTotal ||
      row.earnedAmount !== expectedTotal
    ) {
      context.addIssue({
        code: 'custom',
        path: ['totalValue'],
        message: 'O valor total do evento não corresponde ao total ganho.',
      });
    }
  });

export const myEventsSummarySchema = z.object({
  eventsCount: z.number().int().nonnegative(),
  totalEarnedCents: z.number().int().nonnegative(),
});

export const myEventsResponseSchema = z.object({
  filters: myEventsFiltersSchema,
  availableYears: z.array(
    z.number().int().min(CURRENT_YEAR_MIN).max(CURRENT_YEAR_MAX),
  ),
  items: z.array(myEventRowSchema),
  invoices: z.array(myEventInvoiceSchema),
  summary: myEventsSummarySchema,
});

export type MyEventsQuery = z.infer<typeof myEventsQuerySchema>;
export type MyEventStageEarning = z.infer<typeof myEventStageEarningSchema>;
export type MyEventRow = z.infer<typeof myEventRowSchema>;
export type MyEventsSummary = z.infer<typeof myEventsSummarySchema>;
export type MyEventsResponse = z.infer<typeof myEventsResponseSchema>;
