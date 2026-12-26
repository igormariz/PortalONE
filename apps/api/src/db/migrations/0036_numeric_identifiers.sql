-- 0036: padronização de códigos identificadores (Armazém numérico único, Eventos E00001, Leads L00001).
-- A migration é aplicada uma única vez pelo runner do Drizzle; o backfill abaixo é determinístico e seguro
-- tanto para banco vazio quanto para banco já populado com códigos legados.

-- 1) Contador único e compartilhado do Armazém (Cases + Unidades + Kits).
DROP TABLE "warehouse_code_counters";--> statement-breakpoint
CREATE TABLE "warehouse_code_counters" (
  "scope" text PRIMARY KEY NOT NULL,
  "last_number" integer DEFAULT 0 NOT NULL,
  CONSTRAINT "warehouse_code_counters_scope_check" CHECK ("scope" = 'WAREHOUSE'),
  CONSTRAINT "warehouse_code_counters_last_number_check" CHECK ("last_number" >= 0)
);--> statement-breakpoint

-- 2) Código dos Kits (warehouse_bundles): adiciona inicialmente nullable para permitir o backfill.
ALTER TABLE "warehouse_bundles" ADD COLUMN "code" text;--> statement-breakpoint

-- 3) Renumera eventos e leads em ordem determinística antes de gerar os códigos E/L.
WITH ordered AS (
  SELECT "id", row_number() OVER (ORDER BY "created_at" ASC, "id" ASC) AS "rn"
  FROM "events"
)
UPDATE "events" AS "e"
SET "event_number" = -("ordered"."rn"::int)
FROM "ordered"
WHERE "e"."id" = "ordered"."id";--> statement-breakpoint
WITH ordered AS (
  SELECT "id", row_number() OVER (ORDER BY "created_at" ASC, "id" ASC) AS "rn"
  FROM "events"
)
UPDATE "events" AS "e"
SET "event_number" = "ordered"."rn"::int
FROM "ordered"
WHERE "e"."id" = "ordered"."id";--> statement-breakpoint

WITH ordered AS (
  SELECT "id", row_number() OVER (ORDER BY "created_at" ASC, "id" ASC) AS "rn"
  FROM "crm_leads"
)
UPDATE "crm_leads" AS "l"
SET "lead_number" = -("ordered"."rn"::int)
FROM "ordered"
WHERE "l"."id" = "ordered"."id";--> statement-breakpoint
WITH ordered AS (
  SELECT "id", row_number() OVER (ORDER BY "created_at" ASC, "id" ASC) AS "rn"
  FROM "crm_leads"
)
UPDATE "crm_leads" AS "l"
SET "lead_number" = "ordered"."rn"::int
FROM "ordered"
WHERE "l"."id" = "ordered"."id";--> statement-breakpoint

-- 4) Backfill do Armazém em sequência única: warehouse_cases -> warehouse_assets -> warehouse_bundles.
-- Fase temporária para liberar as constraints UNIQUE sem colisão.
UPDATE "warehouse_cases"
SET "case_code" = '__case_tmp__' || "id"::text;--> statement-breakpoint
UPDATE "warehouse_assets"
SET "asset_code" = '__asset_tmp__' || "id"::text;--> statement-breakpoint
UPDATE "warehouse_bundles"
SET "code" = '__bundle_tmp__' || "id"::text;--> statement-breakpoint

WITH ordered AS (
  SELECT "id", row_number() OVER (ORDER BY "created_at" ASC, "id" ASC) AS "rn"
  FROM "warehouse_cases"
)
UPDATE "warehouse_cases" AS "c"
SET "case_code" = lpad(
  "ordered"."rn"::text,
  greatest(5, length("ordered"."rn"::text)),
  '0'
)
FROM "ordered"
WHERE "c"."id" = "ordered"."id";--> statement-breakpoint

WITH offsets AS (
  SELECT count(*)::bigint AS "base" FROM "warehouse_cases"
),
ordered AS (
  SELECT "id", row_number() OVER (ORDER BY "created_at" ASC, "id" ASC) AS "rn"
  FROM "warehouse_assets"
)
UPDATE "warehouse_assets" AS "a"
SET "asset_code" = lpad(
  ("offsets"."base" + "ordered"."rn")::text,
  greatest(5, length(("offsets"."base" + "ordered"."rn")::text)),
  '0'
)
FROM "ordered"
CROSS JOIN "offsets"
WHERE "a"."id" = "ordered"."id";--> statement-breakpoint

