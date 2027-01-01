CREATE TABLE "warehouse_case_quantity_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid NOT NULL,
	"equipment_model_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_case_quantity_items_quantity_check" CHECK ("warehouse_case_quantity_items"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "warehouse_item_models" DROP CONSTRAINT "warehouse_item_models_equipment_mode_check";--> statement-breakpoint
ALTER TABLE "warehouse_item_models" DROP CONSTRAINT "warehouse_item_models_case_equipment_tracked_check";--> statement-breakpoint
DROP INDEX "warehouse_item_models_kind_mode_active_idx";--> statement-breakpoint
ALTER TABLE "warehouse_case_quantity_items" ADD CONSTRAINT "warehouse_case_quantity_items_case_id_warehouse_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."warehouse_cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_case_quantity_items" ADD CONSTRAINT "warehouse_case_quantity_items_equipment_model_id_warehouse_item_models_id_fk" FOREIGN KEY ("equipment_model_id") REFERENCES "public"."warehouse_item_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_case_quantity_items_case_model_unique" ON "warehouse_case_quantity_items" USING btree ("case_id","equipment_model_id");--> statement-breakpoint
CREATE INDEX "warehouse_case_quantity_items_case_idx" ON "warehouse_case_quantity_items" USING btree ("case_id");--> statement-breakpoint
CREATE INDEX "warehouse_case_quantity_items_model_idx" ON "warehouse_case_quantity_items" USING btree ("equipment_model_id");--> statement-breakpoint
CREATE INDEX "warehouse_item_models_kind_active_idx" ON "warehouse_item_models" USING btree ("item_kind","is_active");--> statement-breakpoint
ALTER TABLE "warehouse_item_models" DROP COLUMN "equipment_mode";