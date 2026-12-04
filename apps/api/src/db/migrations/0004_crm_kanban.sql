CREATE TABLE "crm_event_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_event_lines_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "crm_event_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_event_types_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "crm_lead_activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"activity_type" text NOT NULL,
	"stage_id" uuid,
	"title" text NOT NULL,
	"description" text,
	"due_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"completed_by" uuid,
	"completion_notes" text,
	"require_observation" boolean DEFAULT false NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_lead_activities_type_check" CHECK ("crm_lead_activities"."activity_type" in ('STAGE_TASK', 'USER_TASK', 'NOTE')),
	CONSTRAINT "crm_lead_activities_due_at_check" CHECK (("crm_lead_activities"."activity_type" = 'NOTE' and "crm_lead_activities"."due_at" is null) or ("crm_lead_activities"."activity_type" <> 'NOTE' and "crm_lead_activities"."due_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "crm_lead_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"version_number" integer NOT NULL,
	"amount_cents" integer,
	"is_approved" boolean DEFAULT false NOT NULL,
	"notes" text,
	"original_filename" text NOT NULL,
	"storage_path" text NOT NULL,
	"mime_type" text NOT NULL,
	"file_size_bytes" integer NOT NULL,
	"uploaded_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_lead_documents_kind_check" CHECK ("crm_lead_documents"."kind" in ('BUDGET', 'PROJECT')),
	CONSTRAINT "crm_lead_documents_amount_check" CHECK ("crm_lead_documents"."kind" <> 'BUDGET' or "crm_lead_documents"."amount_cents" is not null)
);
--> statement-breakpoint
CREATE TABLE "crm_lead_event_lines" (
	"lead_id" uuid NOT NULL,
	"event_line_id" uuid NOT NULL,
	CONSTRAINT "crm_lead_event_lines_lead_id_event_line_id_pk" PRIMARY KEY("lead_id","event_line_id")
);
--> statement-breakpoint
CREATE TABLE "crm_lead_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_lead_sources_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "crm_leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stage_id" uuid NOT NULL,
	"previous_stage_id" uuid,
	"owner_user_id" uuid NOT NULL,
	"event_name" text NOT NULL,
	"lead_source_id" uuid,
	"event_type_id" uuid,
	"agency_person_id" uuid,
	"client_person_id" uuid,
	"client_pending_via_agency" boolean DEFAULT false NOT NULL,
	"contract_party_type" text,
	"venue_id" uuid,
	"expected_event_at" timestamp with time zone,
	"event_duration_minutes" integer,
	"estimated_value_cents" bigint,
	"notes" text,
	"lost_at" timestamp with time zone,
	"loss_reason_id" uuid,
	"loss_notes" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_leads_contract_party_type_check" CHECK ("crm_leads"."contract_party_type" is null or "crm_leads"."contract_party_type" in ('PF', 'PJ')),
	CONSTRAINT "crm_leads_event_duration_check" CHECK ("crm_leads"."event_duration_minutes" is null or "crm_leads"."event_duration_minutes" > 0)
);
--> statement-breakpoint
CREATE TABLE "crm_loss_reasons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_loss_reasons_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "crm_stages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"color" text DEFAULT '#334155' NOT NULL,
	"sort_order" integer NOT NULL,
	"stage_kind" text DEFAULT 'NORMAL' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"auto_task_enabled" boolean DEFAULT true NOT NULL,
	"auto_task_title" text DEFAULT 'FOLLOW-UP DA ETAPA' NOT NULL,
	"auto_task_instructions" text,
	"auto_task_deadline_days" integer DEFAULT 4 NOT NULL,
	"require_observation_to_complete" boolean DEFAULT false NOT NULL,
	"require_budget_to_advance" boolean DEFAULT false NOT NULL,
	"require_approved_budget_to_advance" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_stages_slug_unique" UNIQUE("slug"),
	CONSTRAINT "crm_stages_kind_check" CHECK ("crm_stages"."stage_kind" in ('NORMAL', 'CLOSING', 'LOST'))
);
--> statement-breakpoint
ALTER TABLE "crm_lead_activities" ADD CONSTRAINT "crm_lead_activities_lead_id_crm_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."crm_leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_lead_activities" ADD CONSTRAINT "crm_lead_activities_stage_id_crm_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."crm_stages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_lead_activities" ADD CONSTRAINT "crm_lead_activities_completed_by_users_id_fk" FOREIGN KEY ("completed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_lead_activities" ADD CONSTRAINT "crm_lead_activities_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_lead_documents" ADD CONSTRAINT "crm_lead_documents_lead_id_crm_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."crm_leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_lead_documents" ADD CONSTRAINT "crm_lead_documents_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_lead_event_lines" ADD CONSTRAINT "crm_lead_event_lines_lead_id_crm_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."crm_leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_lead_event_lines" ADD CONSTRAINT "crm_lead_event_lines_event_line_id_crm_event_lines_id_fk" FOREIGN KEY ("event_line_id") REFERENCES "public"."crm_event_lines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_stage_id_crm_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."crm_stages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_previous_stage_id_crm_stages_id_fk" FOREIGN KEY ("previous_stage_id") REFERENCES "public"."crm_stages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_lead_source_id_crm_lead_sources_id_fk" FOREIGN KEY ("lead_source_id") REFERENCES "public"."crm_lead_sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_event_type_id_crm_event_types_id_fk" FOREIGN KEY ("event_type_id") REFERENCES "public"."crm_event_types"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_agency_person_id_people_id_fk" FOREIGN KEY ("agency_person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_client_person_id_people_id_fk" FOREIGN KEY ("client_person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_loss_reason_id_crm_loss_reasons_id_fk" FOREIGN KEY ("loss_reason_id") REFERENCES "public"."crm_loss_reasons"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crm_event_lines_sort_order_idx" ON "crm_event_lines" USING btree ("sort_order");--> statement-breakpoint
CREATE INDEX "crm_event_types_sort_order_idx" ON "crm_event_types" USING btree ("sort_order");--> statement-breakpoint
CREATE INDEX "crm_lead_activities_lead_created_idx" ON "crm_lead_activities" USING btree ("lead_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "crm_lead_activities_open_stage_task_idx" ON "crm_lead_activities" USING btree ("lead_id","activity_type","stage_id") WHERE "crm_lead_activities"."completed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "crm_lead_documents_version_unique" ON "crm_lead_documents" USING btree ("lead_id","kind","version_number");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_lead_documents_one_approved_idx" ON "crm_lead_documents" USING btree ("lead_id","kind") WHERE "crm_lead_documents"."is_approved" = true;--> statement-breakpoint
CREATE INDEX "crm_lead_documents_lead_kind_idx" ON "crm_lead_documents" USING btree ("lead_id","kind");--> statement-breakpoint
CREATE INDEX "crm_lead_event_lines_event_line_id_idx" ON "crm_lead_event_lines" USING btree ("event_line_id");--> statement-breakpoint
CREATE INDEX "crm_lead_sources_sort_order_idx" ON "crm_lead_sources" USING btree ("sort_order");--> statement-breakpoint
CREATE INDEX "crm_leads_stage_id_idx" ON "crm_leads" USING btree ("stage_id");--> statement-breakpoint
CREATE INDEX "crm_leads_owner_user_id_idx" ON "crm_leads" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "crm_leads_expected_event_at_idx" ON "crm_leads" USING btree ("expected_event_at");--> statement-breakpoint
CREATE INDEX "crm_leads_client_person_id_idx" ON "crm_leads" USING btree ("client_person_id");--> statement-breakpoint
CREATE INDEX "crm_leads_agency_person_id_idx" ON "crm_leads" USING btree ("agency_person_id");--> statement-breakpoint
CREATE INDEX "crm_loss_reasons_sort_order_idx" ON "crm_loss_reasons" USING btree ("sort_order");--> statement-breakpoint
CREATE INDEX "crm_stages_sort_order_idx" ON "crm_stages" USING btree ("sort_order");--> statement-breakpoint
CREATE INDEX "crm_stages_active_idx" ON "crm_stages" USING btree ("is_active");