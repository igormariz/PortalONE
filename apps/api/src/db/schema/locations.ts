import { index, integer, pgTable, text, varchar } from 'drizzle-orm/pg-core';

export const states = pgTable('states', {
  id: integer('id').primaryKey(),
  uf: varchar('uf', { length: 2 }).notNull().unique(),
  name: text('name').notNull(),
});

export const cities = pgTable(
  'cities',
  {
    id: integer('id').primaryKey(),
    stateId: integer('state_id')
      .notNull()
      .references(() => states.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
  },
  (table) => [index('cities_state_id_name_idx').on(table.stateId, table.name)],
);

export type State = typeof states.$inferSelect;
export type City = typeof cities.$inferSelect;
