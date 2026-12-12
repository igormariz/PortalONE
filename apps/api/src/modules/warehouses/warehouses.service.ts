import type {
  WarehouseContactOptionsQuery,
  WarehouseContactUser,
  WarehouseLocation,
  WarehouseLocationCreateRequest,
  WarehouseLocationQuery,
  WarehouseLocationUpdateRequest,
  WarehouseReference,
} from '@portalone/shared';
import {
  and,
  asc,
  count,
  eq,
  exists,
  ilike,
  inArray,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { db } from '../../db/client.js';
import {
  cities,
  people,
  states,
  users,
  warehouseAssets,
  warehouseCases,
  warehouseContacts,
  warehouses,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import type { WarehouseDb } from '../warehouse/warehouse-shared.service.js';

type WarehouseBaseRow = {
  warehouse: typeof warehouses.$inferSelect;
  cityName: string;
  stateUf: string;
  stateName: string;
  createdByName: string | null;
  createdByTradeName: string | null;
  createdByLegalName: string | null;
};

export type WarehouseJoinRow = {
  warehouse: typeof warehouses.$inferSelect | null;
  cityName: string | null;
  stateUf: string | null;
  stateName: string | null;
};

type ContactRow = {
  warehouseId: string;
  id: string;
  email: string;
  isActive: boolean;
  name: string | null;
  tradeName: string | null;
  legalName: string | null;
  phones: Array<{ number: string }>;
};

function personDisplayName(row: {
  name?: string | null;
  tradeName?: string | null;
  legalName?: string | null;
}): string {
  return (
    row.name?.trim() ||
    row.tradeName?.trim() ||
    row.legalName?.trim() ||
    'Usuário'
  );
}

export function formatWarehouseAddress(input: {
  street: string;
  number: string | null;
  neighborhood: string;
  cityName: string;
  stateUf: string;
}): string {
  const streetLine = input.number
    ? `${input.street}, ${input.number}`
    : input.street;
  return `${streetLine} - ${input.neighborhood}, ${input.cityName}/${input.stateUf}`;
}

export function warehouseReferenceFromRow(
  row: WarehouseJoinRow | null | undefined,
): WarehouseReference | null {
  if (!row?.warehouse || !row.cityName || !row.stateUf) return null;

  return {
    id: row.warehouse.id,
    name: row.warehouse.name,
    city: row.cityName,
    state: row.stateUf,
    addressSummary: formatWarehouseAddress({
      street: row.warehouse.addressStreet,
      number: row.warehouse.addressNumber,
      neighborhood: row.warehouse.addressNeighborhood,
      cityName: row.cityName,
      stateUf: row.stateUf,
    }),
  };
}

function toContact(row: ContactRow): WarehouseContactUser {
  return {
    id: row.id,
    name: personDisplayName(row),
    email: row.email,
    phone: row.phones[0]?.number?.trim() || null,
    isActive: row.isActive,
  };
}

function baseWarehouseQuery() {
  return db
    .select({
      warehouse: warehouses,
      cityName: cities.name,
      stateUf: states.uf,
      stateName: states.name,
      createdByName: people.name,
      createdByTradeName: people.tradeName,
      createdByLegalName: people.legalName,
    })
    .from(warehouses)
    .innerJoin(cities, eq(cities.id, warehouses.addressCityId))
    .innerJoin(states, eq(states.id, warehouses.addressStateId))
    .leftJoin(users, eq(users.id, warehouses.createdBy))
    .leftJoin(people, eq(people.id, users.personId));
}

async function loadContactsByWarehouse(
  warehouseIds: string[],
): Promise<Map<string, WarehouseContactUser[]>> {
  const map = new Map<string, WarehouseContactUser[]>();
  if (warehouseIds.length === 0) return map;

  const rows = (await db
    .select({
      warehouseId: warehouseContacts.warehouseId,
      id: users.id,
      email: users.email,
      isActive: users.isActive,
      name: people.name,
      tradeName: people.tradeName,
      legalName: people.legalName,
      phones: people.phones,
    })
    .from(warehouseContacts)
    .innerJoin(users, eq(users.id, warehouseContacts.userId))
    .innerJoin(people, eq(people.id, users.personId))
    .where(inArray(warehouseContacts.warehouseId, warehouseIds))
    .orderBy(
      sql`coalesce(${people.name}, ${people.tradeName}, ${people.legalName}, '') asc`,
    )) as ContactRow[];

  for (const row of rows) {
    const current = map.get(row.warehouseId) ?? [];
    current.push(toContact(row));
    map.set(row.warehouseId, current);
  }

  return map;
}

async function loadEntityCounts(
  warehouseIds: string[],
): Promise<{ assets: Map<string, number>; cases: Map<string, number> }> {
  const assets = new Map<string, number>();
  const cases = new Map<string, number>();
  if (warehouseIds.length === 0) return { assets, cases };

  const [assetRows, caseRows] = await Promise.all([
    db
      .select({ warehouseId: warehouseAssets.warehouseId, value: count() })
      .from(warehouseAssets)
      .where(
        and(
          inArray(warehouseAssets.warehouseId, warehouseIds),
          ne(warehouseAssets.status, 'BAIXADO'),
        ),
      )
      .groupBy(warehouseAssets.warehouseId),
    db
      .select({ warehouseId: warehouseCases.warehouseId, value: count() })
      .from(warehouseCases)
      .where(
        and(
          inArray(warehouseCases.warehouseId, warehouseIds),
          ne(warehouseCases.status, 'BAIXADO'),
        ),
      )
      .groupBy(warehouseCases.warehouseId),
  ]);

  for (const row of assetRows) {
    if (row.warehouseId) assets.set(row.warehouseId, row.value);
  }
  for (const row of caseRows) {
    if (row.warehouseId) cases.set(row.warehouseId, row.value);
  }

  return { assets, cases };
}

function toLocation(
  row: WarehouseBaseRow,
  contacts: WarehouseContactUser[],
  assetCount: number,
  caseCount: number,
): WarehouseLocation {
  return {
    id: row.warehouse.id,
    name: row.warehouse.name,
    city: row.cityName,
    state: row.stateUf,
    addressSummary: formatWarehouseAddress({
      street: row.warehouse.addressStreet,
      number: row.warehouse.addressNumber,
      neighborhood: row.warehouse.addressNeighborhood,
      cityName: row.cityName,
      stateUf: row.stateUf,
    }),
    zipCode: row.warehouse.addressZipCode,
    stateId: row.warehouse.addressStateId,
    stateUf: row.stateUf,
    stateName: row.stateName,
    cityId: row.warehouse.addressCityId,
    cityName: row.cityName,
    street: row.warehouse.addressStreet,
    number: row.warehouse.addressNumber,
    neighborhood: row.warehouse.addressNeighborhood,
    complement: row.warehouse.addressComplement,
    notes: row.warehouse.notes,
    isActive: row.warehouse.isActive,
    contacts,
    assetCount,
    caseCount,
    createdBy: row.warehouse.createdBy
      ? {
          id: row.warehouse.createdBy,
          name: personDisplayName({
            name: row.createdByName,
            tradeName: row.createdByTradeName,
            legalName: row.createdByLegalName,
          }),
        }
      : null,
    createdAt: row.warehouse.createdAt.toISOString(),
    updatedAt: row.warehouse.updatedAt.toISOString(),
  };
}

async function hydrateLocations(rows: WarehouseBaseRow[]): Promise<WarehouseLocation[]> {
  const ids = rows.map((row) => row.warehouse.id);
  const [contactMap, counts] = await Promise.all([
    loadContactsByWarehouse(ids),
    loadEntityCounts(ids),
  ]);

  return rows.map((row) =>
    toLocation(
      row,
      contactMap.get(row.warehouse.id) ?? [],
      counts.assets.get(row.warehouse.id) ?? 0,
      counts.cases.get(row.warehouse.id) ?? 0,
    ),
  );
}

export async function listWarehouseLocations(
  query: WarehouseLocationQuery,
): Promise<WarehouseLocation[]> {
  const conditions = [];
  if (query.isActive === 'true') conditions.push(eq(warehouses.isActive, true));
  if (query.isActive === 'false') conditions.push(eq(warehouses.isActive, false));

  if (query.q) {
    const pattern = `%${query.q}%`;
    conditions.push(
      or(
        ilike(warehouses.name, pattern),
        ilike(cities.name, pattern),
        ilike(warehouses.addressNeighborhood, pattern),
        exists(
          db
            .select({ one: sql`1` })
            .from(warehouseContacts)
            .innerJoin(users, eq(users.id, warehouseContacts.userId))
            .innerJoin(people, eq(people.id, users.personId))
            .where(
              and(
                eq(warehouseContacts.warehouseId, warehouses.id),
                or(
                  ilike(people.name, pattern),
                  ilike(people.tradeName, pattern),
                  ilike(people.legalName, pattern),
                  ilike(users.email, pattern),
                ),
              ),
            ),
        ),
      )!,
    );
  }

  const rows = (await baseWarehouseQuery()
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(warehouses.name))
    .limit(query.limit ?? 100)) as WarehouseBaseRow[];

  return hydrateLocations(rows);
}

export async function getWarehouseLocation(
  warehouseId: string,
): Promise<WarehouseLocation> {
  const rows = (await baseWarehouseQuery()
    .where(eq(warehouses.id, warehouseId))
    .limit(1)) as WarehouseBaseRow[];

  if (!rows[0]) {
    throw new HttpError(
      404,
      'WAREHOUSE_NOT_FOUND',
      'Armazém não encontrado.',
    );
  }

  const [location] = await hydrateLocations(rows);
  if (!location) {
    throw new HttpError(
      404,
      'WAREHOUSE_NOT_FOUND',
      'Armazém não encontrado.',
    );
  }

  return location;
}

async function assertAddressCityState(
  executor: WarehouseDb,
  stateId: number,
  cityId: number,
): Promise<void> {
  const [city] = await executor
    .select({ id: cities.id, stateId: cities.stateId })
    .from(cities)
    .where(eq(cities.id, cityId))
    .limit(1);

  if (!city || city.stateId !== stateId) {
    throw new HttpError(
      400,
      'WAREHOUSE_ADDRESS_CITY_STATE_MISMATCH',
      'A cidade informada não pertence ao estado selecionado.',
    );
  }
}

async function assertNameAvailable(
  executor: WarehouseDb,
  name: string,
  ignoreId?: string,
): Promise<void> {
  const [duplicate] = await executor
    .select({ id: warehouses.id })
    .from(warehouses)
    .where(
      and(
        sql`lower(${warehouses.name}) = lower(${name})`,
        ignoreId ? ne(warehouses.id, ignoreId) : undefined,
      ),
    )
    .limit(1);

  if (duplicate) {
    throw new HttpError(
      409,
      'WAREHOUSE_NAME_ALREADY_EXISTS',
      'Já existe um armazém com este nome.',
    );
  }
}

async function loadValidContactRows(
  executor: WarehouseDb,
  contactUserIds: string[],
): Promise<ContactRow[]> {
  if (contactUserIds.length === 0) return [];

  const rows = (await executor
    .select({
      warehouseId: sql<string>`''`,
      id: users.id,
      email: users.email,
      isActive: users.isActive,
      name: people.name,
      tradeName: people.tradeName,
      legalName: people.legalName,
      phones: people.phones,
    })
    .from(users)
    .innerJoin(people, eq(people.id, users.personId))
    .where(
      and(inArray(users.id, contactUserIds), eq(users.isActive, true)),
    )) as ContactRow[];

  if (rows.length !== contactUserIds.length) {
    throw new HttpError(
      400,
      'WAREHOUSE_CONTACT_INVALID',
      'Um ou mais contatos informados não existem ou estão inativos.',
    );
  }

  return rows;
}

export async function listWarehouseContactOptions(
  query: WarehouseContactOptionsQuery,
): Promise<WarehouseContactUser[]> {
  const conditions = [eq(users.isActive, true)];
  if (query.q) {
    const pattern = `%${query.q}%`;
    conditions.push(
      or(
        ilike(people.name, pattern),
        ilike(people.tradeName, pattern),
        ilike(people.legalName, pattern),
        ilike(users.email, pattern),
      )!,
    );
  }

  const rows = (await db
    .select({
      warehouseId: sql<string>`''`,
      id: users.id,
      email: users.email,
      isActive: users.isActive,
      name: people.name,
      tradeName: people.tradeName,
      legalName: people.legalName,
      phones: people.phones,
    })
    .from(users)
    .innerJoin(people, eq(people.id, users.personId))
    .where(and(...conditions))
    .orderBy(
      sql`coalesce(${people.name}, ${people.tradeName}, ${people.legalName}, '') asc`,
    )
    .limit(query.limit)) as ContactRow[];

  return rows.map(toContact);
}

export async function createWarehouseLocation(
  input: WarehouseLocationCreateRequest,
  actorUserId: string,
): Promise<WarehouseLocation> {
  const warehouseId = await db.transaction(async (tx) => {
    await assertNameAvailable(tx, input.name);
    await assertAddressCityState(tx, input.addressStateId, input.addressCityId);
    const contacts = await loadValidContactRows(tx, input.contactUserIds);

    const [created] = await tx
      .insert(warehouses)
      .values({
        name: input.name,
        addressZipCode: input.addressZipCode ?? null,
        addressStateId: input.addressStateId,
        addressCityId: input.addressCityId,
        addressStreet: input.addressStreet,
        addressNumber: input.addressNumber ?? null,
        addressNeighborhood: input.addressNeighborhood,
        addressComplement: input.addressComplement ?? null,
        notes: input.notes ?? null,
        createdBy: actorUserId,
        updatedAt: new Date(),
      })
      .returning({ id: warehouses.id });

    if (!created) {
      throw new HttpError(
        500,
        'WAREHOUSE_CREATE_FAILED',
        'Não foi possível criar o armazém.',
      );
    }

    if (contacts.length > 0) {
      await tx.insert(warehouseContacts).values(
        contacts.map((contact) => ({
          warehouseId: created.id,
          userId: contact.id,
        })),
      );
    }

    return created.id;
  }).catch((error: unknown) => {
    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(
        409,
        'WAREHOUSE_NAME_ALREADY_EXISTS',
        'Já existe um armazém com este nome.',
      );
    }
    throw error;
  });

  return getWarehouseLocation(warehouseId);
}

