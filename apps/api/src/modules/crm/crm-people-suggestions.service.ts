import {
  getPersonDisplayName,
  type CrmPeopleSuggestionsResponse,
  type CrmPersonSuggestion,
} from '@portalone/shared';
import { and, eq, or, sql, type AnyColumn } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { people } from '../../db/schema/index.js';

const ACCENT_FROM =
  'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç';
const ACCENT_TO =
  'aaaaaeeeeiiiiooooouuuucaaaaaeeeeiiiiooooouuuuc';

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizedColumn(column: AnyColumn) {
  return sql<string>`lower(translate(coalesce(${column}, ''), ${ACCENT_FROM}, ${ACCENT_TO}))`;
}

function maskDocument(value: string | null): string | null {
  const digits = value?.replace(/\D/g, '') ?? '';
  if (digits.length === 0) return null;
  if (digits.length === 14) {
    return `**.***.***/****-${digits.slice(-2)}`;
  }
  if (digits.length === 11) {
    return `***.***.***-${digits.slice(-2)}`;
  }
  return `***${digits.slice(-2)}`;
}

function secondaryNameFor(
  row: {
    name: string | null;
    tradeName: string | null;
    legalName: string | null;
  },
  primaryName: string,
): string | null {
  const normalizedPrimary = normalizeSearchText(primaryName);
  const candidates = [row.legalName, row.tradeName, row.name]
    .map((value) => value?.trim() ?? '')
    .filter(Boolean);

  return (
    candidates.find(
      (candidate) => normalizeSearchText(candidate) !== normalizedPrimary,
    ) ?? null
  );
}

function personTypeFor(row: { isPf: boolean; isPj: boolean }): 'PF' | 'PJ' {
  if (row.isPj && !row.isPf) return 'PJ';
  if (row.isPf) return 'PF';
  return 'PJ';
}

export async function listCrmPeopleSuggestions(input: {
  search?: string;
  limit?: number;
}): Promise<CrmPeopleSuggestionsResponse> {
  const term = normalizeSearchText(input.search ?? '');
  const limit = Math.min(20, Math.max(1, input.limit ?? 15));
  const pattern = `%${term}%`;

  const conditions = [eq(people.isActive, true)];
  if (term) {
    conditions.push(
      or(
        sql`${normalizedColumn(people.name)} like ${pattern}`,
        sql`${normalizedColumn(people.tradeName)} like ${pattern}`,
        sql`${normalizedColumn(people.legalName)} like ${pattern}`,
      )!,
    );
  }

  const rows = await db
    .select({
      id: people.id,
      isPf: people.isPf,
      isPj: people.isPj,
      name: people.name,
      tradeName: people.tradeName,
      legalName: people.legalName,
      cpf: people.cpf,
      cnpj: people.cnpj,
    })
    .from(people)
    .where(and(...conditions))
    .orderBy(
      sql`lower(coalesce(${people.tradeName}, ${people.name}, ${people.legalName}, '')) asc`,
    )
    .limit(term ? 200 : limit);

  const ranked = rows
    .map((row) => {
      const primaryName = getPersonDisplayName(row);
      const normalizedPrimary = normalizeSearchText(primaryName);
      const normalizedFields = [
        row.name,
        row.tradeName,
        row.legalName,
      ]
        .map((value) => normalizeSearchText(value ?? ''))
        .filter(Boolean);
      const startsWith = Boolean(
        term &&
          normalizedFields.some(
            (field) => field.startsWith(term) || normalizedPrimary.startsWith(term),
          ),
      );
      const matches = term
        ? normalizedFields.some((field) => field.includes(term)) ||
          normalizedPrimary.includes(term)
        : true;

      return {
        row,
        primaryName,
        matches,
        score: term ? (startsWith ? 0 : 1) : 0,
      };
    })
    .filter((entry) => entry.matches)
    .sort(
      (left, right) =>
        left.score - right.score ||
        left.primaryName.localeCompare(right.primaryName, 'pt-BR', {
          sensitivity: 'base',
        }),
    )
    .slice(0, limit);

  const items: CrmPersonSuggestion[] = ranked.map(
    ({ row, primaryName }) => {
      const personType = personTypeFor(row);
      return {
        id: row.id,
        name: primaryName,
        secondaryName: secondaryNameFor(row, primaryName),
        personType,
        documentMasked: maskDocument(
          personType === 'PJ' ? (row.cnpj ?? row.cpf) : (row.cpf ?? row.cnpj),
        ),
      };
    },
  );

  return { items, suggestions: items };
}
