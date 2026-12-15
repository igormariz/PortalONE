import {
  getPersonDisplayName,
  onlyDigits,
  type LinkedUserSummary,
  type PeopleQuery,
  type PeopleResponse,
  type Person,
  type PersonCategory,
  type PersonCreateRequest,
  type PersonDocumentLookup,
  type PersonListItem,
  type PersonUpdateRequest,
} from '@portalone/shared';
import {
  and,
  asc,
  count,
  eq,
  exists,
  getTableColumns,
  ilike,
  inArray,
  ne,
  notExists,
  or,
  sql,
} from 'drizzle-orm';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { db } from '../../db/client.js';
import {
  cities,
  events,
  people,
  personCategories,
  personCategoryLinks,
  states,
  users,
  type NewPerson,
} from '../../db/schema/index.js';
import { compareCatalogReferenceNamesPtBr } from '../../lib/catalog-reference.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import { validateCityStatePair } from '../locations/locations.service.js';

const PERSON_SELECT = {
  ...getTableColumns(people),
  stateUf: states.uf,
  stateName: states.name,
  cityName: cities.name,
} as const;

type PersonRow = typeof people.$inferSelect & {
  stateUf: string | null;
  stateName: string | null;
  cityName: string | null;
};

function toCategory(row: typeof personCategories.$inferSelect): PersonCategory {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    isSystem: row.isSystem,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function getLinkedUsersByPersonIds(
  personIds: string[],
): Promise<Map<string, LinkedUserSummary>> {
  const result = new Map<string, LinkedUserSummary>();

  if (personIds.length === 0) {
    return result;
  }

  const rows = await db
    .select({
      personId: users.personId,
      id: users.id,
      email: users.email,
      isActive: users.isActive,
    })
    .from(users)
    .where(inArray(users.personId, personIds));

  for (const row of rows) {
    result.set(row.personId, {
      id: row.id,
      email: row.email,
      isActive: row.isActive,
    });
  }

  return result;
}

async function getCategoriesByPersonIds(
  personIds: string[],
): Promise<Map<string, PersonCategory[]>> {
  const result = new Map<string, PersonCategory[]>();

  if (personIds.length === 0) {
    return result;
  }

  const rows = await db
    .select({
      personId: personCategoryLinks.personId,
      category: personCategories,
    })
    .from(personCategoryLinks)
    .innerJoin(
      personCategories,
      eq(personCategories.id, personCategoryLinks.categoryId),
    )
    .where(inArray(personCategoryLinks.personId, personIds))
    .orderBy(asc(personCategories.sortOrder), asc(personCategories.name));

  for (const row of rows) {
    const list = result.get(row.personId) ?? [];
    list.push(toCategory(row.category));
    result.set(row.personId, list);
  }

  for (const list of result.values()) {
    list.sort(compareCatalogReferenceNamesPtBr);
  }

  return result;
}

function toPersonListItem(
  row: PersonRow,
  categories: PersonCategory[],
  linkedUser: LinkedUserSummary | undefined,
  includeLinkedUser: boolean,
): PersonListItem {
  return {
    id: row.id,
    isPf: row.isPf,
    isPj: row.isPj,
    isActive: row.isActive,
    name: row.name,
    tradeName: row.tradeName,
    legalName: row.legalName,
    cpf: row.cpf,
    cnpj: row.cnpj,
    email: row.email,
    phones: row.phones,
    displayName: getPersonDisplayName(row),
    categories,
    hasSystemUser: Boolean(linkedUser),
    linkedUser: includeLinkedUser ? (linkedUser ?? null) : null,
    addressStateId: row.addressStateId,
    addressStateUf: row.stateUf,
    addressStateName: row.stateName,
    addressCityId: row.addressCityId,
    addressCityName: row.cityName,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toPerson(
  row: PersonRow,
  categories: PersonCategory[],
  linkedUser: LinkedUserSummary | undefined,
  includeLinkedUser: boolean,
): Person {
  return {
    ...toPersonListItem(row, categories, linkedUser, includeLinkedUser),
    birthDate: row.birthDate,
    professionRole: row.professionRole,
    stateRegistration: row.stateRegistration,
    municipalRegistration: row.municipalRegistration,
    isSimplesNacional: row.isSimplesNacional,
    businessActivity: row.businessActivity,
    legalRepName: row.legalRepName,
    legalRepCpf: row.legalRepCpf,
    legalRepEmail: row.legalRepEmail,
    legalRepPhone: row.legalRepPhone,
    legalRepRole: row.legalRepRole,
    websiteSocial: row.websiteSocial,
    pixKeys: row.pixKeys,
    extraContacts: row.extraContacts,
    addressZipCode: row.addressZipCode,
    addressStreet: row.addressStreet,
    addressNumber: row.addressNumber,
    addressComplement: row.addressComplement,
    addressNeighborhood: row.addressNeighborhood,
    notes: row.notes,
    createdBy: row.createdBy,
  };
}

async function assertCategoriesExist(categoryIds: string[]): Promise<void> {
  if (categoryIds.length === 0) {
    return;
  }

  const existing = await db
    .select({ id: personCategories.id })
    .from(personCategories)
    .where(inArray(personCategories.id, categoryIds));

  if (existing.length !== categoryIds.length) {
    throw new HttpError(
      400,
      'INVALID_CATEGORIES',
      'Uma ou mais classificações informadas não existem.',
    );
  }
}

function toDocumentLookup(row: PersonRow): PersonDocumentLookup {
  return {
    id: row.id,
    displayName: getPersonDisplayName(row),
    name: row.name,
    legalName: row.legalName,
    tradeName: row.tradeName,
    isPf: row.isPf,
    isPj: row.isPj,
    cpf: row.cpf,
    cnpj: row.cnpj,
    email: row.email,
    phones: row.phones,
    cityName: row.cityName,
    stateUf: row.stateUf,
  };
}

async function findDuplicateDocument(
  cpf: string | null,
  cnpj: string | null,
  excludingPersonId?: string,
): Promise<{ field: 'cpf' | 'cnpj'; person: PersonDocumentLookup } | null> {
  if (cpf) {
    const [existingCpf] = await db
      .select(PERSON_SELECT)
      .from(people)
      .leftJoin(states, eq(states.id, people.addressStateId))
      .leftJoin(cities, eq(cities.id, people.addressCityId))
      .where(
        excludingPersonId
          ? and(eq(people.cpf, cpf), ne(people.id, excludingPersonId))
          : eq(people.cpf, cpf),
      )
      .limit(1);

    if (existingCpf) {
      return { field: 'cpf', person: toDocumentLookup(existingCpf) };
    }
  }

  if (cnpj) {
    const [existingCnpj] = await db
      .select(PERSON_SELECT)
      .from(people)
      .leftJoin(states, eq(states.id, people.addressStateId))
      .leftJoin(cities, eq(cities.id, people.addressCityId))
      .where(
        excludingPersonId
          ? and(eq(people.cnpj, cnpj), ne(people.id, excludingPersonId))
          : eq(people.cnpj, cnpj),
      )
      .limit(1);

    if (existingCnpj) {
      return { field: 'cnpj', person: toDocumentLookup(existingCnpj) };
    }
  }

  return null;
}

async function assertDocumentAvailable(
  cpf: string | null,
  cnpj: string | null,
  excludingPersonId?: string,
): Promise<void> {
  const duplicate = await findDuplicateDocument(cpf, cnpj, excludingPersonId);

  if (!duplicate) return;

  throw new HttpError(
    409,
    'PERSON_DOCUMENT_DUPLICATE',
    duplicate.field === 'cpf'
      ? 'Já existe um cadastro com este CPF.'
      : 'Já existe um cadastro com este CNPJ.',
    {
      field: duplicate.field,
      existingPerson: duplicate.person,
    },
  );
}

export async function lookupPersonByDocument(
  cpf: string | null,
  cnpj: string | null,
): Promise<PersonDocumentLookup | null> {
  const duplicate = await findDuplicateDocument(cpf, cnpj);
  return duplicate?.person ?? null;
}

export type PeopleReadOptions = {
  includeLinkedUser?: boolean;
};

export async function listPeople(
  query: PeopleQuery,
  options: PeopleReadOptions = {},
): Promise<PeopleResponse> {
  const conditions = [];

  if (query.q) {
    const pattern = `%${query.q}%`;
    const digits = onlyDigits(query.q);
    const searchConditions = [
      ilike(people.name, pattern),
      ilike(people.tradeName, pattern),
      ilike(people.legalName, pattern),
      ilike(people.email, pattern),
      ilike(people.cpf, pattern),
      ilike(people.cnpj, pattern),
    ];

    if (digits.length > 0) {
      const digitPattern = `%${digits}%`;
      searchConditions.push(ilike(people.cpf, digitPattern), ilike(people.cnpj, digitPattern));
    }

    const search = or(...searchConditions);
    if (search) {
      conditions.push(search);
    }
  }

  if (query.profileFilter === 'PF') {
    conditions.push(eq(people.isPf, true));
  } else if (query.profileFilter === 'PJ') {
    conditions.push(eq(people.isPj, true));
  }

  if (query.categorySlug) {
    conditions.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(personCategoryLinks)
          .innerJoin(
            personCategories,
            eq(personCategories.id, personCategoryLinks.categoryId),
          )
          .where(
            and(
              eq(personCategoryLinks.personId, people.id),
              eq(personCategories.slug, query.categorySlug),
            ),
          ),
      ),
    );
  }

  if (query.isActive !== undefined) {
    conditions.push(eq(people.isActive, query.isActive));
  }

  if (query.withoutUser) {
    conditions.push(
      notExists(
        db
          .select({ one: sql`1` })
          .from(users)
          .where(eq(users.personId, people.id)),
      ),
    );
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.pageSize;

  const totalRow = await db.select({ value: count() }).from(people).where(where);
  const total = totalRow[0]?.value ?? 0;

  const rows = await db
    .select(PERSON_SELECT)
    .from(people)
    .leftJoin(states, eq(states.id, people.addressStateId))
    .leftJoin(cities, eq(cities.id, people.addressCityId))
    .where(where)
    .orderBy(sql`coalesce(${people.tradeName}, ${people.name}, ${people.legalName}, '') asc`)
    .limit(query.pageSize)
    .offset(offset);

  const [categoriesByPerson, linkedUsersByPerson] = await Promise.all([
    getCategoriesByPersonIds(rows.map((row) => row.id)),
    getLinkedUsersByPersonIds(rows.map((row) => row.id)),
  ]);

  return {
    items: rows.map((row) =>
      toPersonListItem(
        row,
        categoriesByPerson.get(row.id) ?? [],
        linkedUsersByPerson.get(row.id),
        options.includeLinkedUser ?? false,
      ),
    ),
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
  };
}

export async function getPersonById(
  personId: string,
  options: PeopleReadOptions = {},
): Promise<Person | null> {
  const [row] = await db
    .select(PERSON_SELECT)
    .from(people)
    .leftJoin(states, eq(states.id, people.addressStateId))
    .leftJoin(cities, eq(cities.id, people.addressCityId))
    .where(eq(people.id, personId))
    .limit(1);

  if (!row) {
    return null;
  }

  const [categoriesByPerson, linkedUsersByPerson] = await Promise.all([
    getCategoriesByPersonIds([row.id]),
    getLinkedUsersByPersonIds([row.id]),
  ]);

  return toPerson(
    row,
    categoriesByPerson.get(row.id) ?? [],
    linkedUsersByPerson.get(row.id),
    options.includeLinkedUser ?? false,
  );
}

export async function createPerson(
  input: PersonCreateRequest,
  actorUserId: string,
): Promise<Person> {
  await validateCityStatePair(input.addressStateId, input.addressCityId);
  await assertCategoriesExist(input.categoryIds);
  await assertDocumentAvailable(input.cpf, input.cnpj);

  let createdId: string | undefined;

  try {
    await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(people)
        .values({
          isPf: input.isPf,
          isPj: input.isPj,
          isActive: input.isActive,
          name: input.name,
          cpf: input.cpf,
          birthDate: input.birthDate,
          professionRole: input.professionRole,
          tradeName: input.tradeName,
          legalName: input.legalName,
          cnpj: input.cnpj,
          stateRegistration: input.stateRegistration,
          municipalRegistration: input.municipalRegistration,
          isSimplesNacional: input.isSimplesNacional,
          businessActivity: input.businessActivity,
          legalRepName: input.legalRepName,
          legalRepCpf: input.legalRepCpf,
          legalRepEmail: input.legalRepEmail,
          legalRepPhone: input.legalRepPhone,
          legalRepRole: input.legalRepRole,
          email: input.email,
          phones: input.phones,
          pixKeys: input.pixKeys,
          websiteSocial: input.websiteSocial,
          addressZipCode: input.addressZipCode,
          addressStreet: input.addressStreet,
          addressNumber: input.addressNumber,
          addressComplement: input.addressComplement,
          addressNeighborhood: input.addressNeighborhood,
          addressStateId: input.addressStateId,
          addressCityId: input.addressCityId,
          extraContacts: input.extraContacts,
          notes: input.notes,
          createdBy: actorUserId,
        })
        .returning({ id: people.id });

      if (!created) {
        throw new Error('Unable to create person');
      }

      createdId = created.id;

      if (input.categoryIds.length > 0) {
        await tx.insert(personCategoryLinks).values(
          input.categoryIds.map((categoryId) => ({
            personId: created.id,
            categoryId,
          })),
        );
      }
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23505') {
      const duplicate = await findDuplicateDocument(input.cpf, input.cnpj);

      if (duplicate) {
        throw new HttpError(
          409,
          'PERSON_DOCUMENT_DUPLICATE',
          duplicate.field === 'cpf'
            ? 'Já existe um cadastro com este CPF.'
            : 'Já existe um cadastro com este CNPJ.',
          { field: duplicate.field, existingPerson: duplicate.person },
        );
      }

      throw new HttpError(
        409,
        'DOCUMENT_IN_USE',
        'CPF ou CNPJ já cadastrado para outra pessoa.',
      );
    }

    throw error;
  }

  if (!createdId) {
    throw new Error('Person was not created');
  }

  const created = await getPersonById(createdId);

  if (!created) {
    throw new Error('Created person could not be loaded');
  }

  return created;
}

export async function updatePerson(
  personId: string,
  input: PersonUpdateRequest,
): Promise<Person> {
  const existing = await getPersonById(personId);

  if (!existing) {
    throw new HttpError(404, 'PERSON_NOT_FOUND', 'Pessoa não encontrada.');
  }

  const resultingIsPf = input.isPf ?? existing.isPf;
  const resultingIsPj = input.isPj ?? existing.isPj;
  const resultingName = input.name !== undefined ? input.name : existing.name;
  const resultingTradeName =
    input.tradeName !== undefined ? input.tradeName : existing.tradeName;
  const resultingLegalName =
    input.legalName !== undefined ? input.legalName : existing.legalName;
  const resultingStateId =
    input.addressStateId !== undefined
      ? input.addressStateId
      : existing.addressStateId;
  const resultingCityId =
    input.addressCityId !== undefined ? input.addressCityId : existing.addressCityId;

  if (!resultingIsPf && !resultingIsPj) {
    throw new HttpError(400, 'INVALID_PROFILE', 'Selecione ao menos PF ou PJ.');
  }

  if (resultingIsPf && !resultingName) {
    throw new HttpError(
      400,
      'PF_NAME_REQUIRED',
      'Nome é obrigatório para pessoa física.',
    );
  }

  if (resultingIsPj && !resultingTradeName && !resultingLegalName) {
    throw new HttpError(
      400,
      'PJ_NAME_REQUIRED',
      'Informe o nome fantasia ou a razão social da pessoa jurídica.',
    );
  }

  await validateCityStatePair(resultingStateId, resultingCityId);

  if (input.categoryIds !== undefined) {
    await assertCategoriesExist(input.categoryIds);
  }

  const resultingCpf = input.cpf !== undefined ? input.cpf : existing.cpf;
  const resultingCnpj = input.cnpj !== undefined ? input.cnpj : existing.cnpj;
  await assertDocumentAvailable(resultingCpf, resultingCnpj, personId);

  const now = new Date();
  const updates: Partial<NewPerson> = {
    isPf: resultingIsPf,
    isPj: resultingIsPj,
    updatedAt: now,
  };

  if (input.name !== undefined) updates.name = input.name;
  if (input.cpf !== undefined) updates.cpf = input.cpf;
  if (input.birthDate !== undefined) updates.birthDate = input.birthDate;
  if (input.professionRole !== undefined) updates.professionRole = input.professionRole;
  if (input.tradeName !== undefined) updates.tradeName = input.tradeName;
  if (input.legalName !== undefined) updates.legalName = input.legalName;
  if (input.cnpj !== undefined) updates.cnpj = input.cnpj;
  if (input.stateRegistration !== undefined) {
    updates.stateRegistration = input.stateRegistration;
  }
  if (input.municipalRegistration !== undefined) {
    updates.municipalRegistration = input.municipalRegistration;
  }
  if (input.isSimplesNacional !== undefined) {
    updates.isSimplesNacional = input.isSimplesNacional;
  }
  if (input.businessActivity !== undefined) {
    updates.businessActivity = input.businessActivity;
  }
  if (input.legalRepName !== undefined) updates.legalRepName = input.legalRepName;
  if (input.legalRepCpf !== undefined) updates.legalRepCpf = input.legalRepCpf;
  if (input.legalRepEmail !== undefined) updates.legalRepEmail = input.legalRepEmail;
  if (input.legalRepPhone !== undefined) updates.legalRepPhone = input.legalRepPhone;
  if (input.legalRepRole !== undefined) updates.legalRepRole = input.legalRepRole;
  if (input.email !== undefined) updates.email = input.email;
  if (input.phones !== undefined) updates.phones = input.phones;
  if (input.pixKeys !== undefined) updates.pixKeys = input.pixKeys;
  if (input.websiteSocial !== undefined) updates.websiteSocial = input.websiteSocial;
  if (input.addressZipCode !== undefined) updates.addressZipCode = input.addressZipCode;
  if (input.addressStreet !== undefined) updates.addressStreet = input.addressStreet;
  if (input.addressNumber !== undefined) updates.addressNumber = input.addressNumber;
  if (input.addressComplement !== undefined) {
    updates.addressComplement = input.addressComplement;
  }
  if (input.addressNeighborhood !== undefined) {
    updates.addressNeighborhood = input.addressNeighborhood;
  }
  if (input.addressStateId !== undefined) {
    updates.addressStateId = input.addressStateId;
  }
  if (input.addressCityId !== undefined) updates.addressCityId = input.addressCityId;
  if (input.extraContacts !== undefined) updates.extraContacts = input.extraContacts;
  if (input.notes !== undefined) updates.notes = input.notes;
  if (input.isActive !== undefined) updates.isActive = input.isActive;

  try {
    await db.transaction(async (tx) => {
      await tx.update(people).set(updates).where(eq(people.id, personId));

      if (input.categoryIds !== undefined) {
        await tx
          .delete(personCategoryLinks)
          .where(eq(personCategoryLinks.personId, personId));

        if (input.categoryIds.length > 0) {
          await tx.insert(personCategoryLinks).values(
            input.categoryIds.map((categoryId) => ({
              personId,
              categoryId,
            })),
          );
        }
      }
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23505') {
      const duplicate = await findDuplicateDocument(
        resultingCpf,
        resultingCnpj,
        personId,
      );

      if (duplicate) {
        throw new HttpError(
          409,
          'PERSON_DOCUMENT_DUPLICATE',
          duplicate.field === 'cpf'
            ? 'Já existe um cadastro com este CPF.'
            : 'Já existe um cadastro com este CNPJ.',
          { field: duplicate.field, existingPerson: duplicate.person },
        );
      }

      throw new HttpError(
        409,
        'DOCUMENT_IN_USE',
        'CPF ou CNPJ já cadastrado para outra pessoa.',
      );
    }

    throw error;
  }

  const updated = await getPersonById(personId);

  if (!updated) {
    throw new Error('Updated person could not be loaded');
  }

  return updated;
}

export async function deletePerson(
  personId: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const target = await getPersonById(personId, { includeLinkedUser: true });

  if (!target) {
    throw new HttpError(404, 'PERSON_NOT_FOUND', 'Pessoa não encontrada.');
  }

  const [[userLink], [eventLink]] = await Promise.all([
    db
      .select({ value: count() })
      .from(users)
      .where(eq(users.personId, personId)),
    db
      .select({ value: count() })
      .from(events)
      .where(
        or(eq(events.clientPersonId, personId), eq(events.agencyPersonId, personId)),
      ),
  ]);

  const reasons: string[] = [];
  if (Number(userLink?.value ?? 0) > 0) {
    reasons.push('uma conta de usuário vinculada');
  }
  if (Number(eventLink?.value ?? 0) > 0) {
    reasons.push(`${Number(eventLink?.value ?? 0)} evento(s) vinculado(s)`);
  }

  if (reasons.length > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir '${target.displayName}' porque possui ${reasons.join(' e ')}. Remova ou transfira esses vínculos antes de excluir.`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx.delete(people).where(eq(people.id, personId));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'people',
        entityType: 'person',
        entityId: target.id,
        snapshot: {
          id: target.id,
          displayName: target.displayName,
          isPf: target.isPf,
          isPj: target.isPj,
          cpf: target.cpf,
          cnpj: target.cnpj,
          email: target.email,
        },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir '${target.displayName}' porque existem registros vinculados a esta pessoa.`,
      );
    }
    throw error;
  }
}
