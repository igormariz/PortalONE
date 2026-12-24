CREATE TABLE "logistics_team_template_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" uuid NOT NULL,
	"scope" text NOT NULL,
	"job_role_id" uuid,
	"job_function_id" uuid,
	"function_group_name" text,
	"min_level" integer,
	"quantity" integer NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "logistics_team_template_items_scope_check" CHECK ("logistics_team_template_items"."scope" in ('REGULAR', 'TECHNICAL_EXECUTION')),
	CONSTRAINT "logistics_team_template_items_quantity_check" CHECK ("logistics_team_template_items"."quantity" >= 1),
	CONSTRAINT "logistics_team_template_items_min_level_check" CHECK ("logistics_team_template_items"."min_level" is null or "logistics_team_template_items"."min_level" >= 1)
);
--> statement-breakpoint
CREATE TABLE "logistics_team_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_type_id" uuid NOT NULL,
	"event_complexity_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "logistics_team_template_items" ADD CONSTRAINT "logistics_team_template_items_template_id_logistics_team_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."logistics_team_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_team_template_items" ADD CONSTRAINT "logistics_team_template_items_job_role_id_user_job_roles_id_fk" FOREIGN KEY ("job_role_id") REFERENCES "public"."user_job_roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_team_template_items" ADD CONSTRAINT "logistics_team_template_items_job_function_id_user_job_functions_id_fk" FOREIGN KEY ("job_function_id") REFERENCES "public"."user_job_functions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_team_templates" ADD CONSTRAINT "logistics_team_templates_event_type_id_crm_event_types_id_fk" FOREIGN KEY ("event_type_id") REFERENCES "public"."crm_event_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logistics_team_templates" ADD CONSTRAINT "logistics_team_templates_event_complexity_id_crm_event_complexities_id_fk" FOREIGN KEY ("event_complexity_id") REFERENCES "public"."crm_event_complexities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "logistics_team_template_items_technical_unique" ON "logistics_team_template_items" USING btree ("template_id","job_role_id",coalesce("min_level", 0)) WHERE "logistics_team_template_items"."scope" = 'TECHNICAL_EXECUTION';--> statement-breakpoint
CREATE UNIQUE INDEX "logistics_team_template_items_regular_function_unique" ON "logistics_team_template_items" USING btree ("template_id","job_function_id") WHERE "logistics_team_template_items"."scope" = 'REGULAR' and "logistics_team_template_items"."job_function_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "logistics_team_template_items_regular_group_unique" ON "logistics_team_template_items" USING btree ("template_id","function_group_name",coalesce("min_level", 0)) WHERE "logistics_team_template_items"."scope" = 'REGULAR' and "logistics_team_template_items"."function_group_name" is not null;--> statement-breakpoint
CREATE INDEX "logistics_team_template_items_template_id_idx" ON "logistics_team_template_items" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "logistics_team_template_items_job_role_id_idx" ON "logistics_team_template_items" USING btree ("job_role_id");--> statement-breakpoint
CREATE INDEX "logistics_team_template_items_job_function_id_idx" ON "logistics_team_template_items" USING btree ("job_function_id");--> statement-breakpoint
CREATE UNIQUE INDEX "logistics_team_templates_event_type_complexity_unique" ON "logistics_team_templates" USING btree ("event_type_id","event_complexity_id");--> statement-breakpoint
CREATE INDEX "logistics_team_templates_event_complexity_id_idx" ON "logistics_team_templates" USING btree ("event_complexity_id");