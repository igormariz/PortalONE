CREATE TABLE "user_event_invoice_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"event_earned_cents" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_event_invoice_items_event_earned_cents_check" CHECK ("user_event_invoice_items"."event_earned_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "user_event_invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"reference_year" integer NOT NULL,
	"reference_month" integer,
	"expected_total_cents" integer NOT NULL,
	"status" text DEFAULT 'IN_REVIEW' NOT NULL,
	"auto_check_status" text NOT NULL,
	"checks_json" jsonb NOT NULL,
	"extracted_issuer_name" text,
	"extracted_issuer_cnpj" text,
	"extracted_taker_cnpj" text,
	"extracted_total_cents" integer,
	"file_name" text NOT NULL,
	"file_size_bytes" integer NOT NULL,
	"file_sha256" text NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	"reviewed_by_user_id" uuid,
	"review_notes" text DEFAULT '' NOT NULL,
	CONSTRAINT "user_event_invoices_status_check" CHECK ("user_event_invoices"."status" in ('IN_REVIEW', 'APPROVED', 'REJECTED')),
	CONSTRAINT "user_event_invoices_auto_check_status_check" CHECK ("user_event_invoices"."auto_check_status" in ('MATCHED', 'DIVERGENT', 'UNREADABLE')),
	CONSTRAINT "user_event_invoices_expected_total_cents_check" CHECK ("user_event_invoices"."expected_total_cents" >= 0),
	CONSTRAINT "user_event_invoices_reference_month_check" CHECK ("user_event_invoices"."reference_month" is null or ("user_event_invoices"."reference_month" >= 1 and "user_event_invoices"."reference_month" <= 12))
);
--> statement-breakpoint
ALTER TABLE "system_settings" ADD COLUMN "company_cnpj" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "system_settings" ADD COLUMN "company_legal_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_event_invoice_items" ADD CONSTRAINT "user_event_invoice_items_invoice_id_user_event_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."user_event_invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_event_invoice_items" ADD CONSTRAINT "user_event_invoice_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_event_invoice_items" ADD CONSTRAINT "user_event_invoice_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_event_invoices" ADD CONSTRAINT "user_event_invoices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_event_invoices" ADD CONSTRAINT "user_event_invoices_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "user_event_invoice_items_invoice_event_unique" ON "user_event_invoice_items" USING btree ("invoice_id","event_id");--> statement-breakpoint
CREATE INDEX "user_event_invoice_items_user_event_idx" ON "user_event_invoice_items" USING btree ("user_id","event_id");--> statement-breakpoint
CREATE INDEX "user_event_invoices_user_submitted_idx" ON "user_event_invoices" USING btree ("user_id","submitted_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "user_event_invoices_status_submitted_idx" ON "user_event_invoices" USING btree ("status","submitted_at" DESC NULLS LAST);--> statement-breakpoint
INSERT INTO "permissions" ("code", "module", "name", "description")
VALUES
  (
    'finance:read',
    'finance',
    'Adm/Financeiro',
    'Consulta NF-es enviadas pelos colaboradores e documentos financeiros.'
  ),
  (
    'finance:manage',
    'finance',
    'Revisar NF-es de colaboradores',
    'Aprova ou recusa NF-es enviadas pelos colaboradores.'
  )
ON CONFLICT ("code") DO UPDATE
SET
  "module" = EXCLUDED."module",
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description";--> statement-breakpoint
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT "r"."id", "p"."id"
FROM "roles" AS "r"
INNER JOIN "permissions" AS "p" ON "p"."code" IN ('finance:read', 'finance:manage')
WHERE "r"."slug" IN ('admin', 'adm-financeiro')
ON CONFLICT ("role_id", "permission_id") DO NOTHING;