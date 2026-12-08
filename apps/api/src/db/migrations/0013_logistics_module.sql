-- Logistics relies on native range exclusion to prevent physical overbooking.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
CREATE TABLE "logistics_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"demand_id" uuid NOT NULL,
	"parent_allocation_id" uuid,
	"entity_type" text NOT NULL,
	"asset_id" uuid,
	"case_id" uuid,
	"status" text DEFAULT 'ALOCADO' NOT NULL,
	"reserved_period" "tstzrange" NOT NULL,
	"checked_out_at" timestamp with time zone,
	"checked_out_by" uuid,
	"checked_in_at" timestamp with time zone,
	"checked_in_by" uuid,
	"damage_notes" text,
	"notes" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "logistics_allocations_entity_type_check" CHECK ("logistics_allocations"."entity_type" in ('ASSET', 'CASE')),
	CONSTRAINT "logistics_allocations_polymorphic_check" CHECK ((("logistics_allocations"."entity_type" = 'ASSET' and "logistics_allocations"."asset_id" is not null and "logistics_allocations"."case_id" is null) or ("logistics_allocations"."entity_type" = 'CASE' and "logistics_allocations"."case_id" is not null and "logistics_allocations"."asset_id" is null and "logistics_allocations"."parent_allocation_id" is null))),
	CONSTRAINT "logistics_allocations_status_check" CHECK ("logistics_allocations"."status" in ('ALOCADO', 'RETIRADO', 'DEVOLVIDO', 'AVARIADO', 'CANCELADO')),
	CONSTRAINT "logistics_allocations_reserved_period_check" CHECK (not isempty("logistics_allocations"."reserved_period") and lower_inc("logistics_allocations"."reserved_period") and not upper_inc("logistics_allocations"."reserved_period")),
	CONSTRAINT "logistics_allocations_allocated_timestamps_check" CHECK ("logistics_allocations"."status" <> 'ALOCADO' or ("logistics_allocations"."checked_out_at" is null and "logistics_allocations"."checked_in_at" is null)),
	CONSTRAINT "logistics_allocations_checked_out_timestamps_check" CHECK ("logistics_allocations"."status" <> 'RETIRADO' or ("logistics_allocations"."checked_out_at" is not null and "logistics_allocations"."checked_in_at" is null)),
	CONSTRAINT "logistics_allocations_returned_timestamps_check" CHECK ("logistics_allocations"."status" not in ('DEVOLVIDO', 'AVARIADO') or ("logistics_allocations"."checked_out_at" is not null and "logistics_allocations"."checked_in_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "logistics_demands" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"target_type" text NOT NULL,
	"item_model_id" uuid,
	"case_model_id" uuid,
	"quantity" integer NOT NULL,
	"bundle_group_id" uuid,
	"source_bundle_id" uuid,
	"source_bundle_name" text,
	"notes" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "logistics_demands_target_type_check" CHECK ("logistics_demands"."target_type" in ('ITEM_MODEL', 'CASE_MODEL')),
	CONSTRAINT "logistics_demands_polymorphic_check" CHECK ((("logistics_demands"."target_type" = 'ITEM_MODEL' and "logistics_demands"."item_model_id" is not null and "logistics_demands"."case_model_id" is null) or ("logistics_demands"."target_type" = 'CASE_MODEL' and "logistics_demands"."case_model_id" is not null and "logistics_demands"."item_model_id" is null))),
	CONSTRAINT "logistics_demands_quantity_check" CHECK ("logistics_demands"."quantity" >= 1)
);
--> statement-breakpoint
ALTER TABLE "warehouse_asset_history" DROP CONSTRAINT "warehouse_asset_history_action_check";--> statement-breakpoint
ALTER TABLE "warehouse_asset_history" ADD COLUMN "related_event_id" uuid;--> statement-breakpoint
ALTER TABLE "logistics_allocations" ADD CONSTRAINT "logistics_allocations_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_allocations" ADD CONSTRAINT "logistics_allocations_demand_id_logistics_demands_id_fk" FOREIGN KEY ("demand_id") REFERENCES "public"."logistics_demands"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_allocations" ADD CONSTRAINT "logistics_allocations_parent_allocation_id_logistics_allocations_id_fk" FOREIGN KEY ("parent_allocation_id") REFERENCES "public"."logistics_allocations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_allocations" ADD CONSTRAINT "logistics_allocations_asset_id_warehouse_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."warehouse_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_allocations" ADD CONSTRAINT "logistics_allocations_case_id_warehouse_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."warehouse_cases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_allocations" ADD CONSTRAINT "logistics_allocations_checked_out_by_users_id_fk" FOREIGN KEY ("checked_out_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_allocations" ADD CONSTRAINT "logistics_allocations_checked_in_by_users_id_fk" FOREIGN KEY ("checked_in_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_allocations" ADD CONSTRAINT "logistics_allocations_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_demands" ADD CONSTRAINT "logistics_demands_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_demands" ADD CONSTRAINT "logistics_demands_item_model_id_warehouse_item_models_id_fk" FOREIGN KEY ("item_model_id") REFERENCES "public"."warehouse_item_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_demands" ADD CONSTRAINT "logistics_demands_case_model_id_warehouse_case_models_id_fk" FOREIGN KEY ("case_model_id") REFERENCES "public"."warehouse_case_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_demands" ADD CONSTRAINT "logistics_demands_source_bundle_id_warehouse_bundles_id_fk" FOREIGN KEY ("source_bundle_id") REFERENCES "public"."warehouse_bundles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_demands" ADD CONSTRAINT "logistics_demands_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "logistics_allocations_event_status_idx" ON "logistics_allocations" USING btree ("event_id","status");--> statement-breakpoint
CREATE INDEX "logistics_allocations_demand_status_idx" ON "logistics_allocations" USING btree ("demand_id","status");--> statement-breakpoint
CREATE INDEX "logistics_allocations_parent_idx" ON "logistics_allocations" USING btree ("parent_allocation_id");--> statement-breakpoint
CREATE INDEX "logistics_allocations_asset_idx" ON "logistics_allocations" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "logistics_allocations_case_idx" ON "logistics_allocations" USING btree ("case_id");--> statement-breakpoint
CREATE UNIQUE INDEX "logistics_demands_event_item_loose_unique" ON "logistics_demands" USING btree ("event_id","item_model_id") WHERE "logistics_demands"."item_model_id" is not null and "logistics_demands"."bundle_group_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "logistics_demands_event_case_loose_unique" ON "logistics_demands" USING btree ("event_id","case_model_id") WHERE "logistics_demands"."case_model_id" is not null and "logistics_demands"."bundle_group_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "logistics_demands_event_group_item_unique" ON "logistics_demands" USING btree ("event_id","bundle_group_id","item_model_id") WHERE "logistics_demands"."item_model_id" is not null and "logistics_demands"."bundle_group_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "logistics_demands_event_group_case_unique" ON "logistics_demands" USING btree ("event_id","bundle_group_id","case_model_id") WHERE "logistics_demands"."case_model_id" is not null and "logistics_demands"."bundle_group_id" is not null;--> statement-breakpoint
CREATE INDEX "logistics_demands_event_created_idx" ON "logistics_demands" USING btree ("event_id","created_at");--> statement-breakpoint
ALTER TABLE "warehouse_asset_history" ADD CONSTRAINT "warehouse_asset_history_related_event_id_events_id_fk" FOREIGN KEY ("related_event_id") REFERENCES "public"."events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "warehouse_asset_history_related_event_idx" ON "warehouse_asset_history" USING btree ("related_event_id");--> statement-breakpoint
ALTER TABLE "warehouse_asset_history" ADD CONSTRAINT "warehouse_asset_history_action_check" CHECK ("warehouse_asset_history"."action" in ('CREATED', 'UPDATED', 'STATUS_CHANGED', 'LINKED_TO_CASE', 'UNLINKED_FROM_CASE', 'RETIRED', 'INTEGRITY_CHANGED', 'ALLOCATED', 'DEALLOCATED', 'CHECKED_OUT', 'CHECKED_IN', 'DAMAGED_IN_EVENT'));
--> statement-breakpoint
-- Active reservations are serialized by physical entity. Cancelled, returned and
-- damaged rows stay in history without blocking future periods.
ALTER TABLE "logistics_allocations" ADD CONSTRAINT "logistics_allocations_no_asset_overlap" EXCLUDE USING gist ("asset_id" WITH =, "reserved_period" WITH &&) WHERE ("asset_id" IS NOT NULL AND "status" IN ('ALOCADO', 'RETIRADO'));
--> statement-breakpoint
ALTER TABLE "logistics_allocations" ADD CONSTRAINT "logistics_allocations_no_case_overlap" EXCLUDE USING gist ("case_id" WITH =, "reserved_period" WITH &&) WHERE ("case_id" IS NOT NULL AND "status" IN ('ALOCADO', 'RETIRADO'));