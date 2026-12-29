CREATE TABLE "warehouse_maintenance_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target_type" text NOT NULL,
	"case_id" uuid,
	"asset_id" uuid,
	"item_code" text NOT NULL,
	"item_name" text NOT NULL,
	"source_event_id" uuid,
	"return_check_id" uuid,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"reported_notes" text,
	"reported_by_user_id" uuid,
	"reported_by_name" text NOT NULL,
	"reported_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_by_user_id" uuid,
	"resolved_at" timestamp with time zone,
	"resolution_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_maintenance_orders_target_type_check" CHECK ("warehouse_maintenance_orders"."target_type" in ('CASE', 'ASSET')),
	CONSTRAINT "warehouse_maintenance_orders_polymorphic_check" CHECK ((("warehouse_maintenance_orders"."target_type" = 'CASE' and "warehouse_maintenance_orders"."case_id" is not null and "warehouse_maintenance_orders"."asset_id" is null) or ("warehouse_maintenance_orders"."target_type" = 'ASSET' and "warehouse_maintenance_orders"."asset_id" is not null and "warehouse_maintenance_orders"."case_id" is null))),
	CONSTRAINT "warehouse_maintenance_orders_status_check" CHECK ("warehouse_maintenance_orders"."status" in ('OPEN', 'RESOLVED'))
);
--> statement-breakpoint
CREATE TABLE "warehouse_return_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"allocation_id" uuid NOT NULL,
	"target_type" text NOT NULL,
	"case_id" uuid,
	"asset_id" uuid,
	"item_code" text NOT NULL,
	"item_name" text NOT NULL,
	"mode" text NOT NULL,
	"outcome" text NOT NULL,
	"notes" text,
	"checked_by_user_id" uuid,
	"checked_by_name" text NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_return_checks_target_type_check" CHECK ("warehouse_return_checks"."target_type" in ('CASE', 'ASSET')),
	CONSTRAINT "warehouse_return_checks_polymorphic_check" CHECK ((("warehouse_return_checks"."target_type" = 'CASE' and "warehouse_return_checks"."case_id" is not null and "warehouse_return_checks"."asset_id" is null) or ("warehouse_return_checks"."target_type" = 'ASSET' and "warehouse_return_checks"."asset_id" is not null and "warehouse_return_checks"."case_id" is null))),
	CONSTRAINT "warehouse_return_checks_mode_check" CHECK ("warehouse_return_checks"."mode" in ('EVENT', 'FREE')),
	CONSTRAINT "warehouse_return_checks_outcome_check" CHECK ("warehouse_return_checks"."outcome" in ('OK', 'MAINTENANCE'))
);
--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_case_id_warehouse_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."warehouse_cases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_asset_id_warehouse_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."warehouse_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_source_event_id_events_id_fk" FOREIGN KEY ("source_event_id") REFERENCES "public"."events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_return_check_id_warehouse_return_checks_id_fk" FOREIGN KEY ("return_check_id") REFERENCES "public"."warehouse_return_checks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_reported_by_user_id_users_id_fk" FOREIGN KEY ("reported_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_resolved_by_user_id_users_id_fk" FOREIGN KEY ("resolved_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_return_checks" ADD CONSTRAINT "warehouse_return_checks_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_return_checks" ADD CONSTRAINT "warehouse_return_checks_allocation_id_logistics_allocations_id_fk" FOREIGN KEY ("allocation_id") REFERENCES "public"."logistics_allocations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_return_checks" ADD CONSTRAINT "warehouse_return_checks_case_id_warehouse_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."warehouse_cases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_return_checks" ADD CONSTRAINT "warehouse_return_checks_asset_id_warehouse_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."warehouse_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_return_checks" ADD CONSTRAINT "warehouse_return_checks_checked_by_user_id_users_id_fk" FOREIGN KEY ("checked_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_maintenance_orders_return_check_unique" ON "warehouse_maintenance_orders" USING btree ("return_check_id");--> statement-breakpoint
CREATE INDEX "warehouse_maintenance_orders_status_reported_idx" ON "warehouse_maintenance_orders" USING btree ("status","reported_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "warehouse_maintenance_orders_case_idx" ON "warehouse_maintenance_orders" USING btree ("case_id");--> statement-breakpoint
CREATE INDEX "warehouse_maintenance_orders_asset_idx" ON "warehouse_maintenance_orders" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "warehouse_maintenance_orders_source_event_idx" ON "warehouse_maintenance_orders" USING btree ("source_event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_return_checks_allocation_unique" ON "warehouse_return_checks" USING btree ("allocation_id");--> statement-breakpoint
CREATE INDEX "warehouse_return_checks_event_checked_idx" ON "warehouse_return_checks" USING btree ("event_id","checked_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "warehouse_return_checks_checked_idx" ON "warehouse_return_checks" USING btree ("checked_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "warehouse_return_checks_case_idx" ON "warehouse_return_checks" USING btree ("case_id");--> statement-breakpoint
CREATE INDEX "warehouse_return_checks_asset_idx" ON "warehouse_return_checks" USING btree ("asset_id");