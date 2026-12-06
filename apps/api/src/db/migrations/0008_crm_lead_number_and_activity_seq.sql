CREATE SEQUENCE "public"."crm_lead_activities_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."crm_leads_lead_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
ALTER TABLE "crm_lead_activities" ADD COLUMN "seq" bigint;--> statement-breakpoint
WITH "numbered_activities" AS (
  SELECT "id", ROW_NUMBER() OVER (ORDER BY "created_at" ASC, "id" ASC) AS "seq"
  FROM "crm_lead_activities"
)
UPDATE "crm_lead_activities"
SET "seq" = "numbered_activities"."seq"
FROM "numbered_activities"
WHERE "crm_lead_activities"."id" = "numbered_activities"."id";--> statement-breakpoint
ALTER TABLE "crm_lead_activities" ALTER COLUMN "seq" SET DEFAULT nextval('crm_lead_activities_seq_seq');--> statement-breakpoint
ALTER TABLE "crm_lead_activities" ALTER COLUMN "seq" SET NOT NULL;--> statement-breakpoint
SELECT setval(
  'crm_lead_activities_seq_seq',
  COALESCE((SELECT MAX("seq") FROM "crm_lead_activities"), 0) + 1,
  false
);--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "lead_number" integer;--> statement-breakpoint
WITH "numbered_leads" AS (
  SELECT "id", ROW_NUMBER() OVER (ORDER BY "created_at" ASC, "id" ASC)::integer AS "lead_number"
  FROM "crm_leads"
)
UPDATE "crm_leads"
SET "lead_number" = "numbered_leads"."lead_number"
FROM "numbered_leads"
WHERE "crm_leads"."id" = "numbered_leads"."id";--> statement-breakpoint
ALTER TABLE "crm_leads" ALTER COLUMN "lead_number" SET DEFAULT nextval('crm_leads_lead_number_seq');--> statement-breakpoint
ALTER TABLE "crm_leads" ALTER COLUMN "lead_number" SET NOT NULL;--> statement-breakpoint
SELECT setval(
  'crm_leads_lead_number_seq',
  COALESCE((SELECT MAX("lead_number") FROM "crm_leads"), 0) + 1,
  false
);--> statement-breakpoint
CREATE INDEX "crm_lead_activities_lead_seq_idx" ON "crm_lead_activities" USING btree ("lead_id","seq" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "crm_leads_lead_number_unique" ON "crm_leads" USING btree ("lead_number");
