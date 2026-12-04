CREATE TABLE "contract_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"original_filename" text NOT NULL,
	"storage_path" text NOT NULL,
	"mime_type" text NOT NULL,
	"file_size_bytes" integer NOT NULL,
	"width_px" integer,
	"height_px" integer,
	"uploaded_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contract_assets_kind_check" CHECK ("contract_assets"."kind" in ('BACKGROUND', 'INLINE_IMAGE', 'HEADER_FOOTER', 'PROJECT_PHOTO'))
);
--> statement-breakpoint
CREATE TABLE "contract_template_event_lines" (
	"template_id" uuid NOT NULL,
	"event_line_id" uuid NOT NULL,
	CONSTRAINT "contract_template_event_lines_template_id_event_line_id_pk" PRIMARY KEY("template_id","event_line_id")
);
--> statement-breakpoint
CREATE TABLE "contract_template_event_types" (
	"template_id" uuid NOT NULL,
	"event_type_id" uuid NOT NULL,
	CONSTRAINT "contract_template_event_types_template_id_event_type_id_pk" PRIMARY KEY("template_id","event_type_id")
);
--> statement-breakpoint
CREATE TABLE "contract_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"visibility" text DEFAULT 'PUBLIC' NOT NULL,
	"party_type" text DEFAULT 'BOTH' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"body_html" text NOT NULL,
	"header_html" text DEFAULT '' NOT NULL,
	"footer_html" text DEFAULT '' NOT NULL,
	"page_settings" jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contract_templates_slug_unique" UNIQUE("slug"),
	CONSTRAINT "contract_templates_visibility_check" CHECK ("contract_templates"."visibility" in ('PUBLIC', 'PRIVATE')),
	CONSTRAINT "contract_templates_party_type_check" CHECK ("contract_templates"."party_type" in ('PF', 'PJ', 'BOTH'))
);
--> statement-breakpoint
ALTER TABLE "contract_assets" ADD CONSTRAINT "contract_assets_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_template_event_lines" ADD CONSTRAINT "contract_template_event_lines_template_id_contract_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."contract_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_template_event_lines" ADD CONSTRAINT "contract_template_event_lines_event_line_id_crm_event_lines_id_fk" FOREIGN KEY ("event_line_id") REFERENCES "public"."crm_event_lines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_template_event_types" ADD CONSTRAINT "contract_template_event_types_template_id_contract_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."contract_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_template_event_types" ADD CONSTRAINT "contract_template_event_types_event_type_id_crm_event_types_id_fk" FOREIGN KEY ("event_type_id") REFERENCES "public"."crm_event_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_templates" ADD CONSTRAINT "contract_templates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_templates" ADD CONSTRAINT "contract_templates_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contract_template_event_lines_event_line_id_idx" ON "contract_template_event_lines" USING btree ("event_line_id");--> statement-breakpoint
CREATE INDEX "contract_template_event_types_event_type_id_idx" ON "contract_template_event_types" USING btree ("event_type_id");--> statement-breakpoint
CREATE INDEX "contract_templates_visibility_created_by_idx" ON "contract_templates" USING btree ("visibility","created_by");--> statement-breakpoint
CREATE INDEX "contract_templates_party_type_idx" ON "contract_templates" USING btree ("party_type");--> statement-breakpoint
CREATE INDEX "contract_templates_updated_at_idx" ON "contract_templates" USING btree ("updated_at" DESC NULLS LAST);