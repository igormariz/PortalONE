import { getPersonDisplayName } from '@portalone/shared';
import { eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { people } from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';

export type ProductionLikeExecutor = Pick<
  typeof db,
  'select' | 'insert' | 'update' | 'delete'
>;

export type ProductionPersonKey = 'dj' | 'vj' | 'band';

export type ProductionPersonLinkPatch = {
  personId?: string | null;
  name?: string | null;
};

export type ProductionPersonLinkState = {
  personId: string | null;
  name: string;
};

const PRODUCTION_PERSON_CONFIG: Record<
  ProductionPersonKey,
  { label: string; invalidCode: string }
> = {
  dj: { label: 'DJ', invalidCode: 'INVALID_DJ_PERSON' },
  vj: { label: 'VJ', invalidCode: 'INVALID_VJ_PERSON' },
  band: { label: 'Banda', invalidCode: 'INVALID_BAND_PERSON' },
};

export function normalizeProductionText(
  value: string | null | undefined,
): string {
  return value?.trim() ?? '';
}

export function productionPersonTypeFromFlags(
  flags:
    | {
        isPf: boolean;
        isPj: boolean;
      }
    | null
    | undefined,
): 'PF' | 'PJ' | null {
  if (!flags) return null;
  if (flags.isPj && !flags.isPf) return 'PJ';
  if (flags.isPf) return 'PF';
  return flags.isPj ? 'PJ' : null;
}

export async function resolveProductionPersonLink(
  executor: ProductionLikeExecutor,
  key: ProductionPersonKey,
  patch: ProductionPersonLinkPatch,
  existing: ProductionPersonLinkState = { personId: null, name: '' },
): Promise<ProductionPersonLinkState> {
  const config = PRODUCTION_PERSON_CONFIG[key];

  if (patch.personId !== undefined && patch.personId !== null) {
    const [person] = await executor
      .select({
        id: people.id,
        isPf: people.isPf,
        isPj: people.isPj,
        name: people.name,
        tradeName: people.tradeName,
        legalName: people.legalName,
      })
      .from(people)
      .where(eq(people.id, patch.personId))
      .limit(1);

    if (!person) {
      throw new HttpError(
        400,
        config.invalidCode,
        `A pessoa informada para ${config.label} não existe.`,
      );
    }

    return {
      personId: person.id,
      name: normalizeProductionText(getPersonDisplayName(person)),
    };
  }

  if (patch.name !== undefined) {
    return {
      personId: null,
      name: normalizeProductionText(patch.name),
    };
  }

  if (patch.personId === null) {
    return { personId: null, name: '' };
  }

  return { personId: existing.personId, name: existing.name };
}
