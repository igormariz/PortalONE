CREATE TABLE "system_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"coordinator_allow_custom_datetime" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "system_settings_singleton_check" CHECK ("system_settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "user_job_function_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"job_function_id" uuid NOT NULL,
	"family" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_job_function_assignments_family_check" CHECK ("user_job_function_assignments"."family" in ('AUXILIAR', 'COORDENADOR', 'PRODUTOR', 'FREELANCER'))
);
--> statement-breakpoint
CREATE TABLE "user_job_functions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family" text NOT NULL,
	"level" integer NOT NULL,
	"fixed_fee_cents" integer DEFAULT 0 NOT NULL,
	"travel_extra_cents" integer DEFAULT 0 NOT NULL,
	"fixed_dates_per_month" integer DEFAULT 0 NOT NULL,
	"mission" text DEFAULT '' NOT NULL,
	"technical_requirements" text DEFAULT '' NOT NULL,
	"main_responsibilities" text DEFAULT '' NOT NULL,
	"behavioral_competencies" text DEFAULT '' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_job_functions_family_check" CHECK ("user_job_functions"."family" in ('AUXILIAR', 'COORDENADOR', 'PRODUTOR', 'FREELANCER')),
	CONSTRAINT "user_job_functions_level_check" CHECK ("user_job_functions"."level" >= 1),
	CONSTRAINT "user_job_functions_fixed_fee_cents_check" CHECK ("user_job_functions"."fixed_fee_cents" >= 0),
	CONSTRAINT "user_job_functions_travel_extra_cents_check" CHECK ("user_job_functions"."travel_extra_cents" >= 0),
	CONSTRAINT "user_job_functions_fixed_dates_per_month_check" CHECK ("user_job_functions"."fixed_dates_per_month" >= 0)
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "is_travel" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "venues" ADD COLUMN "is_travel" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_job_function_assignments" ADD CONSTRAINT "user_job_function_assignments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_job_function_assignments" ADD CONSTRAINT "user_job_function_assignments_job_function_id_user_job_functions_id_fk" FOREIGN KEY ("job_function_id") REFERENCES "public"."user_job_functions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "user_job_function_assignments_user_family_unique" ON "user_job_function_assignments" USING btree ("user_id","family");--> statement-breakpoint
CREATE INDEX "user_job_function_assignments_job_function_id_idx" ON "user_job_function_assignments" USING btree ("job_function_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_job_functions_family_level_unique" ON "user_job_functions" USING btree ("family","level");