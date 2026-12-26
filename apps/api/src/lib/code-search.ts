import { normalizeCodeSearch } from '@portalone/shared';
import { sql, type AnyColumn, type SQL } from 'drizzle-orm';

export type CodeSearchKind = 'warehouse' | 'event' | 'lead';
type CodeColumn = AnyColumn | SQL;

function strippedDigits(term: string): string | null {
  const parsed = normalizeCodeSearch(term);
  if (!parsed.digits) return null;
  return parsed.digits.replace(/^0+(?=\d)/, '');
}

export function codeSearchExactValue(term: string, kind: CodeSearchKind): string | null {
  const parsed = normalizeCodeSearch(term);
  if (kind === 'warehouse') return parsed.warehouseCode;
  if (kind === 'event') return parsed.eventCode;
  return parsed.leadCode;
}

export function warehouseCodeSearchSql(term: string, column: CodeColumn): SQL {
  const parsed = normalizeCodeSearch(term);
  const stripped = strippedDigits(term);
  if (!parsed.warehouseCode || !stripped) return sql`false`;
  return sql`(ltrim(${column}::text, '0') = ${stripped} or ${column}::text = ${parsed.warehouseCode})`;
}

export function eventCodeSearchSql(term: string, column: CodeColumn): SQL {
  const parsed = normalizeCodeSearch(term);
  const stripped = strippedDigits(term);
  if (!parsed.eventCode || !stripped) return sql`false`;
  return sql`ltrim(substring(${column}::text from 2), '0') = ${stripped}`;
}

export function leadCodeSearchSql(term: string, column: CodeColumn): SQL {
  const parsed = normalizeCodeSearch(term);
  const stripped = strippedDigits(term);
  if (!parsed.leadCode || !stripped) return sql`false`;
  return sql`ltrim(substring(${column}::text from 2), '0') = ${stripped}`;
}

export function codeExactOrderSql(
  term: string | undefined | null,
  column: CodeColumn,
  kind: CodeSearchKind,
): SQL {
  const termValue = term?.trim();
  if (!termValue) return sql`1`;
  const exact = codeSearchExactValue(termValue, kind);
  if (!exact) return sql`1`;
  return sql`case when ${column}::text = ${exact} then 0 else 1 end`;
}