export async function updateWarehouseLocation(
  warehouseId: string,
  input: WarehouseLocationUpdateRequest,
): Promise<WarehouseLocation> {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(warehouses)
      .where(eq(warehouses.id, warehouseId))
      .limit(1)
      .for('update');

    if (!existing) {
      throw new HttpError(
        404,
        'WAREHOUSE_NOT_FOUND',
        'Armazém não encontrado.',
      );
    }

    if (input.name !== undefined && input.name !== existing.name) {
      await assertNameAvailable(tx, input.name, warehouseId);
    }

    const nextStateId = input.addressStateId ?? existing.addressStateId;
    const nextCityId = input.addressCityId ?? existing.addressCityId;
    if (
      input.addressStateId !== undefined ||
      input.addressCityId !== undefined
    ) {
      await assertAddressCityState(tx, nextStateId, nextCityId);
    }

    const contacts =
      input.contactUserIds !== undefined
        ? await loadValidContactRows(tx, input.contactUserIds)
        : null;

    await tx
      .update(warehouses)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.addressZipCode !== undefined
          ? { addressZipCode: input.addressZipCode }
          : {}),
        ...(input.addressStateId !== undefined
          ? { addressStateId: input.addressStateId }
          : {}),
        ...(input.addressCityId !== undefined
          ? { addressCityId: input.addressCityId }
          : {}),
        ...(input.addressStreet !== undefined
          ? { addressStreet: input.addressStreet }
          : {}),
        ...(input.addressNumber !== undefined
          ? { addressNumber: input.addressNumber }
          : {}),
        ...(input.addressNeighborhood !== undefined
          ? { addressNeighborhood: input.addressNeighborhood }
          : {}),
        ...(input.addressComplement !== undefined
          ? { addressComplement: input.addressComplement }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(warehouses.id, warehouseId));

    if (contacts !== null) {
      await tx
        .delete(warehouseContacts)
        .where(eq(warehouseContacts.warehouseId, warehouseId));

      if (contacts.length > 0) {
        await tx.insert(warehouseContacts).values(
          contacts.map((contact) => ({
            warehouseId,
            userId: contact.id,
          })),
        );
      }
    }
  }).catch((error: unknown) => {
    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(
        409,
        'WAREHOUSE_NAME_ALREADY_EXISTS',
        'Já existe um armazém com este nome.',
      );
    }
    throw error;
  });

  return getWarehouseLocation(warehouseId);
}

