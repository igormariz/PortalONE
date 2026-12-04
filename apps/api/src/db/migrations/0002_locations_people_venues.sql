CREATE TABLE "cities" (
	"id" integer PRIMARY KEY NOT NULL,
	"state_id" integer NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "states" (
	"id" integer PRIMARY KEY NOT NULL,
	"uf" varchar(2) NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "states_uf_unique" UNIQUE("uf")
);
--> statement-breakpoint
CREATE TABLE "people" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"is_pf" boolean DEFAULT true NOT NULL,
	"is_pj" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"name" text,
	"cpf" text,
	"birth_date" date,
	"profession_role" text,
	"trade_name" text,
	"legal_name" text,
	"cnpj" text,
	"state_registration" text,
	"municipal_registration" text,
	"is_simples_nacional" boolean,
	"business_activity" text,
	"legal_rep_name" text,
	"legal_rep_cpf" text,
	"legal_rep_email" text,
	"legal_rep_phone" text,
	"legal_rep_role" text,
	"email" text,
	"phones" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pix_keys" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"website_social" text,
	"address_zip_code" text,
	"address_street" text,
	"address_number" text,
	"address_complement" text,
	"address_neighborhood" text,
	"address_state_id" integer,
	"address_city_id" integer,
	"extra_contacts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "people_profile_check" CHECK ("people"."is_pf" = true OR "people"."is_pj" = true)
);
--> statement-breakpoint
CREATE TABLE "person_category_links" (
	"person_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	CONSTRAINT "person_category_links_person_id_category_id_pk" PRIMARY KEY("person_id","category_id")
);
--> statement-breakpoint
CREATE TABLE "person_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "person_categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "venue_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "venue_types_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "venues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"venue_type_id" uuid NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"address_zip_code" text,
	"address_state_id" integer NOT NULL,
	"address_city_id" integer NOT NULL,
	"address_street" text NOT NULL,
	"address_number" text,
	"address_neighborhood" text NOT NULL,
	"address_complement" text,
	"google_maps_url" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cities" ADD CONSTRAINT "cities_state_id_states_id_fk" FOREIGN KEY ("state_id") REFERENCES "public"."states"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_address_state_id_states_id_fk" FOREIGN KEY ("address_state_id") REFERENCES "public"."states"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_address_city_id_cities_id_fk" FOREIGN KEY ("address_city_id") REFERENCES "public"."cities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_category_links" ADD CONSTRAINT "person_category_links_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_category_links" ADD CONSTRAINT "person_category_links_category_id_person_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."person_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venues" ADD CONSTRAINT "venues_venue_type_id_venue_types_id_fk" FOREIGN KEY ("venue_type_id") REFERENCES "public"."venue_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venues" ADD CONSTRAINT "venues_address_state_id_states_id_fk" FOREIGN KEY ("address_state_id") REFERENCES "public"."states"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venues" ADD CONSTRAINT "venues_address_city_id_cities_id_fk" FOREIGN KEY ("address_city_id") REFERENCES "public"."cities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venues" ADD CONSTRAINT "venues_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cities_state_id_name_idx" ON "cities" USING btree ("state_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "people_cpf_unique" ON "people" USING btree ("cpf") WHERE "people"."cpf" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "people_cnpj_unique" ON "people" USING btree ("cnpj") WHERE "people"."cnpj" is not null;--> statement-breakpoint
CREATE INDEX "people_active_idx" ON "people" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "people_display_name_idx" ON "people" USING btree ("trade_name","name","legal_name");--> statement-breakpoint
CREATE INDEX "person_category_links_category_id_idx" ON "person_category_links" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "venues_state_city_idx" ON "venues" USING btree ("address_state_id","address_city_id");--> statement-breakpoint
CREATE INDEX "venues_type_idx" ON "venues" USING btree ("venue_type_id");--> statement-breakpoint
CREATE INDEX "venues_active_idx" ON "venues" USING btree ("is_active");