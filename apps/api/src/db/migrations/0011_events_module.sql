CREATE SEQUENCE "public"."event_activities_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."events_event_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "event_activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seq" bigint DEFAULT nextval('event_activities_seq_seq') NOT NULL,
	"event_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_activities_kind_check" CHECK ("event_activities"."kind" in ('SYSTEM', 'NOTE', 'STATUS_CHANGE', 'LOGISTICS_WINDOW'))
);
--> statement-breakpoint
CREATE TABLE "event_collaborators" (
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_collaborators_event_id_user_id_pk" PRIMARY KEY("event_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "event_event_lines" (
	"event_id" uuid NOT NULL,
	"event_line_id" uuid NOT NULL,
	CONSTRAINT "event_event_lines_event_id_event_line_id_pk" PRIMARY KEY("event_id","event_line_id")
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_number" integer DEFAULT nextval('events_event_number_seq') NOT NULL,
	"lead_id" uuid NOT NULL,
	"status" text DEFAULT 'PLANEJAMENTO' NOT NULL,
	"name" text NOT NULL,
	"event_type_id" uuid NOT NULL,
	"client_person_id" uuid NOT NULL,
	"agency_person_id" uuid,
	"venue_id" uuid NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"event_start_at" timestamp with time zone NOT NULL,
	"event_end_at" timestamp with time zone NOT NULL,
	"logistics_departure_at" timestamp with time zone,
	"logistics_return_at" timestamp with time zone,
	"logistics_window_updated_by" uuid,
	"logistics_window_updated_at" timestamp with time zone,
	"operational_notes" text,
	"cancellation_reason" text,
	"canceled_at" timestamp with time zone,
	"canceled_by" uuid,
	"finished_at" timestamp with time zone,
	"finished_by" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_event_number_unique" UNIQUE("event_number"),
	CONSTRAINT "events_lead_id_unique" UNIQUE("lead_id"),
	CONSTRAINT "events_status_check" CHECK ("events"."status" in ('PLANEJAMENTO', 'CONFIRMADO', 'EM_EXECUCAO', 'FINALIZADO', 'CANCELADO')),
	CONSTRAINT "events_event_period_check" CHECK ("events"."event_end_at" > "events"."event_start_at"),
	CONSTRAINT "events_logistics_window_check" CHECK (("events"."logistics_departure_at" is null and "events"."logistics_return_at" is null) or ("events"."logistics_departure_at" is not null and "events"."logistics_return_at" is not null and "events"."logistics_return_at" > "events"."logistics_departure_at"))
);
--> statement-breakpoint
ALTER TABLE "event_activities" ADD CONSTRAINT "event_activities_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_activities" ADD CONSTRAINT "event_activities_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_collaborators" ADD CONSTRAINT "event_collaborators_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_collaborators" ADD CONSTRAINT "event_collaborators_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_event_lines" ADD CONSTRAINT "event_event_lines_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_event_lines" ADD CONSTRAINT "event_event_lines_event_line_id_crm_event_lines_id_fk" FOREIGN KEY ("event_line_id") REFERENCES "public"."crm_event_lines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_lead_id_crm_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."crm_leads"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_event_type_id_crm_event_types_id_fk" FOREIGN KEY ("event_type_id") REFERENCES "public"."crm_event_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_client_person_id_people_id_fk" FOREIGN KEY ("client_person_id") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_agency_person_id_people_id_fk" FOREIGN KEY ("agency_person_id") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_logistics_window_updated_by_users_id_fk" FOREIGN KEY ("logistics_window_updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_canceled_by_users_id_fk" FOREIGN KEY ("canceled_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_finished_by_users_id_fk" FOREIGN KEY ("finished_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_activities_event_seq_idx" ON "event_activities" USING btree ("event_id","seq" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "event_collaborators_user_id_idx" ON "event_collaborators" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "event_event_lines_event_line_id_idx" ON "event_event_lines" USING btree ("event_line_id");--> statement-breakpoint
CREATE INDEX "events_status_idx" ON "events" USING btree ("status");--> statement-breakpoint
CREATE INDEX "events_owner_user_id_idx" ON "events" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "events_event_start_at_idx" ON "events" USING btree ("event_start_at");--> statement-breakpoint
CREATE INDEX "events_logistics_departure_at_idx" ON "events" USING btree ("logistics_departure_at");--> statement-breakpoint
INSERT INTO "events" (
  "lead_id",
  "status",
  "name",
  "event_type_id",
  "client_person_id",
  "agency_person_id",
  "venue_id",
  "owner_user_id",
  "event_start_at",
  "event_end_at",
  "operational_notes",
  "created_by",
  "created_at",
  "updated_at"
)
SELECT
  l."id",
  'PLANEJAMENTO',
  l."event_name",
  l."event_type_id",
  l."client_person_id",
  l."agency_person_id",
  l."venue_id",
  l."owner_user_id",
  l."expected_event_at",
  l."expected_event_at" + make_interval(mins => COALESCE(l."event_duration_minutes", 240)),
  l."notes",
  l."created_by",
  now(),
  now()
FROM "crm_leads" l
INNER JOIN "crm_stages" s ON s."id" = l."stage_id"
LEFT JOIN "events" e ON e."lead_id" = l."id"
WHERE s."stage_kind" = 'WON'
  AND e."id" IS NULL
  AND l."client_person_id" IS NOT NULL
  AND l."venue_id" IS NOT NULL
  AND l."owner_user_id" IS NOT NULL
  AND l."event_type_id" IS NOT NULL
  AND l."expected_event_at" IS NOT NULL;--> statement-breakpoint
INSERT INTO "event_collaborators" ("event_id", "user_id")
SELECT e."id", c."user_id"
FROM "events" e
INNER JOIN "crm_lead_collaborators" c ON c."lead_id" = e."lead_id"
ON CONFLICT ("event_id", "user_id") DO NOTHING;--> statement-breakpoint
INSERT INTO "event_event_lines" ("event_id", "event_line_id")
SELECT e."id", l."event_line_id"
FROM "events" e
INNER JOIN "crm_lead_event_lines" l ON l."lead_id" = e."lead_id"
ON CONFLICT ("event_id", "event_line_id") DO NOTHING;--> statement-breakpoint
INSERT INTO "event_activities" (
  "event_id",
  "kind",
  "title",
  "body",
  "created_by",
  "created_at"
)
SELECT
  e."id",
  'SYSTEM',
  'Evento EVT-' || lpad(e."event_number"::text, 4, '0') || ' criado automaticamente a partir do lead #' || lpad(l."lead_number"::text, 4, '0') || ' (Ganho). Janela logística pendente de definição.',
  NULL,
  e."created_by",
  now()
FROM "events" e
INNER JOIN "crm_leads" l ON l."id" = e."lead_id"
WHERE NOT EXISTS (
  SELECT 1 FROM "event_activities" a WHERE a."event_id" = e."id"
);