export async function setWarehouseLocationActive(
  warehouseId: string,
  isActive: boolean,
): Promise<WarehouseLocation> {
  const [updated] = await db
    .update(warehouses)
    .set({ isActive, updatedAt: new Date() })
    .where(eq(warehouses.id, warehouseId))
    .returning({ id: warehouses.id });

  if (!updated) {
    throw new HttpError(
      404,
      'WAREHOUSE_NOT_FOUND',
      'Armazém não encontrado.',
    );
  }

  return getWarehouseLocation(warehouseId);
}

export async function assertActiveWarehouse(
  executor: WarehouseDb,
  warehouseId: string,
): Promise<typeof warehouses.$inferSelect> {
  const [warehouse] = await executor
    .select()
    .from(warehouses)
    .where(eq(warehouses.id, warehouseId))
    .limit(1);

  if (!warehouse) {
    throw new HttpError(
      404,
      'WAREHOUSE_NOT_FOUND',
      'Armazém não encontrado.',
    );
  }

  if (!warehouse.isActive) {
    throw new HttpError(
      400,
      'WAREHOUSE_ARCHIVED',
      'Este armazém está arquivado e não pode ser usado em novos vínculos.',
    );
  }

  return warehouse;
}

export async function getWarehouseName(
  executor: WarehouseDb,
  warehouseId: string,
): Promise<string | null> {
  const [warehouse] = await executor
    .select({ name: warehouses.name })
    .from(warehouses)
    .where(eq(warehouses.id, warehouseId))
    .limit(1);
  return warehouse?.name ?? null;
}

