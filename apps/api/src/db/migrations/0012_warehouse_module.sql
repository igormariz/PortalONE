CREATE SEQUENCE "public"."warehouse_asset_history_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "warehouse_asset_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seq" bigint DEFAULT nextval('warehouse_asset_history_seq') NOT NULL,
	"entity_type" text NOT NULL,
	"asset_id" uuid,
	"case_id" uuid,
	"action" text NOT NULL,
	"from_status" text,
	"to_status" text,
	"related_case_id" uuid,
	"notes" text,
	"actor_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_asset_history_entity_type_check" CHECK ("warehouse_asset_history"."entity_type" in ('ASSET', 'CASE')),
	CONSTRAINT "warehouse_asset_history_action_check" CHECK ("warehouse_asset_history"."action" in ('CREATED', 'UPDATED', 'STATUS_CHANGED', 'LINKED_TO_CASE', 'UNLINKED_FROM_CASE', 'RETIRED', 'INTEGRITY_CHANGED')),
	CONSTRAINT "warehouse_asset_history_polymorphic_check" CHECK ((("warehouse_asset_history"."entity_type" = 'ASSET' and "warehouse_asset_history"."asset_id" is not null and "warehouse_asset_history"."case_id" is null) or ("warehouse_asset_history"."entity_type" = 'CASE' and "warehouse_asset_history"."case_id" is not null and "warehouse_asset_history"."asset_id" is null)))
);
--> statement-breakpoint
CREATE TABLE "warehouse_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"asset_code" text NOT NULL,
	"item_model_id" uuid NOT NULL,
	"case_id" uuid,
	"status" text DEFAULT 'DISPONIVEL' NOT NULL,
	"serial_number" text,
	"location_label" text,
	"notes" text,
	"retired_at" timestamp with time zone,
	"retired_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_assets_asset_code_unique" UNIQUE("asset_code"),
	CONSTRAINT "warehouse_assets_status_check" CHECK ("warehouse_assets"."status" in ('DISPONIVEL', 'MANUTENCAO', 'AVARIADO', 'BAIXADO'))
);
--> statement-breakpoint
CREATE TABLE "warehouse_bundle_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bundle_id" uuid NOT NULL,
	"item_model_id" uuid,
	"case_model_id" uuid,
	"quantity" integer NOT NULL,
	CONSTRAINT "warehouse_bundle_items_quantity_check" CHECK ("warehouse_bundle_items"."quantity" >= 1),
	CONSTRAINT "warehouse_bundle_items_polymorphic_check" CHECK ((("warehouse_bundle_items"."item_model_id" is not null and "warehouse_bundle_items"."case_model_id" is null) or ("warehouse_bundle_items"."item_model_id" is null and "warehouse_bundle_items"."case_model_id" is not null)))
);
--> statement-breakpoint
CREATE TABLE "warehouse_bundles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouse_case_model_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_model_id" uuid NOT NULL,
	"item_model_id" uuid NOT NULL,
	"expected_quantity" integer NOT NULL,
	CONSTRAINT "warehouse_case_model_items_expected_quantity_check" CHECK ("warehouse_case_model_items"."expected_quantity" >= 1)
);
--> statement-breakpoint
CREATE TABLE "warehouse_case_models" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"tare_weight_kg" numeric(10, 3),
	"image_path" text,
	"thumb_path" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouse_cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_code" text NOT NULL,
	"case_model_id" uuid NOT NULL,
	"status" text DEFAULT 'DISPONIVEL' NOT NULL,
	"integrity_status" text DEFAULT 'INCOMPLETO' NOT NULL,
	"serial_number" text,
	"location_label" text,
	"notes" text,
	"retired_at" timestamp with time zone,
	"retired_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_cases_case_code_unique" UNIQUE("case_code"),
	CONSTRAINT "warehouse_cases_status_check" CHECK ("warehouse_cases"."status" in ('DISPONIVEL', 'MANUTENCAO', 'AVARIADO', 'BAIXADO')),
	CONSTRAINT "warehouse_cases_integrity_status_check" CHECK ("warehouse_cases"."integrity_status" in ('COMPLETO', 'INCOMPLETO', 'AVARIADO'))
);
--> statement-breakpoint
CREATE TABLE "warehouse_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"prefix" text NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_categories_prefix_format" CHECK ("warehouse_categories"."prefix" ~ '^[A-Z0-9]{2,8}$')
);
--> statement-breakpoint
CREATE TABLE "warehouse_code_counters" (
	"scope" text NOT NULL,
	"category_id" uuid NOT NULL,
	"last_number" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "warehouse_code_counters_scope_category_id_pk" PRIMARY KEY("scope","category_id"),
	CONSTRAINT "warehouse_code_counters_scope_check" CHECK ("warehouse_code_counters"."scope" in ('ASSET', 'CASE')),
	CONSTRAINT "warehouse_code_counters_last_number_check" CHECK ("warehouse_code_counters"."last_number" >= 0)
);
--> statement-breakpoint
CREATE TABLE "warehouse_item_models" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category_id" uuid NOT NULL,
	"name" text NOT NULL,
	"brand" text,
	"model_code" text,
	"item_kind" text DEFAULT 'EQUIPAMENTO' NOT NULL,
	"description" text,
	"weight_kg" numeric(10, 3),
	"power_watts" integer,
	"image_path" text,
	"thumb_path" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_item_models_kind_check" CHECK ("warehouse_item_models"."item_kind" in ('EQUIPAMENTO', 'ACESSORIO'))
);
--> statement-breakpoint
ALTER TABLE "warehouse_asset_history" ADD CONSTRAINT "warehouse_asset_history_asset_id_warehouse_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."warehouse_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_asset_history" ADD CONSTRAINT "warehouse_asset_history_case_id_warehouse_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."warehouse_cases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_asset_history" ADD CONSTRAINT "warehouse_asset_history_related_case_id_warehouse_cases_id_fk" FOREIGN KEY ("related_case_id") REFERENCES "public"."warehouse_cases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_asset_history" ADD CONSTRAINT "warehouse_asset_history_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_assets" ADD CONSTRAINT "warehouse_assets_item_model_id_warehouse_item_models_id_fk" FOREIGN KEY ("item_model_id") REFERENCES "public"."warehouse_item_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_assets" ADD CONSTRAINT "warehouse_assets_case_id_warehouse_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."warehouse_cases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_bundle_items" ADD CONSTRAINT "warehouse_bundle_items_bundle_id_warehouse_bundles_id_fk" FOREIGN KEY ("bundle_id") REFERENCES "public"."warehouse_bundles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_bundle_items" ADD CONSTRAINT "warehouse_bundle_items_item_model_id_warehouse_item_models_id_fk" FOREIGN KEY ("item_model_id") REFERENCES "public"."warehouse_item_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_bundle_items" ADD CONSTRAINT "warehouse_bundle_items_case_model_id_warehouse_case_models_id_fk" FOREIGN KEY ("case_model_id") REFERENCES "public"."warehouse_case_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_case_model_items" ADD CONSTRAINT "warehouse_case_model_items_case_model_id_warehouse_case_models_id_fk" FOREIGN KEY ("case_model_id") REFERENCES "public"."warehouse_case_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_case_model_items" ADD CONSTRAINT "warehouse_case_model_items_item_model_id_warehouse_item_models_id_fk" FOREIGN KEY ("item_model_id") REFERENCES "public"."warehouse_item_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_case_models" ADD CONSTRAINT "warehouse_case_models_category_id_warehouse_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."warehouse_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_cases" ADD CONSTRAINT "warehouse_cases_case_model_id_warehouse_case_models_id_fk" FOREIGN KEY ("case_model_id") REFERENCES "public"."warehouse_case_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_code_counters" ADD CONSTRAINT "warehouse_code_counters_category_id_warehouse_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."warehouse_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_item_models" ADD CONSTRAINT "warehouse_item_models_category_id_warehouse_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."warehouse_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "warehouse_asset_history_asset_seq_idx" ON "warehouse_asset_history" USING btree ("asset_id","seq" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "warehouse_asset_history_case_seq_idx" ON "warehouse_asset_history" USING btree ("case_id","seq" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "warehouse_assets_model_status_idx" ON "warehouse_assets" USING btree ("item_model_id","status");--> statement-breakpoint
CREATE INDEX "warehouse_assets_case_id_idx" ON "warehouse_assets" USING btree ("case_id");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_bundle_items_item_unique" ON "warehouse_bundle_items" USING btree ("bundle_id","item_model_id") WHERE "warehouse_bundle_items"."item_model_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_bundle_items_case_unique" ON "warehouse_bundle_items" USING btree ("bundle_id","case_model_id") WHERE "warehouse_bundle_items"."case_model_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_bundles_name_unique" ON "warehouse_bundles" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "warehouse_bundles_active_idx" ON "warehouse_bundles" USING btree ("is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_case_model_items_unique" ON "warehouse_case_model_items" USING btree ("case_model_id","item_model_id");--> statement-breakpoint
CREATE INDEX "warehouse_case_models_category_active_idx" ON "warehouse_case_models" USING btree ("category_id","is_active");--> statement-breakpoint
CREATE INDEX "warehouse_case_models_name_idx" ON "warehouse_case_models" USING btree ("name");--> statement-breakpoint
CREATE INDEX "warehouse_cases_model_status_idx" ON "warehouse_cases" USING btree ("case_model_id","status");--> statement-breakpoint
CREATE INDEX "warehouse_cases_integrity_status_idx" ON "warehouse_cases" USING btree ("integrity_status");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_categories_name_unique" ON "warehouse_categories" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_categories_prefix_unique" ON "warehouse_categories" USING btree (upper("prefix"));--> statement-breakpoint
CREATE INDEX "warehouse_categories_active_idx" ON "warehouse_categories" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "warehouse_item_models_category_active_idx" ON "warehouse_item_models" USING btree ("category_id","is_active");--> statement-breakpoint
CREATE INDEX "warehouse_item_models_name_idx" ON "warehouse_item_models" USING btree ("name");