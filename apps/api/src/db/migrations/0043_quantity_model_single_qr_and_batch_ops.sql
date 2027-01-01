ALTER TABLE "warehouse_maintenance_orders" DROP CONSTRAINT "warehouse_maintenance_orders_target_type_check";--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" DROP CONSTRAINT "warehouse_maintenance_orders_polymorphic_check";--> statement-breakpoint
ALTER TABLE "warehouse_return_checks" DROP CONSTRAINT "warehouse_return_checks_target_type_check";--> statement-breakpoint
ALTER TABLE "warehouse_return_checks" DROP CONSTRAINT "warehouse_return_checks_polymorphic_check";--> statement-breakpoint
ALTER TABLE "warehouse_return_checks" ALTER COLUMN "allocation_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "warehouse_item_models" ADD COLUMN "bulk_code" text;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "equipment_model_id" uuid;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "quantity" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "warehouse_return_checks" ADD COLUMN "equipment_model_id" uuid;--> statement-breakpoint
ALTER TABLE "warehouse_return_checks" ADD COLUMN "quantity" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_equipment_model_id_warehouse_item_models_id_fk" FOREIGN KEY ("equipment_model_id") REFERENCES "public"."warehouse_item_models"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_return_checks" ADD CONSTRAINT "warehouse_return_checks_equipment_model_id_warehouse_item_models_id_fk" FOREIGN KEY ("equipment_model_id") REFERENCES "public"."warehouse_item_models"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_item_models_bulk_code_unique" ON "warehouse_item_models" USING btree ("bulk_code") WHERE "warehouse_item_models"."bulk_code" is not null;--> statement-breakpoint
CREATE INDEX "warehouse_maintenance_orders_equipment_model_idx" ON "warehouse_maintenance_orders" USING btree ("equipment_model_id");--> statement-breakpoint
CREATE INDEX "warehouse_return_checks_equipment_model_idx" ON "warehouse_return_checks" USING btree ("equipment_model_id");--> statement-breakpoint
ALTER TABLE "warehouse_item_models" ADD CONSTRAINT "warehouse_item_models_bulk_code_format" CHECK ("warehouse_item_models"."bulk_code" is null or "warehouse_item_models"."bulk_code" ~ '^[0-9]{5,}$');--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_quantity_check" CHECK ("warehouse_maintenance_orders"."quantity" > 0);--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_target_type_check" CHECK ("warehouse_maintenance_orders"."target_type" in ('CASE', 'ASSET', 'MODEL_QUANTITY'));--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_polymorphic_check" CHECK ((("warehouse_maintenance_orders"."target_type" = 'CASE' and "warehouse_maintenance_orders"."case_id" is not null and "warehouse_maintenance_orders"."asset_id" is null and "warehouse_maintenance_orders"."equipment_model_id" is null) or ("warehouse_maintenance_orders"."target_type" = 'ASSET' and "warehouse_maintenance_orders"."case_id" is null and "warehouse_maintenance_orders"."equipment_model_id" is null) or ("warehouse_maintenance_orders"."target_type" = 'MODEL_QUANTITY' and "warehouse_maintenance_orders"."case_id" is null and "warehouse_maintenance_orders"."asset_id" is null and "warehouse_maintenance_orders"."equipment_model_id" is not null)));--> statement-breakpoint
ALTER TABLE "warehouse_return_checks" ADD CONSTRAINT "warehouse_return_checks_quantity_check" CHECK ("warehouse_return_checks"."quantity" > 0);--> statement-breakpoint
ALTER TABLE "warehouse_return_checks" ADD CONSTRAINT "warehouse_return_checks_target_type_check" CHECK ("warehouse_return_checks"."target_type" in ('CASE', 'ASSET', 'MODEL_QUANTITY'));--> statement-breakpoint
ALTER TABLE "warehouse_return_checks" ADD CONSTRAINT "warehouse_return_checks_polymorphic_check" CHECK ((("warehouse_return_checks"."target_type" = 'CASE' and "warehouse_return_checks"."case_id" is not null and "warehouse_return_checks"."asset_id" is null and "warehouse_return_checks"."equipment_model_id" is null) or ("warehouse_return_checks"."target_type" = 'ASSET' and "warehouse_return_checks"."case_id" is null and "warehouse_return_checks"."equipment_model_id" is null) or ("warehouse_return_checks"."target_type" = 'MODEL_QUANTITY' and "warehouse_return_checks"."case_id" is null and "warehouse_return_checks"."asset_id" is null and "warehouse_return_checks"."equipment_model_id" is not null)));--> statement-breakpoint
DO $$
DECLARE
  next_number bigint;
  max_existing bigint;
  model_row record;
  formatted_code text;
BEGIN
  SELECT GREATEST(
    COALESCE((SELECT last_number::bigint FROM "warehouse_code_counters" WHERE scope = 'WAREHOUSE'), 0),
    COALESCE((SELECT MAX(case_code::bigint) FROM "warehouse_cases" WHERE case_code ~ '^[0-9]+$'), 0),
    COALESCE((SELECT MAX(asset_code::bigint) FROM "warehouse_assets" WHERE asset_code ~ '^[0-9]+$'), 0),
    COALESCE((SELECT MAX(code::bigint) FROM "warehouse_bundles" WHERE code ~ '^[0-9]+$'), 0),
    COALESCE((SELECT MAX(bulk_code::bigint) FROM "warehouse_item_models" WHERE bulk_code ~ '^[0-9]+$'), 0)
  ) INTO max_existing;

  next_number := max_existing;

  FOR model_row IN
    SELECT id
    FROM "warehouse_item_models"
    WHERE track_by_asset = false
      AND bulk_code IS NULL
    ORDER BY created_at, id
  LOOP
    next_number := next_number + 1;
    formatted_code := CASE
      WHEN length(next_number::text) < 5 THEN lpad(next_number::text, 5, '0')
      ELSE next_number::text
    END;
    UPDATE "warehouse_item_models"
    SET bulk_code = formatted_code
    WHERE id = model_row.id;
  END LOOP;

  IF next_number > max_existing THEN
    INSERT INTO "warehouse_code_counters" (scope, last_number)
    VALUES ('WAREHOUSE', next_number::integer)
    ON CONFLICT (scope) DO UPDATE
    SET last_number = GREATEST("warehouse_code_counters"."last_number", EXCLUDED.last_number);
  END IF;
END $$;