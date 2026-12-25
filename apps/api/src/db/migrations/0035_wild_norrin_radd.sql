-- Limpeza segura de dados legados de acessórios antes das alterações de schema.
DELETE FROM "warehouse_case_accessories";--> statement-breakpoint

UPDATE "warehouse_cases"
SET "integrity_status" = 'INCOMPLETO', "updated_at" = now()
WHERE "status" <> 'BAIXADO'
  AND "integrity_status" = 'COMPLETO'
  AND "case_model_id" IN (
    SELECT "case_model_id"
    FROM "warehouse_case_model_items"
    WHERE "item_model_id" IN (
      SELECT "id" FROM "warehouse_item_models" WHERE "item_kind" = 'ACESSORIO'
    )
  );--> statement-breakpoint

UPDATE "logistics_allocations"
SET "parent_allocation_id" = NULL
WHERE "parent_allocation_id" IN (
  SELECT "id"
  FROM "logistics_allocations"
  WHERE "demand_id" IN (
    SELECT "id" FROM "logistics_demands"
    WHERE "item_model_id" IN (
      SELECT "id" FROM "warehouse_item_models" WHERE "item_kind" = 'ACESSORIO'
    )
  )
  OR "asset_id" IN (
    SELECT "id" FROM "warehouse_assets"
    WHERE "item_model_id" IN (
      SELECT "id" FROM "warehouse_item_models" WHERE "item_kind" = 'ACESSORIO'
    )
  )
);--> statement-breakpoint

DELETE FROM "logistics_bulk_checkouts"
WHERE "item_model_id" IN (
  SELECT "id" FROM "warehouse_item_models" WHERE "item_kind" = 'ACESSORIO'
)
OR "demand_id" IN (
  SELECT "id" FROM "logistics_demands"
  WHERE "item_model_id" IN (
    SELECT "id" FROM "warehouse_item_models" WHERE "item_kind" = 'ACESSORIO'
  )
);--> statement-breakpoint

DELETE FROM "warehouse_asset_history"
WHERE "asset_id" IN (
  SELECT "id" FROM "warehouse_assets"
  WHERE "item_model_id" IN (
    SELECT "id" FROM "warehouse_item_models" WHERE "item_kind" = 'ACESSORIO'
  )
);--> statement-breakpoint

DELETE FROM "logistics_allocations"
WHERE "demand_id" IN (
  SELECT "id" FROM "logistics_demands"
  WHERE "item_model_id" IN (
    SELECT "id" FROM "warehouse_item_models" WHERE "item_kind" = 'ACESSORIO'
  )
)
OR "asset_id" IN (
  SELECT "id" FROM "warehouse_assets"
  WHERE "item_model_id" IN (
    SELECT "id" FROM "warehouse_item_models" WHERE "item_kind" = 'ACESSORIO'
  )
);--> statement-breakpoint

DELETE FROM "warehouse_assets"
WHERE "item_model_id" IN (
  SELECT "id" FROM "warehouse_item_models" WHERE "item_kind" = 'ACESSORIO'
);--> statement-breakpoint

DELETE FROM "event_equipment_list_items"
WHERE "equipment_id" IN (
  SELECT "id" FROM "warehouse_item_models" WHERE "item_kind" = 'ACESSORIO'
);--> statement-breakpoint

DELETE FROM "warehouse_bundle_items"
WHERE "item_model_id" IN (
  SELECT "id" FROM "warehouse_item_models" WHERE "item_kind" = 'ACESSORIO'
);--> statement-breakpoint

DELETE FROM "warehouse_case_model_items"
WHERE "item_model_id" IN (
  SELECT "id" FROM "warehouse_item_models" WHERE "item_kind" = 'ACESSORIO'
);--> statement-breakpoint

DELETE FROM "logistics_demands"
WHERE "item_model_id" IN (
  SELECT "id" FROM "warehouse_item_models" WHERE "item_kind" = 'ACESSORIO'
);--> statement-breakpoint

DELETE FROM "warehouse_item_models"
WHERE "item_kind" = 'ACESSORIO';--> statement-breakpoint

ALTER TABLE "warehouse_case_accessories" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "warehouse_case_accessories" CASCADE;--> statement-breakpoint
ALTER TABLE "warehouse_item_models" DROP CONSTRAINT "warehouse_item_models_accessory_mode_check";--> statement-breakpoint
ALTER TABLE "warehouse_item_models" DROP CONSTRAINT "warehouse_item_models_accessory_untracked_check";--> statement-breakpoint
ALTER TABLE "warehouse_item_models" DROP CONSTRAINT "warehouse_item_models_kind_check";--> statement-breakpoint
ALTER TABLE "warehouse_item_models" ADD CONSTRAINT "warehouse_item_models_kind_check" CHECK ("warehouse_item_models"."item_kind" in ('EQUIPAMENTO'));