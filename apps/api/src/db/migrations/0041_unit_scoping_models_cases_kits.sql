DROP INDEX IF EXISTS "warehouse_bundles_name_unique";--> statement-breakpoint
ALTER TABLE "warehouse_bundles" ADD COLUMN IF NOT EXISTS "warehouse_id" uuid;--> statement-breakpoint
ALTER TABLE "warehouse_case_models" ADD COLUMN IF NOT EXISTS "warehouse_id" uuid;--> statement-breakpoint
ALTER TABLE "warehouse_item_models" ADD COLUMN IF NOT EXISTS "warehouse_id" uuid;--> statement-breakpoint
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM "pg_constraint" WHERE "conname" = 'warehouse_bundles_warehouse_id_warehouses_id_fk'
	) THEN
		ALTER TABLE "warehouse_bundles" ADD CONSTRAINT "warehouse_bundles_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE restrict ON UPDATE no action;
	END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM "pg_constraint" WHERE "conname" = 'warehouse_case_models_warehouse_id_warehouses_id_fk'
	) THEN
		ALTER TABLE "warehouse_case_models" ADD CONSTRAINT "warehouse_case_models_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE restrict ON UPDATE no action;
	END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM "pg_constraint" WHERE "conname" = 'warehouse_item_models_warehouse_id_warehouses_id_fk'
	) THEN
		ALTER TABLE "warehouse_item_models" ADD CONSTRAINT "warehouse_item_models_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE restrict ON UPDATE no action;
	END IF;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "warehouse_bundles_warehouse_name_unique" ON "warehouse_bundles" USING btree ("warehouse_id",lower("name"));--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "warehouse_bundles_warehouse_id_idx" ON "warehouse_bundles" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "warehouse_case_models_warehouse_id_idx" ON "warehouse_case_models" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "warehouse_item_models_warehouse_id_idx" ON "warehouse_item_models" USING btree ("warehouse_id");--> statement-breakpoint
-- Backfill idempotente por unidade:
-- 1) Modelos de equipamento herdam a unidade predominante dos equipamentos físicos vinculados.
UPDATE "warehouse_item_models" AS "m"
SET "warehouse_id" = "ranked"."warehouse_id"
FROM (
	SELECT "item_model_id", "warehouse_id"
	FROM (
		SELECT "a"."item_model_id", COALESCE("c"."warehouse_id", "a"."warehouse_id") AS "warehouse_id",
			row_number() OVER (
				PARTITION BY "a"."item_model_id"
				ORDER BY count(*) DESC, min("a"."created_at") ASC, COALESCE("c"."warehouse_id", "a"."warehouse_id") ASC
			) AS "rn"
		FROM "warehouse_assets" AS "a"
		LEFT JOIN "warehouse_cases" AS "c" ON "c"."id" = "a"."case_id"
		WHERE "a"."item_model_id" IS NOT NULL AND COALESCE("c"."warehouse_id", "a"."warehouse_id") IS NOT NULL
		GROUP BY "a"."item_model_id", COALESCE("c"."warehouse_id", "a"."warehouse_id")
	) AS "numbered"
	WHERE "numbered"."rn" = 1
) AS "ranked"
WHERE "m"."id" = "ranked"."item_model_id" AND "m"."warehouse_id" IS NULL;--> statement-breakpoint
-- 2) Modelos de case herdam a unidade predominante dos cases físicos vinculados.
UPDATE "warehouse_case_models" AS "cm"
SET "warehouse_id" = "ranked"."warehouse_id"
FROM (
	SELECT "case_model_id", "warehouse_id"
	FROM (
		SELECT "c"."case_model_id", "c"."warehouse_id",
			row_number() OVER (
				PARTITION BY "c"."case_model_id"
				ORDER BY count(*) DESC, min("c"."created_at") ASC, "c"."warehouse_id" ASC
			) AS "rn"
		FROM "warehouse_cases" AS "c"
		WHERE "c"."case_model_id" IS NOT NULL AND "c"."warehouse_id" IS NOT NULL
		GROUP BY "c"."case_model_id", "c"."warehouse_id"
	) AS "numbered"
	WHERE "numbered"."rn" = 1
) AS "ranked"
WHERE "cm"."id" = "ranked"."case_model_id" AND "cm"."warehouse_id" IS NULL;--> statement-breakpoint
-- 3) Fallback: unidade ativa com armazém, priorizando Matriz e depois a mais antiga.
UPDATE "warehouse_item_models"
SET "warehouse_id" = (
	SELECT "w"."id" FROM "warehouses" AS "w"
	WHERE "w"."is_active" = true AND "w"."has_warehouse" = true
	ORDER BY CASE WHEN "w"."unit_type" = 'MATRIZ' THEN 0 ELSE 1 END, "w"."created_at" ASC, "w"."id" ASC
	LIMIT 1
)
WHERE "warehouse_id" IS NULL
	AND EXISTS (SELECT 1 FROM "warehouses" AS "w" WHERE "w"."is_active" = true AND "w"."has_warehouse" = true);--> statement-breakpoint
