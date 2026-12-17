CREATE TABLE "event_equipment_list_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"list_id" uuid NOT NULL,
	"target_type" text DEFAULT 'ITEM_MODEL' NOT NULL,
	"equipment_id" uuid,
	"case_model_id" uuid,
	"equipment_name" text NOT NULL,
	"action_type" text NOT NULL,
	"quantity" integer NOT NULL,
	"processed_quantity" integer DEFAULT 0 NOT NULL,
	"is_checked" boolean DEFAULT false NOT NULL,
	"processed_at" timestamp with time zone,
	"processed_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_equipment_list_items_target_type_check" CHECK ("event_equipment_list_items"."target_type" in ('ITEM_MODEL', 'CASE_MODEL')),
	CONSTRAINT "event_equipment_list_items_polymorphic_check" CHECK ((("event_equipment_list_items"."target_type" = 'ITEM_MODEL' and "event_equipment_list_items"."equipment_id" is not null and "event_equipment_list_items"."case_model_id" is null) or ("event_equipment_list_items"."target_type" = 'CASE_MODEL' and "event_equipment_list_items"."case_model_id" is not null and "event_equipment_list_items"."equipment_id" is null))),
	CONSTRAINT "event_equipment_list_items_action_type_check" CHECK ("event_equipment_list_items"."action_type" in ('ADDED', 'REMOVED')),
	CONSTRAINT "event_equipment_list_items_quantity_check" CHECK ("event_equipment_list_items"."quantity" >= 1),
	CONSTRAINT "event_equipment_list_items_processed_quantity_check" CHECK ("event_equipment_list_items"."processed_quantity" >= 0 and "event_equipment_list_items"."processed_quantity" <= "event_equipment_list_items"."quantity")
);
--> statement-breakpoint
CREATE TABLE "event_equipment_lists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"list_number" integer NOT NULL,
	"status" text DEFAULT 'EDITING' NOT NULL,
	"is_delta" boolean DEFAULT false NOT NULL,
	"added_total_qty" integer DEFAULT 0 NOT NULL,
	"removed_total_qty" integer DEFAULT 0 NOT NULL,
	"sent_at" timestamp with time zone,
	"sent_by" uuid,
	"editing_started_at" timestamp with time zone,
	"editing_started_by" uuid,
	"separation_started_at" timestamp with time zone,
	"separation_started_by" uuid,
	"separation_completed_at" timestamp with time zone,
	"separation_completed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_equipment_lists_list_number_check" CHECK ("event_equipment_lists"."list_number" >= 1),
	CONSTRAINT "event_equipment_lists_status_check" CHECK ("event_equipment_lists"."status" in ('EDITING', 'SENT', 'IN_SEPARATION', 'COMPLETED')),
	CONSTRAINT "event_equipment_lists_added_total_qty_check" CHECK ("event_equipment_lists"."added_total_qty" >= 0),
	CONSTRAINT "event_equipment_lists_removed_total_qty_check" CHECK ("event_equipment_lists"."removed_total_qty" >= 0)
);
--> statement-breakpoint
CREATE TABLE "event_status_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"category" text NOT NULL,
	"status_code" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"list_id" uuid,
	"team_day_id" uuid,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"is_manual_datetime" boolean DEFAULT false NOT NULL,
	"recorded_by_user_id" uuid,
	CONSTRAINT "event_status_logs_category_check" CHECK ("event_status_logs"."category" in ('EQUIPMENT_LIST', 'WAREHOUSE', 'FIELD_STATUS', 'SYSTEM'))
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "equipment_status" text DEFAULT 'AWAITING_DEFINITION' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "field_status" text;--> statement-breakpoint
ALTER TABLE "event_equipment_list_items" ADD CONSTRAINT "event_equipment_list_items_list_id_event_equipment_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."event_equipment_lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_equipment_list_items" ADD CONSTRAINT "event_equipment_list_items_equipment_id_warehouse_item_models_id_fk" FOREIGN KEY ("equipment_id") REFERENCES "public"."warehouse_item_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_equipment_list_items" ADD CONSTRAINT "event_equipment_list_items_case_model_id_warehouse_case_models_id_fk" FOREIGN KEY ("case_model_id") REFERENCES "public"."warehouse_case_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_equipment_list_items" ADD CONSTRAINT "event_equipment_list_items_processed_by_user_id_users_id_fk" FOREIGN KEY ("processed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_equipment_lists" ADD CONSTRAINT "event_equipment_lists_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_equipment_lists" ADD CONSTRAINT "event_equipment_lists_sent_by_users_id_fk" FOREIGN KEY ("sent_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_equipment_lists" ADD CONSTRAINT "event_equipment_lists_editing_started_by_users_id_fk" FOREIGN KEY ("editing_started_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_equipment_lists" ADD CONSTRAINT "event_equipment_lists_separation_started_by_users_id_fk" FOREIGN KEY ("separation_started_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_equipment_lists" ADD CONSTRAINT "event_equipment_lists_separation_completed_by_users_id_fk" FOREIGN KEY ("separation_completed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_status_logs" ADD CONSTRAINT "event_status_logs_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_status_logs" ADD CONSTRAINT "event_status_logs_list_id_event_equipment_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."event_equipment_lists"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_status_logs" ADD CONSTRAINT "event_status_logs_team_day_id_event_team_days_id_fk" FOREIGN KEY ("team_day_id") REFERENCES "public"."event_team_days"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_status_logs" ADD CONSTRAINT "event_status_logs_recorded_by_user_id_users_id_fk" FOREIGN KEY ("recorded_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "event_equipment_list_items_list_equipment_unique" ON "event_equipment_list_items" USING btree ("list_id","equipment_id","action_type") WHERE "event_equipment_list_items"."equipment_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "event_equipment_list_items_list_case_unique" ON "event_equipment_list_items" USING btree ("list_id","case_model_id","action_type") WHERE "event_equipment_list_items"."case_model_id" is not null;--> statement-breakpoint
CREATE INDEX "event_equipment_list_items_list_action_idx" ON "event_equipment_list_items" USING btree ("list_id","action_type");--> statement-breakpoint
CREATE UNIQUE INDEX "event_equipment_lists_event_number_unique" ON "event_equipment_lists" USING btree ("event_id","list_number");--> statement-breakpoint
CREATE UNIQUE INDEX "event_equipment_lists_one_editing_idx" ON "event_equipment_lists" USING btree ("event_id") WHERE "event_equipment_lists"."status" = 'EDITING';--> statement-breakpoint
CREATE INDEX "event_equipment_lists_event_status_idx" ON "event_equipment_lists" USING btree ("event_id","status");--> statement-breakpoint
CREATE INDEX "event_status_logs_event_occurred_idx" ON "event_status_logs" USING btree ("event_id","occurred_at" DESC NULLS LAST,"recorded_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "events_equipment_status_idx" ON "events" USING btree ("equipment_status");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_equipment_status_check" CHECK ("events"."equipment_status" in ('AWAITING_DEFINITION', 'PLANNING', 'SENT_TO_WAREHOUSE', 'IN_SEPARATION', 'SEPARATED'));--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_field_status_check" CHECK ("events"."field_status" is null or "events"."field_status" in ('NOT_STARTED', 'ASSEMBLY_PENDING', 'ASSEMBLY_STARTED', 'ASSEMBLY', 'ASSEMBLY_FINISHED', 'EVENT_PENDING', 'EXECUTION_PENDING', 'EXECUTION_STARTED', 'IN_PROGRESS', 'EXECUTION', 'EXECUTION_FINISHED', 'DISMANTLING_PENDING', 'DISMANTLING_STARTED', 'DISMANTLING', 'DISMANTLING_FINISHED', 'FINISHED'));--> statement-breakpoint
UPDATE "events"
SET "equipment_status" = 'PLANNING'
WHERE "logistics_departure_at" IS NOT NULL
	AND "logistics_return_at" IS NOT NULL
	AND EXISTS (
		SELECT 1
		FROM "logistics_demands"
		WHERE "logistics_demands"."event_id" = "events"."id"
	);