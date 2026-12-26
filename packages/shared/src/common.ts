import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

export const passwordSchema = z
  .string()
  .min(8, 'A senha deve ter no mínimo 8 caracteres.')
  .max(200, 'A senha deve ter no máximo 200 caracteres.');

export const successResponseSchema = z.object({
  success: z.literal(true),
});

export const idParamSchema = z.object({
  id: z.uuid(),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export type SuccessResponse = z.infer<typeof successResponseSchema>;
export type IdParam = z.infer<typeof idParamSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const WAREHOUSE_CODE_PATTERN = /^\d{5,}$/;
export const EVENT_CODE_PATTERN = /^E\d{5,}$/;
export const LEAD_CODE_PATTERN = /^L\d{5,}$/;

export const warehouseCodeSchema = z
  .string()
  .trim()
  .regex(WAREHOUSE_CODE_PATTERN, 'Informe um código numérico com pelo menos 5 dígitos.');
export const eventCodeSchema = z
  .string()
  .trim()
  .regex(EVENT_CODE_PATTERN, 'Informe um código no formato E00001.');
export const leadCodeSchema = z
  .string()
  .trim()
  .regex(LEAD_CODE_PATTERN, 'Informe um código no formato L00001.');

export const warehouseManualCodeInputSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, 'O código deve conter apenas números (ex.: 00001).')
  .transform((value) => formatWarehouseCode(value));

function padNumericCode(value: string): string {
  const digits = value.replace(/^0+(?=\d)/, '');
  return digits.padStart(5, '0');
}

export function formatWarehouseCode(value: number | string): string {
  if (typeof value === 'number') {
    if (!Number.isInteger(value) || value < 1) {
      throw new Error('Código numérico inválido.');
    }
    return String(value).padStart(5, '0');
  }
  const raw = value.trim();
  if (!/^\d+$/.test(raw)) {
    throw new Error('O código deve conter apenas números (ex.: 00001).');
  }
  return padNumericCode(raw);
}

export function normalizeWarehouseCode(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const raw = String(value).trim();
  if (!/^\d+$/.test(raw)) return null;
  return padNumericCode(raw);
}

export function formatEventCode(value: number | string): string {
  if (typeof value === 'number') {
    return `E${String(value).padStart(5, '0')}`;
  }
  const raw = value.trim();
  const match = /^E?-?(\d+)$/i.exec(raw);
  if (!match) throw new Error('Código de evento inválido.');
  return `E${padNumericCode(match[1] ?? '')}`;
}

export function formatLeadCode(value: number | string): string {
  if (typeof value === 'number') {
    return `L${String(value).padStart(5, '0')}`;
  }
  const raw = value.trim();
  const match = /^L?-?(\d+)$/i.exec(raw);
  if (!match) throw new Error('Código de lead inválido.');
  return `L${padNumericCode(match[1] ?? '')}`;
}

export type NormalizedCodeSearch = {
  raw: string;
  digits: string | null;
  numericValue: number | null;
  paddedDigits: string | null;
  warehouseCode: string | null;
  eventCode: string | null;
  leadCode: string | null;
};

export function normalizeCodeSearch(value: string | null | undefined): NormalizedCodeSearch {
  const raw = String(value ?? '').trim();
  const compact = raw.replace(/\s+/g, '');
  let digits: string | null = null;
  let prefix: 'E' | 'L' | null = null;

  if (/^\d+$/.test(compact)) {
    digits = compact;
  } else {
    const prefixMatch = /^([EL])-?(\d+)$/i.exec(compact);
    if (prefixMatch) {
      prefix = (prefixMatch[1] ?? '').toUpperCase() as 'E' | 'L';
      digits = prefixMatch[2] ?? null;
    }
  }

  if (!digits) {
    return {
      raw,
      digits: null,
      numericValue: null,
      paddedDigits: null,
      warehouseCode: null,
      eventCode: null,
      leadCode: null,
    };
  }

  const stripped = digits.replace(/^0+(?=\d)/, '');
  const paddedDigits = padNumericCode(digits);
  const numeric = Number(stripped);
  const numericValue =
    Number.isSafeInteger(numeric) && numeric > 0 ? numeric : null;

  return {
    raw,
    digits,
    numericValue,
    paddedDigits,
    warehouseCode: prefix === null ? paddedDigits : null,
    eventCode: prefix === null || prefix === 'E' ? `E${paddedDigits}` : null,
    leadCode: prefix === null || prefix === 'L' ? `L${paddedDigits}` : null,
  };
}

export function codeSearchMatches(
  candidate: string | null | undefined,
  term: string | null | undefined,
  kind: 'warehouse' | 'event' | 'lead',
): boolean {
  if (!candidate || !term) return false;
  const normalizedTerm = String(term).trim().toUpperCase();
  if (!normalizedTerm) return false;
  const candidateUpper = candidate.toUpperCase();
  if (candidateUpper.includes(normalizedTerm)) return true;

  const parsed = normalizeCodeSearch(term);
  if (!parsed.digits || !parsed.paddedDigits) return false;
  const strippedTerm = parsed.digits.replace(/^0+(?=\d)/, '');

  if (kind === 'warehouse') {
    if (!parsed.warehouseCode) return false;
    if (!/^\d+$/.test(candidateUpper)) return false;
    return candidateUpper.replace(/^0+(?=\d)/, '') === strippedTerm;
  }
  if (kind === 'event') {
    if (!parsed.eventCode) return false;
    if (!/^E\d+$/.test(candidateUpper)) return false;
    return candidateUpper.slice(1).replace(/^0+(?=\d)/, '') === strippedTerm;
  }
  if (!parsed.leadCode) return false;
  if (!/^L\d+$/.test(candidateUpper)) return false;
  return candidateUpper.slice(1).replace(/^0+(?=\d)/, '') === strippedTerm;
}
