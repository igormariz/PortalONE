CREATE TABLE "warehouse_maintenance_costs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"maintenance_order_id" uuid NOT NULL,
	"category" text DEFAULT 'OUTRO' NOT NULL,
	"description" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"cost_date" text NOT NULL,
	"supplier_person_id" uuid,
	"cost_center_unit_id" uuid,
	"invoice_number" text,
	"notes" text,
	"created_by_user_id" uuid NOT NULL,
	"created_by_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_maintenance_costs_category_check" CHECK ("warehouse_maintenance_costs"."category" in ('PECA', 'MAO_DE_OBRA', 'FRETE', 'DIAGNOSTICO', 'OUTRO')),
	CONSTRAINT "warehouse_maintenance_costs_amount_check" CHECK ("warehouse_maintenance_costs"."amount_cents" > 0),
	CONSTRAINT "warehouse_maintenance_costs_date_format" CHECK ("warehouse_maintenance_costs"."cost_date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
);
--> statement-breakpoint
CREATE TABLE "warehouse_maintenance_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"maintenance_order_id" uuid NOT NULL,
	"action" text NOT NULL,
	"summary" text NOT NULL,
	"details" text,
	"actor_user_id" uuid NOT NULL,
	"actor_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" DROP CONSTRAINT "warehouse_maintenance_orders_status_check";--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "order_number" integer;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "order_code" text;--> statement-breakpoint
WITH "numbered" AS (
	SELECT "id", row_number() OVER (ORDER BY "created_at" ASC, "id" ASC) AS "rn"
	FROM "warehouse_maintenance_orders"
)
UPDATE "warehouse_maintenance_orders" AS "o"
SET "order_number" = "numbered"."rn",
	"order_code" = 'OS' || lpad("numbered"."rn"::text, 5, '0')
FROM "numbered"
WHERE "o"."id" = "numbered"."id";--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ALTER COLUMN "order_number" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ALTER COLUMN "order_code" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "origin" text DEFAULT 'RETURN_CHECK' NOT NULL;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "maintenance_type" text DEFAULT 'INTERNAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "unit_id" uuid;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "external_provider_person_id" uuid;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "cost_center_unit_id" uuid;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "assigned_technician_name" text;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "sent_to_external_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "expected_return_date" date;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "returned_from_external_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "diagnosis_notes" text;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "total_cost_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD COLUMN "resolved_by_name" text;--> statement-breakpoint
UPDATE "warehouse_maintenance_orders" AS "o"
SET "unit_id" = COALESCE(
	(SELECT "c"."warehouse_id" FROM "warehouse_cases" AS "c" WHERE "c"."id" = "o"."case_id"),
	(SELECT "a"."warehouse_id" FROM "warehouse_assets" AS "a" WHERE "a"."id" = "o"."asset_id")
)
WHERE "o"."unit_id" IS NULL;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_costs" ADD CONSTRAINT "warehouse_maintenance_costs_maintenance_order_id_warehouse_maintenance_orders_id_fk" FOREIGN KEY ("maintenance_order_id") REFERENCES "public"."warehouse_maintenance_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_costs" ADD CONSTRAINT "warehouse_maintenance_costs_supplier_person_id_people_id_fk" FOREIGN KEY ("supplier_person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_costs" ADD CONSTRAINT "warehouse_maintenance_costs_cost_center_unit_id_warehouses_id_fk" FOREIGN KEY ("cost_center_unit_id") REFERENCES "public"."warehouses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_costs" ADD CONSTRAINT "warehouse_maintenance_costs_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_logs" ADD CONSTRAINT "warehouse_maintenance_logs_maintenance_order_id_warehouse_maintenance_orders_id_fk" FOREIGN KEY ("maintenance_order_id") REFERENCES "public"."warehouse_maintenance_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_logs" ADD CONSTRAINT "warehouse_maintenance_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "warehouse_maintenance_costs_order_date_idx" ON "warehouse_maintenance_costs" USING btree ("maintenance_order_id","cost_date" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "warehouse_maintenance_costs_cost_center_idx" ON "warehouse_maintenance_costs" USING btree ("cost_center_unit_id");--> statement-breakpoint
CREATE INDEX "warehouse_maintenance_logs_order_created_idx" ON "warehouse_maintenance_logs" USING btree ("maintenance_order_id","created_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_unit_id_warehouses_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."warehouses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_external_provider_person_id_people_id_fk" FOREIGN KEY ("external_provider_person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_cost_center_unit_id_warehouses_id_fk" FOREIGN KEY ("cost_center_unit_id") REFERENCES "public"."warehouses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_maintenance_orders_order_number_unique" ON "warehouse_maintenance_orders" USING btree ("order_number");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_maintenance_orders_order_code_unique" ON "warehouse_maintenance_orders" USING btree ("order_code");--> statement-breakpoint
CREATE INDEX "warehouse_maintenance_orders_status_type_idx" ON "warehouse_maintenance_orders" USING btree ("status","maintenance_type");--> statement-breakpoint
CREATE INDEX "warehouse_maintenance_orders_external_provider_idx" ON "warehouse_maintenance_orders" USING btree ("external_provider_person_id");--> statement-breakpoint
CREATE INDEX "warehouse_maintenance_orders_unit_idx" ON "warehouse_maintenance_orders" USING btree ("unit_id");--> statement-breakpoint
CREATE INDEX "warehouse_maintenance_orders_cost_center_idx" ON "warehouse_maintenance_orders" USING btree ("cost_center_unit_id");--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_origin_check" CHECK ("warehouse_maintenance_orders"."origin" in ('RETURN_CHECK', 'MANUAL'));--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_maintenance_type_check" CHECK ("warehouse_maintenance_orders"."maintenance_type" in ('INTERNAL', 'EXTERNAL'));--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_total_cost_check" CHECK ("warehouse_maintenance_orders"."total_cost_cents" >= 0);--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_order_code_format" CHECK ("warehouse_maintenance_orders"."order_code" ~ '^OS[0-9]{5,}$');--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_order_number_check" CHECK ("warehouse_maintenance_orders"."order_number" > 0);--> statement-breakpoint
ALTER TABLE "warehouse_maintenance_orders" ADD CONSTRAINT "warehouse_maintenance_orders_status_check" CHECK ("warehouse_maintenance_orders"."status" in ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'DISCARDED'));