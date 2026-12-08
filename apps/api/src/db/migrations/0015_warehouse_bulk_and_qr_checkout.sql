CREATE TABLE "logistics_bulk_checkouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"demand_id" uuid NOT NULL,
	"item_model_id" uuid NOT NULL,
	"checked_out_quantity" integer DEFAULT 0 NOT NULL,
	"checked_in_quantity" integer DEFAULT 0 NOT NULL,
	"damaged_or_missing_quantity" integer DEFAULT 0 NOT NULL,
	"checked_out_at" timestamp with time zone,
	"checked_out_by" uuid,
	"checked_in_at" timestamp with time zone,
	"checked_in_by" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "logistics_bulk_checkouts_demand_id_unique" UNIQUE("demand_id"),
	CONSTRAINT "logistics_bulk_checkouts_checked_out_quantity_check" CHECK ("logistics_bulk_checkouts"."checked_out_quantity" >= 0),
	CONSTRAINT "logistics_bulk_checkouts_checked_in_quantity_check" CHECK ("logistics_bulk_checkouts"."checked_in_quantity" >= 0),
	CONSTRAINT "logistics_bulk_checkouts_damaged_or_missing_quantity_check" CHECK ("logistics_bulk_checkouts"."damaged_or_missing_quantity" >= 0),
	CONSTRAINT "logistics_bulk_checkouts_return_limit_check" CHECK ("logistics_bulk_checkouts"."checked_in_quantity" + "logistics_bulk_checkouts"."damaged_or_missing_quantity" <= "logistics_bulk_checkouts"."checked_out_quantity")
);
--> statement-breakpoint
ALTER TABLE "warehouse_item_models" ADD COLUMN "track_by_asset" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "warehouse_item_models" ADD COLUMN "bulk_stock_quantity" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "logistics_bulk_checkouts" ADD CONSTRAINT "logistics_bulk_checkouts_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_bulk_checkouts" ADD CONSTRAINT "logistics_bulk_checkouts_demand_id_logistics_demands_id_fk" FOREIGN KEY ("demand_id") REFERENCES "public"."logistics_demands"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_bulk_checkouts" ADD CONSTRAINT "logistics_bulk_checkouts_item_model_id_warehouse_item_models_id_fk" FOREIGN KEY ("item_model_id") REFERENCES "public"."warehouse_item_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_bulk_checkouts" ADD CONSTRAINT "logistics_bulk_checkouts_checked_out_by_users_id_fk" FOREIGN KEY ("checked_out_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_bulk_checkouts" ADD CONSTRAINT "logistics_bulk_checkouts_checked_in_by_users_id_fk" FOREIGN KEY ("checked_in_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "logistics_bulk_checkouts_event_idx" ON "logistics_bulk_checkouts" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "logistics_bulk_checkouts_item_model_idx" ON "logistics_bulk_checkouts" USING btree ("item_model_id");--> statement-breakpoint
ALTER TABLE "warehouse_item_models" ADD CONSTRAINT "warehouse_item_models_bulk_stock_quantity_check" CHECK ("warehouse_item_models"."bulk_stock_quantity" >= 0);