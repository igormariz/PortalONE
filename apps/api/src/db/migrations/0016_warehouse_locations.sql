CREATE TABLE "warehouse_contacts" (
	"warehouse_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_contacts_warehouse_id_user_id_pk" PRIMARY KEY("warehouse_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "warehouses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"address_zip_code" text,
	"address_state_id" integer NOT NULL,
	"address_city_id" integer NOT NULL,
	"address_street" text NOT NULL,
	"address_number" text,
	"address_neighborhood" text NOT NULL,
	"address_complement" text,
	"notes" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "warehouse_assets" ADD COLUMN "warehouse_id" uuid;--> statement-breakpoint
ALTER TABLE "warehouse_cases" ADD COLUMN "warehouse_id" uuid;--> statement-breakpoint
ALTER TABLE "warehouse_contacts" ADD CONSTRAINT "warehouse_contacts_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_contacts" ADD CONSTRAINT "warehouse_contacts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_address_state_id_states_id_fk" FOREIGN KEY ("address_state_id") REFERENCES "public"."states"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_address_city_id_cities_id_fk" FOREIGN KEY ("address_city_id") REFERENCES "public"."cities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "warehouse_contacts_user_id_idx" ON "warehouse_contacts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouses_name_unique" ON "warehouses" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "warehouses_state_city_idx" ON "warehouses" USING btree ("address_state_id","address_city_id");--> statement-breakpoint
CREATE INDEX "warehouses_active_idx" ON "warehouses" USING btree ("is_active");--> statement-breakpoint
ALTER TABLE "warehouse_assets" ADD CONSTRAINT "warehouse_assets_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_cases" ADD CONSTRAINT "warehouse_cases_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "warehouse_assets_warehouse_id_idx" ON "warehouse_assets" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "warehouse_cases_warehouse_id_idx" ON "warehouse_cases" USING btree ("warehouse_id");