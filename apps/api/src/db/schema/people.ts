import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { cities, states } from './locations.js';
import { personCategories } from './settings.js';

export type PersonPhone = {
  number: string;
  label?: string;
};

export type PersonPixKey = {
  type?: 'cpf' | 'cnpj' | 'email' | 'phone' | 'random';
  key: string;
  label?: string;
};

export type PersonExtraContact = {
  id: string;
  name: string;
  role?: string;
  email?: string;
  phones: string[];
};

export const people = pgTable(
  'people',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    isPf: boolean('is_pf').notNull().default(true),
    isPj: boolean('is_pj').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),

    name: text('name'),
    cpf: text('cpf'),
    birthDate: date('birth_date', { mode: 'string' }),
    professionRole: text('profession_role'),

    tradeName: text('trade_name'),
    legalName: text('legal_name'),
    cnpj: text('cnpj'),
    stateRegistration: text('state_registration'),
    municipalRegistration: text('municipal_registration'),
    isSimplesNacional: boolean('is_simples_nacional'),
    businessActivity: text('business_activity'),

    legalRepName: text('legal_rep_name'),
    legalRepCpf: text('legal_rep_cpf'),
    legalRepEmail: text('legal_rep_email'),
    legalRepPhone: text('legal_rep_phone'),
    legalRepRole: text('legal_rep_role'),

    email: text('email'),
    phones: jsonb('phones').$type<PersonPhone[]>().notNull().default(sql`'[]'::jsonb`),
    pixKeys: jsonb('pix_keys').$type<PersonPixKey[]>().notNull().default(sql`'[]'::jsonb`),
    websiteSocial: text('website_social'),

    addressZipCode: text('address_zip_code'),
    addressStreet: text('address_street'),
    addressNumber: text('address_number'),
    addressComplement: text('address_complement'),
    addressNeighborhood: text('address_neighborhood'),
    addressStateId: integer('address_state_id').references(() => states.id, {
      onDelete: 'restrict',
    }),
    addressCityId: integer('address_city_id').references(() => cities.id, {
      onDelete: 'restrict',
    }),

    extraContacts: jsonb('extra_contacts')
      .$type<PersonExtraContact[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),

    notes: text('notes'),
    createdBy: uuid('created_by').references((): AnyPgColumn => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('people_profile_check', sql`${table.isPf} = true OR ${table.isPj} = true`),
    uniqueIndex('people_cpf_unique')
      .on(table.cpf)
      .where(sql`${table.cpf} is not null`),
    uniqueIndex('people_cnpj_unique')
      .on(table.cnpj)
      .where(sql`${table.cnpj} is not null`),
    index('people_active_idx').on(table.isActive),
    index('people_display_name_idx').on(table.tradeName, table.name, table.legalName),
  ],
);

export const personCategoryLinks = pgTable(
  'person_category_links',
  {
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => personCategories.id, { onDelete: 'restrict' }),
  },
  (table) => [
    primaryKey({ columns: [table.personId, table.categoryId] }),
    index('person_category_links_category_id_idx').on(table.categoryId),
  ],
);

export type Person = typeof people.$inferSelect;
export type NewPerson = typeof people.$inferInsert;
