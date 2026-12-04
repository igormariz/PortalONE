CREATE TABLE "contract_number_sequences" (
	"year" integer PRIMARY KEY NOT NULL,
	"last_number" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contract_version_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"caption" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contract_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"is_current" boolean DEFAULT false NOT NULL,
	"source_template_id" uuid,
	"source_version_id" uuid,
	"total_value_cents" integer NOT NULL,
	"body_html" text NOT NULL,
	"header_html" text DEFAULT '' NOT NULL,
	"footer_html" text DEFAULT '' NOT NULL,
	"page_settings" jsonb NOT NULL,
	"technical_specs" text DEFAULT '' NOT NULL,
	"append_technical_annex" boolean DEFAULT true NOT NULL,
	"version_notes" text,
	"snapshot_data" jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"finalized_by" uuid,
	"finalized_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contract_versions_status_check" CHECK ("contract_versions"."status" in ('DRAFT', 'FINALIZED')),
	CONSTRAINT "contract_versions_value_check" CHECK ("contract_versions"."total_value_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_number" text NOT NULL,
	"lead_id" uuid NOT NULL,
	"party_type" text NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"title" text NOT NULL,
	"current_version_id" uuid,
	"signed_version_id" uuid,
	"signed_at" timestamp with time zone,
	"canceled_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contracts_contract_number_unique" UNIQUE("contract_number"),
	CONSTRAINT "contracts_party_type_check" CHECK ("contracts"."party_type" in ('PF', 'PJ')),
	CONSTRAINT "contracts_status_check" CHECK ("contracts"."status" in ('DRAFT', 'ACTIVE', 'SIGNED', 'CANCELED'))
);
--> statement-breakpoint
ALTER TABLE "contract_version_photos" ADD CONSTRAINT "contract_version_photos_version_id_contract_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."contract_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_version_photos" ADD CONSTRAINT "contract_version_photos_asset_id_contract_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."contract_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_versions" ADD CONSTRAINT "contract_versions_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_versions" ADD CONSTRAINT "contract_versions_source_template_id_contract_templates_id_fk" FOREIGN KEY ("source_template_id") REFERENCES "public"."contract_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_versions" ADD CONSTRAINT "contract_versions_source_version_id_contract_versions_id_fk" FOREIGN KEY ("source_version_id") REFERENCES "public"."contract_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_versions" ADD CONSTRAINT "contract_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_versions" ADD CONSTRAINT "contract_versions_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_versions" ADD CONSTRAINT "contract_versions_finalized_by_users_id_fk" FOREIGN KEY ("finalized_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_lead_id_crm_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."crm_leads"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contract_version_photos_version_sort_idx" ON "contract_version_photos" USING btree ("version_id","sort_order");--> statement-breakpoint
CREATE INDEX "contract_version_photos_asset_idx" ON "contract_version_photos" USING btree ("asset_id");--> statement-breakpoint
CREATE UNIQUE INDEX "contract_versions_number_unique" ON "contract_versions" USING btree ("contract_id","version_number");--> statement-breakpoint
CREATE UNIQUE INDEX "contract_versions_one_current_idx" ON "contract_versions" USING btree ("contract_id") WHERE "contract_versions"."is_current" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "contract_versions_one_draft_idx" ON "contract_versions" USING btree ("contract_id") WHERE "contract_versions"."status" = 'DRAFT';--> statement-breakpoint
CREATE INDEX "contract_versions_contract_status_idx" ON "contract_versions" USING btree ("contract_id","status");--> statement-breakpoint
CREATE INDEX "contract_versions_source_template_idx" ON "contract_versions" USING btree ("source_template_id");--> statement-breakpoint
CREATE UNIQUE INDEX "contracts_one_active_per_lead_idx" ON "contracts" USING btree ("lead_id") WHERE "contracts"."status" <> 'CANCELED';--> statement-breakpoint
CREATE INDEX "contracts_lead_id_idx" ON "contracts" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "contracts_status_idx" ON "contracts" USING btree ("status");--> statement-breakpoint
CREATE INDEX "contracts_created_by_idx" ON "contracts" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "contracts_updated_at_idx" ON "contracts" USING btree ("updated_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_current_version_id_contract_versions_id_fk" FOREIGN KEY ("current_version_id") REFERENCES "public"."contract_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_signed_version_id_contract_versions_id_fk" FOREIGN KEY ("signed_version_id") REFERENCES "public"."contract_versions"("id") ON DELETE set null ON UPDATE no action;