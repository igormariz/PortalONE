CREATE TABLE "warehouse_case_accessories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid NOT NULL,
	"item_model_id" uuid NOT NULL,
	"current_quantity" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_case_accessories_current_quantity_check" CHECK ("warehouse_case_accessories"."current_quantity" >= 0)
);
--> statement-breakpoint
ALTER TABLE "warehouse_assets" ADD COLUMN "acquired_at" text;--> statement-breakpoint
ALTER TABLE "warehouse_bundles" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "warehouse_case_models" ADD COLUMN "case_type" text DEFAULT 'INDIVIDUAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "warehouse_cases" ADD COLUMN "nickname" text;--> statement-breakpoint
ALTER TABLE "warehouse_categories" ADD COLUMN "color" text DEFAULT '#f59e0b' NOT NULL;--> statement-breakpoint
ALTER TABLE "warehouse_case_accessories" ADD CONSTRAINT "warehouse_case_accessories_case_id_warehouse_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."warehouse_cases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_case_accessories" ADD CONSTRAINT "warehouse_case_accessories_item_model_id_warehouse_item_models_id_fk" FOREIGN KEY ("item_model_id") REFERENCES "public"."warehouse_item_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_case_accessories_case_model_unique" ON "warehouse_case_accessories" USING btree ("case_id","item_model_id");--> statement-breakpoint
CREATE INDEX "warehouse_case_accessories_case_id_idx" ON "warehouse_case_accessories" USING btree ("case_id");--> statement-breakpoint
CREATE INDEX "warehouse_case_accessories_item_model_id_idx" ON "warehouse_case_accessories" USING btree ("item_model_id");--> statement-breakpoint
ALTER TABLE "warehouse_bundles" ADD CONSTRAINT "warehouse_bundles_category_id_warehouse_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."warehouse_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "warehouse_bundles_category_id_idx" ON "warehouse_bundles" USING btree ("category_id");--> statement-breakpoint
ALTER TABLE "warehouse_assets" ADD CONSTRAINT "warehouse_assets_acquired_at_format" CHECK ("warehouse_assets"."acquired_at" is null or "warehouse_assets"."acquired_at" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$');--> statement-breakpoint
ALTER TABLE "warehouse_case_models" ADD CONSTRAINT "warehouse_case_models_case_type_check" CHECK ("warehouse_case_models"."case_type" in ('INDIVIDUAL', 'MULTIPLO_IGUAL', 'MULTIPLO_MISTO'));--> statement-breakpoint
ALTER TABLE "warehouse_categories" ADD CONSTRAINT "warehouse_categories_color_format" CHECK ("warehouse_categories"."color" ~ '^#[0-9A-Fa-f]{6}$');--> statement-breakpoint
UPDATE "warehouse_item_models" SET "item_kind" = 'EQUIPAMENTO' WHERE "item_kind" = 'ACESSORIO' AND (EXISTS (SELECT 1 FROM "warehouse_assets" WHERE "warehouse_assets"."item_model_id" = "warehouse_item_models"."id") OR EXISTS (SELECT 1 FROM "warehouse_bundle_items" WHERE "warehouse_bundle_items"."item_model_id" = "warehouse_item_models"."id") OR EXISTS (SELECT 1 FROM "logistics_demands" WHERE "logistics_demands"."item_model_id" = "warehouse_item_models"."id") OR "bulk_stock_quantity" > 0);--> statement-breakpoint
UPDATE "warehouse_item_models" SET "track_by_asset" = false, "bulk_stock_quantity" = 0 WHERE "item_kind" = 'ACESSORIO';--> statement-breakpoint
INSERT INTO "warehouse_case_accessories" ("case_id", "item_model_id", "current_quantity") SELECT "wc"."id", "wcmi"."item_model_id", CASE WHEN "wc"."integrity_status" = 'COMPLETO' THEN "wcmi"."expected_quantity" ELSE 0 END FROM "warehouse_cases" "wc" INNER JOIN "warehouse_case_model_items" "wcmi" ON "wcmi"."case_model_id" = "wc"."case_model_id" INNER JOIN "warehouse_item_models" "wim" ON "wim"."id" = "wcmi"."item_model_id" WHERE "wim"."item_kind" = 'ACESSORIO' ON CONFLICT ("case_id", "item_model_id") DO NOTHING;--> statement-breakpoint
ALTER TABLE "warehouse_item_models" ADD CONSTRAINT "warehouse_item_models_accessory_untracked_check" CHECK ("warehouse_item_models"."item_kind" <> 'ACESSORIO' or ("warehouse_item_models"."track_by_asset" = false and "warehouse_item_models"."bulk_stock_quantity" = 0));