UPDATE "warehouse_case_models"
SET "warehouse_id" = (
	SELECT "w"."id" FROM "warehouses" AS "w"
	WHERE "w"."is_active" = true AND "w"."has_warehouse" = true
	ORDER BY CASE WHEN "w"."unit_type" = 'MATRIZ' THEN 0 ELSE 1 END, "w"."created_at" ASC, "w"."id" ASC
	LIMIT 1
)
WHERE "warehouse_id" IS NULL
	AND EXISTS (SELECT 1 FROM "warehouses" AS "w" WHERE "w"."is_active" = true AND "w"."has_warehouse" = true);--> statement-breakpoint
-- 4) Kits herdam a unidade predominante dos modelos que os compõem.
UPDATE "warehouse_bundles" AS "b"
SET "warehouse_id" = "ranked"."warehouse_id"
FROM (
	SELECT "bundle_id", "warehouse_id"
	FROM (
		SELECT "bi"."bundle_id", COALESCE("im"."warehouse_id", "cm"."warehouse_id") AS "warehouse_id",
			row_number() OVER (
				PARTITION BY "bi"."bundle_id"
				ORDER BY count(*) DESC, min("bi"."id"::text) ASC, COALESCE("im"."warehouse_id", "cm"."warehouse_id") ASC
			) AS "rn"
		FROM "warehouse_bundle_items" AS "bi"
		LEFT JOIN "warehouse_item_models" AS "im" ON "im"."id" = "bi"."item_model_id"
		LEFT JOIN "warehouse_case_models" AS "cm" ON "cm"."id" = "bi"."case_model_id"
		WHERE COALESCE("im"."warehouse_id", "cm"."warehouse_id") IS NOT NULL
		GROUP BY "bi"."bundle_id", COALESCE("im"."warehouse_id", "cm"."warehouse_id")
	) AS "numbered"
	WHERE "numbered"."rn" = 1
) AS "ranked"
WHERE "b"."id" = "ranked"."bundle_id" AND "b"."warehouse_id" IS NULL;--> statement-breakpoint
UPDATE "warehouse_bundles"
SET "warehouse_id" = (
	SELECT "w"."id" FROM "warehouses" AS "w"
	WHERE "w"."is_active" = true AND "w"."has_warehouse" = true
	ORDER BY CASE WHEN "w"."unit_type" = 'MATRIZ' THEN 0 ELSE 1 END, "w"."created_at" ASC, "w"."id" ASC
	LIMIT 1
)
WHERE "warehouse_id" IS NULL
	AND EXISTS (SELECT 1 FROM "warehouses" AS "w" WHERE "w"."is_active" = true AND "w"."has_warehouse" = true);--> statement-breakpoint
-- 5) Itens físicos passam a acompanhar a unidade do modelo (garantindo consistência modelo x item físico).
UPDATE "warehouse_cases" AS "c"
SET "warehouse_id" = "cm"."warehouse_id"
FROM "warehouse_case_models" AS "cm"
WHERE "c"."case_model_id" = "cm"."id"
	AND "cm"."warehouse_id" IS NOT NULL
	AND "c"."warehouse_id" IS DISTINCT FROM "cm"."warehouse_id";--> statement-breakpoint
UPDATE "warehouse_assets" AS "a"
SET "warehouse_id" = "im"."warehouse_id"
FROM "warehouse_item_models" AS "im"
WHERE "a"."item_model_id" = "im"."id"
	AND "im"."warehouse_id" IS NOT NULL
	AND "a"."warehouse_id" IS DISTINCT FROM "im"."warehouse_id";--> statement-breakpoint
-- 6) Assets dentro de um case acompanham a unidade do case.
UPDATE "warehouse_assets" AS "a"
SET "warehouse_id" = "c"."warehouse_id"
FROM "warehouse_cases" AS "c"
WHERE "a"."case_id" = "c"."id"
	AND "c"."warehouse_id" IS NOT NULL
	AND "a"."warehouse_id" IS DISTINCT FROM "c"."warehouse_id";
