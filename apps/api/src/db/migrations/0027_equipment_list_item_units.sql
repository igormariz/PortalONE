CREATE TABLE "event_equipment_list_item_units" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"list_item_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"unit_code" text NOT NULL,
	"physical_case_id" uuid,
	"equipment_unit_id" uuid,
	"unit_name_snapshot" text DEFAULT '' NOT NULL,
	"action_type" text NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_by_user_id" uuid,
	CONSTRAINT "event_equipment_list_item_units_action_type_check" CHECK ("event_equipment_list_item_units"."action_type" in ('ADDED', 'REMOVED'))
);
--> statement-breakpoint
ALTER TABLE "logistics_demands" DROP CONSTRAINT "logistics_demands_quantity_check";--> statement-breakpoint
ALTER TABLE "event_equipment_list_item_units" ADD CONSTRAINT "event_equipment_list_item_units_list_item_id_event_equipment_list_items_id_fk" FOREIGN KEY ("list_item_id") REFERENCES "public"."event_equipment_list_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_equipment_list_item_units" ADD CONSTRAINT "event_equipment_list_item_units_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_equipment_list_item_units" ADD CONSTRAINT "event_equipment_list_item_units_physical_case_id_warehouse_cases_id_fk" FOREIGN KEY ("physical_case_id") REFERENCES "public"."warehouse_cases"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_equipment_list_item_units" ADD CONSTRAINT "event_equipment_list_item_units_equipment_unit_id_warehouse_assets_id_fk" FOREIGN KEY ("equipment_unit_id") REFERENCES "public"."warehouse_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_equipment_list_item_units" ADD CONSTRAINT "event_equipment_list_item_units_processed_by_user_id_users_id_fk" FOREIGN KEY ("processed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_equipment_list_item_units_item_processed_idx" ON "event_equipment_list_item_units" USING btree ("list_item_id","processed_at");--> statement-breakpoint
CREATE INDEX "event_equipment_list_item_units_event_unit_idx" ON "event_equipment_list_item_units" USING btree ("event_id","unit_code");--> statement-breakpoint
ALTER TABLE "logistics_demands" ADD CONSTRAINT "logistics_demands_quantity_check" CHECK ("logistics_demands"."quantity" >= 0);