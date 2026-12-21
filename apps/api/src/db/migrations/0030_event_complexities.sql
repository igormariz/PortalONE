CREATE TABLE "crm_event_complexities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "event_complexity_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "event_complexity_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "crm_event_complexities_name_lower_unique" ON "crm_event_complexities" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "crm_event_complexities_sort_order_idx" ON "crm_event_complexities" USING btree ("sort_order");--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_event_complexity_id_crm_event_complexities_id_fk" FOREIGN KEY ("event_complexity_id") REFERENCES "public"."crm_event_complexities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_event_complexity_id_crm_event_complexities_id_fk" FOREIGN KEY ("event_complexity_id") REFERENCES "public"."crm_event_complexities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crm_leads_event_complexity_id_idx" ON "crm_leads" USING btree ("event_complexity_id");--> statement-breakpoint
CREATE INDEX "events_event_complexity_id_idx" ON "events" USING btree ("event_complexity_id");--> statement-breakpoint
INSERT INTO "crm_event_complexities" ("name", "sort_order", "is_active")
VALUES
	('Baixa', 10, true),
	('Média', 20, true),
	('Alta', 30, true)
ON CONFLICT DO NOTHING;