WITH offsets AS (
  SELECT (
    (SELECT count(*) FROM "warehouse_cases") +
    (SELECT count(*) FROM "warehouse_assets")
  )::bigint AS "base"
),
ordered AS (
  SELECT "id", row_number() OVER (ORDER BY "created_at" ASC, "id" ASC) AS "rn"
  FROM "warehouse_bundles"
)
UPDATE "warehouse_bundles" AS "b"
SET "code" = lpad(
  ("offsets"."base" + "ordered"."rn")::text,
  greatest(5, length(("offsets"."base" + "ordered"."rn")::text)),
  '0'
)
FROM "ordered"
CROSS JOIN "offsets"
WHERE "b"."id" = "ordered"."id";--> statement-breakpoint

INSERT INTO "warehouse_code_counters" ("scope", "last_number")
VALUES (
  'WAREHOUSE',
  (
    (SELECT count(*) FROM "warehouse_cases") +
    (SELECT count(*) FROM "warehouse_assets") +
    (SELECT count(*) FROM "warehouse_bundles")
  )::int
);--> statement-breakpoint

-- Atualiza snapshots de código em listas de equipamentos (QR/conferência).
UPDATE "event_equipment_list_item_units" AS "u"
SET "unit_code" = COALESCE(
  (
    SELECT "c"."case_code"
    FROM "warehouse_cases" AS "c"
    WHERE "c"."id" = "u"."physical_case_id"
  ),
  (
    SELECT "a"."asset_code"
    FROM "warehouse_assets" AS "a"
    WHERE "a"."id" = "u"."equipment_unit_id"
  ),
  "u"."unit_code"
);--> statement-breakpoint

-- 5) Colunas geradas de código de Eventos/Leads e sincronização das sequências.
ALTER TABLE "crm_leads" ADD COLUMN "lead_code" text GENERATED ALWAYS AS ('L' || lpad("lead_number"::text, greatest(5, length("lead_number"::text)), '0')) STORED NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "event_code" text GENERATED ALWAYS AS ('E' || lpad("event_number"::text, greatest(5, length("event_number"::text)), '0')) STORED NOT NULL;--> statement-breakpoint

SELECT setval(
  'public.events_event_number_seq'::regclass,
  GREATEST(COALESCE((SELECT MAX("event_number") FROM "events"), 0), 1),
  EXISTS (SELECT 1 FROM "events")
);--> statement-breakpoint
SELECT setval(
  'public.crm_leads_lead_number_seq'::regclass,
  GREATEST(COALESCE((SELECT MAX("lead_number") FROM "crm_leads"), 0), 1),
  EXISTS (SELECT 1 FROM "crm_leads")
);--> statement-breakpoint

-- 6) Constraints finais de unicidade/formatação.
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_lead_code_unique" UNIQUE("lead_code");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_event_code_unique" UNIQUE("event_code");--> statement-breakpoint
ALTER TABLE "warehouse_bundles" ALTER COLUMN "code" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "warehouse_bundles" ADD CONSTRAINT "warehouse_bundles_code_unique" UNIQUE("code");--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_lead_code_format" CHECK ("crm_leads"."lead_code" ~ '^L[0-9]{5,}$');--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_event_code_format" CHECK ("events"."event_code" ~ '^E[0-9]{5,}$');--> statement-breakpoint
ALTER TABLE "warehouse_assets" ADD CONSTRAINT "warehouse_assets_asset_code_format" CHECK ("warehouse_assets"."asset_code" ~ '^[0-9]{5,}$');--> statement-breakpoint
ALTER TABLE "warehouse_bundles" ADD CONSTRAINT "warehouse_bundles_code_format" CHECK ("warehouse_bundles"."code" ~ '^[0-9]{5,}$');--> statement-breakpoint
ALTER TABLE "warehouse_cases" ADD CONSTRAINT "warehouse_cases_case_code_format" CHECK ("warehouse_cases"."case_code" ~ '^[0-9]{5,}$');--> statement-breakpoint