export async function deleteWarehouseLocation(
  warehouseId: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const target = await getWarehouseLocation(warehouseId);

  const [[assetUsage], [caseUsage]] = await Promise.all([
    db
      .select({ value: count() })
      .from(warehouseAssets)
      .where(eq(warehouseAssets.warehouseId, warehouseId)),
    db
      .select({ value: count() })
      .from(warehouseCases)
      .where(eq(warehouseCases.warehouseId, warehouseId)),
  ]);

  const parts: string[] = [];
  if (Number(assetUsage?.value ?? 0) > 0) {
    parts.push(`${Number(assetUsage?.value ?? 0)} equipamento(s)`);
  }
  if (Number(caseUsage?.value ?? 0) > 0) {
    parts.push(`${Number(caseUsage?.value ?? 0)} case(s)`);
  }

  if (parts.length > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir o armazém '${target.name}' porque existem ${parts.join(' e ')} vinculado(s). Transfira ou desvincule esses itens antes de excluir.`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx
        .delete(warehouseContacts)
        .where(eq(warehouseContacts.warehouseId, warehouseId));
      await tx.delete(warehouses).where(eq(warehouses.id, warehouseId));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'warehouses',
        entityType: 'warehouse',
        entityId: target.id,
        snapshot: {
          id: target.id,
          name: target.name,
          cityName: target.cityName,
          stateUf: target.stateUf,
          contacts: target.contacts.map((c) => c.name),
        },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o armazém '${target.name}' porque existem itens vinculados a ele.`,
      );
    }
    throw error;
  }
}
