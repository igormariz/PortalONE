CREATE TABLE "event_team_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"event_team_day_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"job_function_id" uuid,
	"role_label_snapshot" text DEFAULT '' NOT NULL,
	"fee_cents" integer,
	"travel_extra_cents" integer,
	"other_extra_cents" integer,
	"attendance_status" text DEFAULT 'PENDING' NOT NULL,
	"added_by_coordinator" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_team_assignments_attendance_status_check" CHECK ("event_team_assignments"."attendance_status" in ('PENDING', 'PRESENT', 'ABSENT')),
	CONSTRAINT "event_team_assignments_fee_cents_check" CHECK ("event_team_assignments"."fee_cents" is null or "event_team_assignments"."fee_cents" >= 0),
	CONSTRAINT "event_team_assignments_travel_extra_cents_check" CHECK ("event_team_assignments"."travel_extra_cents" is null or "event_team_assignments"."travel_extra_cents" >= 0),
	CONSTRAINT "event_team_assignments_other_extra_cents_check" CHECK ("event_team_assignments"."other_extra_cents" is null or "event_team_assignments"."other_extra_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "event_team_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"stage_type" text NOT NULL,
	"day_number" integer NOT NULL,
	"work_date" text NOT NULL,
	"start_time" text,
	"end_time" text,
	"added_by_coordinator" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_team_days_stage_type_check" CHECK ("event_team_days"."stage_type" in ('MONTAGEM', 'EXECUCAO', 'DESMONTAGEM')),
	CONSTRAINT "event_team_days_day_number_check" CHECK ("event_team_days"."day_number" >= 1),
	CONSTRAINT "event_team_days_work_date_check" CHECK ("event_team_days"."work_date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "event_team_days_start_time_check" CHECK ("event_team_days"."start_time" is null or "event_team_days"."start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "event_team_days_end_time_check" CHECK ("event_team_days"."end_time" is null or "event_team_days"."end_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "coordinator_user_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "coordinator_job_function_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "coordinator_fee_cents" integer;--> statement-breakpoint
ALTER TABLE "event_team_assignments" ADD CONSTRAINT "event_team_assignments_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_team_assignments" ADD CONSTRAINT "event_team_assignments_event_team_day_id_event_team_days_id_fk" FOREIGN KEY ("event_team_day_id") REFERENCES "public"."event_team_days"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_team_assignments" ADD CONSTRAINT "event_team_assignments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_team_assignments" ADD CONSTRAINT "event_team_assignments_job_function_id_user_job_functions_id_fk" FOREIGN KEY ("job_function_id") REFERENCES "public"."user_job_functions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_team_days" ADD CONSTRAINT "event_team_days_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "event_team_assignments_day_user_unique" ON "event_team_assignments" USING btree ("event_team_day_id","user_id");--> statement-breakpoint
CREATE INDEX "event_team_assignments_user_event_idx" ON "event_team_assignments" USING btree ("user_id","event_id");--> statement-breakpoint
CREATE INDEX "event_team_assignments_event_id_idx" ON "event_team_assignments" USING btree ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "event_team_days_event_stage_day_unique" ON "event_team_days" USING btree ("event_id","stage_type","day_number");--> statement-breakpoint
CREATE INDEX "event_team_days_event_stage_date_idx" ON "event_team_days" USING btree ("event_id","stage_type","work_date");--> statement-breakpoint
CREATE INDEX "event_team_days_work_date_idx" ON "event_team_days" USING btree ("work_date");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_coordinator_user_id_users_id_fk" FOREIGN KEY ("coordinator_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_coordinator_job_function_id_user_job_functions_id_fk" FOREIGN KEY ("coordinator_job_function_id") REFERENCES "public"."user_job_functions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_coordinator_user_id_idx" ON "events" USING btree ("coordinator_user_id");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_coordinator_fee_cents_check" CHECK ("events"."coordinator_fee_cents" is null or "events"."coordinator_fee_cents" >= 0);