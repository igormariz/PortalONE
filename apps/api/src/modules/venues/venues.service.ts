import type {
  Venue,
  VenueCreateRequest,
  VenueUpdateRequest,
  VenuesQuery,
  VenuesResponse,
} from '@portalone/shared';
import {
  and,
  asc,
  count,
  eq,
  getTableColumns,
  ilike,
  or,
} from 'drizzle-orm';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { db } from '../../db/client.js';
import { cities, events, states, venueTypes, venues } from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import { validateCityStatePair } from '../locations/locations.service.js';

const VENUE_SELECT = {
  ...getTableColumns(venues),
  venueTypeName: venueTypes.name,
  venueTypeSlug: venueTypes.slug,
  stateUf: states.uf,
  stateName: states.name,
  cityName: cities.name,
} as const;

type VenueRow = typeof venues.$inferSelect & {
  venueTypeName: string;
  venueTypeSlug: string;
  stateUf: string;
  stateName: string;
  cityName: string;
};

function toVenue(row: VenueRow): Venue {
  return {
    id: row.id,
    name: row.name,
    venueTypeId: row.venueTypeId,
    venueTypeName: row.venueTypeName,
    venueTypeSlug: row.venueTypeSlug,
    isActive: row.isActive,
    isTravel: row.isTravel,
    addressZipCode: row.addressZipCode,
    addressStateId: row.addressStateId,
    addressStateUf: row.stateUf,
    addressStateName: row.stateName,
    addressCityId: row.addressCityId,
    addressCityName: row.cityName,
    addressStreet: row.addressStreet,
    addressNumber: row.addressNumber,
    addressNeighborhood: row.addressNeighborhood,
    addressComplement: row.addressComplement,
    googleMapsUrl: row.googleMapsUrl,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function assertVenueTypeExists(venueTypeId: string): Promise<void> {
  const [venueType] = await db
    .select({ id: venueTypes.id })
    .from(venueTypes)
    .where(eq(venueTypes.id, venueTypeId))
    .limit(1);

  if (!venueType) {
    throw new HttpError(400, 'INVALID_VENUE_TYPE', 'Tipo de local inválido.');
  }
}

export async function listVenues(query: VenuesQuery): Promise<VenuesResponse> {
  const conditions = [];

  if (query.q) {
    const pattern = `%${query.q}%`;
    const search = or(
      ilike(venues.name, pattern),
      ilike(venues.addressStreet, pattern),
      ilike(venues.addressNeighborhood, pattern),
    );

    if (search) {
      conditions.push(search);
    }
  }

  if (query.venueTypeId) {
    conditions.push(eq(venues.venueTypeId, query.venueTypeId));
  }

  if (query.stateId) {
    conditions.push(eq(venues.addressStateId, query.stateId));
  }

  if (query.cityId) {
    conditions.push(eq(venues.addressCityId, query.cityId));
  }

  if (query.isActive !== undefined) {
    conditions.push(eq(venues.isActive, query.isActive));
  }

  if (query.isTravel !== undefined) {
    conditions.push(eq(venues.isTravel, query.isTravel));
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.pageSize;

  const totalRow = await db.select({ value: count() }).from(venues).where(where);
  const total = totalRow[0]?.value ?? 0;

  const rows = await db
    .select(VENUE_SELECT)
    .from(venues)
    .innerJoin(venueTypes, eq(venueTypes.id, venues.venueTypeId))
    .innerJoin(states, eq(states.id, venues.addressStateId))
    .innerJoin(cities, eq(cities.id, venues.addressCityId))
    .where(where)
    .orderBy(asc(venues.name))
    .limit(query.pageSize)
    .offset(offset);

  return {
    items: rows.map(toVenue),
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
  };
}

export async function getVenueById(venueId: string): Promise<Venue | null> {
  const [row] = await db
    .select(VENUE_SELECT)
    .from(venues)
    .innerJoin(venueTypes, eq(venueTypes.id, venues.venueTypeId))
    .innerJoin(states, eq(states.id, venues.addressStateId))
    .innerJoin(cities, eq(cities.id, venues.addressCityId))
    .where(eq(venues.id, venueId))
    .limit(1);

  return row ? toVenue(row) : null;
}

export async function createVenue(
  input: VenueCreateRequest,
  actorUserId: string,
): Promise<Venue> {
  await assertVenueTypeExists(input.venueTypeId);
  await validateCityStatePair(input.addressStateId, input.addressCityId, true);

  let createdId: string | undefined;

  try {
    const [created] = await db
      .insert(venues)
      .values({
        name: input.name,
        venueTypeId: input.venueTypeId,
        isActive: input.isActive,
        isTravel: input.isTravel,
        addressZipCode: input.addressZipCode,
        addressStateId: input.addressStateId,
        addressCityId: input.addressCityId,
        addressStreet: input.addressStreet,
        addressNumber: input.addressNumber,
        addressNeighborhood: input.addressNeighborhood,
        addressComplement: input.addressComplement,
        googleMapsUrl: input.googleMapsUrl,
        createdBy: actorUserId,
      })
      .returning({ id: venues.id });

    createdId = created?.id;
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(400, 'INVALID_VENUE_REFERENCE', 'Tipo, estado ou cidade inválidos.');
    }

    throw error;
  }

  if (!createdId) {
    throw new Error('Venue was not created');
  }

  const created = await getVenueById(createdId);

  if (!created) {
    throw new Error('Created venue could not be loaded');
  }

  return created;
}

export async function updateVenue(
  venueId: string,
  input: VenueUpdateRequest,
): Promise<Venue> {
  const existing = await getVenueById(venueId);

  if (!existing) {
    throw new HttpError(404, 'VENUE_NOT_FOUND', 'Local não encontrado.');
  }

  if (input.venueTypeId) {
    await assertVenueTypeExists(input.venueTypeId);
  }

  const resultingStateId = input.addressStateId ?? existing.addressStateId;
  const resultingCityId = input.addressCityId ?? existing.addressCityId;

  await validateCityStatePair(resultingStateId, resultingCityId, true);

  const updates: Partial<typeof venues.$inferInsert> = { updatedAt: new Date() };

  if (input.name !== undefined) updates.name = input.name;
  if (input.venueTypeId !== undefined) updates.venueTypeId = input.venueTypeId;
  if (input.isActive !== undefined) updates.isActive = input.isActive;
  if (input.isTravel !== undefined) updates.isTravel = input.isTravel;
  if (input.addressZipCode !== undefined) updates.addressZipCode = input.addressZipCode;
  if (input.addressStateId !== undefined) updates.addressStateId = input.addressStateId;
  if (input.addressCityId !== undefined) updates.addressCityId = input.addressCityId;
  if (input.addressStreet !== undefined) updates.addressStreet = input.addressStreet;
  if (input.addressNumber !== undefined) updates.addressNumber = input.addressNumber;
  if (input.addressNeighborhood !== undefined) {
    updates.addressNeighborhood = input.addressNeighborhood;
  }
  if (input.addressComplement !== undefined) {
    updates.addressComplement = input.addressComplement;
  }
  if (input.googleMapsUrl !== undefined) updates.googleMapsUrl = input.googleMapsUrl;

  try {
    await db.update(venues).set(updates).where(eq(venues.id, venueId));
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(400, 'INVALID_VENUE_REFERENCE', 'Tipo, estado ou cidade inválidos.');
    }

    throw error;
  }

  const updated = await getVenueById(venueId);

  if (!updated) {
    throw new Error('Updated venue could not be loaded');
  }

  return updated;
}

export async function deleteVenue(
  venueId: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const target = await getVenueById(venueId);

  if (!target) {
    throw new HttpError(404, 'VENUE_NOT_FOUND', 'Local não encontrado.');
  }

  const [eventLink] = await db
    .select({ value: count() })
    .from(events)
    .where(eq(events.venueId, venueId));

  if (Number(eventLink?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir o local '${target.name}' porque existem ${Number(eventLink?.value ?? 0)} evento(s) vinculado(s).`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx.delete(venues).where(eq(venues.id, venueId));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'venues',
        entityType: 'venue',
        entityId: target.id,
        snapshot: {
          id: target.id,
          name: target.name,
          venueTypeName: target.venueTypeName,
          cityName: target.addressCityName,
          stateUf: target.addressStateUf,
        },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o local '${target.name}' porque existem registros vinculados a ele.`,
      );
    }
    throw error;
  }
}
