ALTER TABLE "crm_leads" ADD COLUMN "video_notes" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "piso_light_way" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "pixel_line" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "dj_person_id" uuid;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "dj_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "vj_person_id" uuid;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "vj_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "band_person_id" uuid;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "band_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "video_notes" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "piso_light_way" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "pixel_line" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "dj_person_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "dj_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "vj_person_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "vj_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "band_person_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "band_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_dj_person_id_people_id_fk" FOREIGN KEY ("dj_person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_vj_person_id_people_id_fk" FOREIGN KEY ("vj_person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_band_person_id_people_id_fk" FOREIGN KEY ("band_person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_dj_person_id_people_id_fk" FOREIGN KEY ("dj_person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_vj_person_id_people_id_fk" FOREIGN KEY ("vj_person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_band_person_id_people_id_fk" FOREIGN KEY ("band_person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crm_leads_dj_person_id_idx" ON "crm_leads" USING btree ("dj_person_id");--> statement-breakpoint
CREATE INDEX "crm_leads_vj_person_id_idx" ON "crm_leads" USING btree ("vj_person_id");--> statement-breakpoint
CREATE INDEX "crm_leads_band_person_id_idx" ON "crm_leads" USING btree ("band_person_id");--> statement-breakpoint
CREATE INDEX "events_dj_person_id_idx" ON "events" USING btree ("dj_person_id");--> statement-breakpoint
CREATE INDEX "events_vj_person_id_idx" ON "events" USING btree ("vj_person_id");--> statement-breakpoint
CREATE INDEX "events_band_person_id_idx" ON "events" USING btree ("band_person_id");