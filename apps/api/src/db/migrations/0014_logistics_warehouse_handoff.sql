ALTER TABLE "events" ADD COLUMN "logistics_list_status" text DEFAULT 'RASCUNHO' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "logistics_list_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "logistics_list_sent_by" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "logistics_list_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_logistics_list_sent_by_users_id_fk" FOREIGN KEY ("logistics_list_sent_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_logistics_list_status_idx" ON "events" USING btree ("logistics_list_status");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_logistics_list_status_check" CHECK ("events"."logistics_list_status" in ('RASCUNHO', 'ENVIADA'));--> statement-breakpoint
UPDATE "events" AS "e"
SET
  "logistics_list_status" = 'ENVIADA',
  "logistics_list_sent_at" = COALESCE("e"."updated_at", now())
WHERE EXISTS (
  SELECT 1
  FROM "logistics_allocations" AS "la"
  WHERE "la"."event_id" = "e"."id"
    AND "la"."status" <> 'CANCELADO'
);
