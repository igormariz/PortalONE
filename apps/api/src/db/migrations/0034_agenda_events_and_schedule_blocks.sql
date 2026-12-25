CREATE TABLE "user_schedule_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"start_date" text NOT NULL,
	"end_date" text NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_schedule_blocks_start_date_check" CHECK ("user_schedule_blocks"."start_date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "user_schedule_blocks_end_date_check" CHECK ("user_schedule_blocks"."end_date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "user_schedule_blocks_range_check" CHECK ("user_schedule_blocks"."end_date" >= "user_schedule_blocks"."start_date")
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "lead_source_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "client_budget_cents" integer;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "estimated_value_cents" bigint;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "contract_party_type" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "event_duration_minutes" integer;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "date_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_schedule_blocks" ADD CONSTRAINT "user_schedule_blocks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_schedule_blocks_user_id_idx" ON "user_schedule_blocks" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_schedule_blocks_start_date_idx" ON "user_schedule_blocks" USING btree ("start_date");--> statement-breakpoint
CREATE INDEX "user_schedule_blocks_end_date_idx" ON "user_schedule_blocks" USING btree ("end_date");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_lead_source_id_crm_lead_sources_id_fk" FOREIGN KEY ("lead_source_id") REFERENCES "public"."crm_lead_sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_lead_source_id_idx" ON "events" USING btree ("lead_source_id");--> statement-breakpoint
CREATE INDEX "events_date_changed_at_idx" ON "events" USING btree ("date_changed_at");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_contract_party_type_check" CHECK ("events"."contract_party_type" is null or "events"."contract_party_type" in ('PF', 'PJ'));--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_client_budget_check" CHECK ("events"."client_budget_cents" is null or "events"."client_budget_cents" >= 0);--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_estimated_value_check" CHECK ("events"."estimated_value_cents" is null or "events"."estimated_value_cents" >= 0);--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_event_duration_check" CHECK ("events"."event_duration_minutes" is null or "events"."event_duration_minutes" > 0);