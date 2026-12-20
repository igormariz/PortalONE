ALTER TABLE "event_team_assignments" ADD COLUMN "attendance_marked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_team_assignments" ADD COLUMN "attendance_marked_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "event_team_assignments" ADD COLUMN "attendance_notes" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "event_team_days" ADD COLUMN "started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_team_days" ADD COLUMN "started_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "event_team_days" ADD COLUMN "started_is_manual" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "event_team_days" ADD COLUMN "finished_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_team_days" ADD COLUMN "finished_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "event_team_days" ADD COLUMN "finished_is_manual" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "event_team_assignments" ADD CONSTRAINT "event_team_assignments_attendance_marked_by_user_id_users_id_fk" FOREIGN KEY ("attendance_marked_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_team_days" ADD CONSTRAINT "event_team_days_started_by_user_id_users_id_fk" FOREIGN KEY ("started_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_team_days" ADD CONSTRAINT "event_team_days_finished_by_user_id_users_id_fk" FOREIGN KEY ("finished_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
INSERT INTO "permissions" ("code", "module", "name", "description")
VALUES
  (
    'coordinator:read',
    'coordinator',
    'Coordenador',
    'Acessa o menu Coordenador e visualiza os eventos em que o usuário está definido como coordenador.'
  ),
  (
    'coordinator:manage',
    'coordinator',
    'Gerenciar operação em campo',
    'Registra status de campo, adiciona dias e pessoas em campo e marca a lista de presença nos eventos atribuídos ao coordenador.'
  ),
  (
    'coordinator:view_all',
    'coordinator',
    'Ver todos os eventos do Coordenador',
    'Permite visualizar e atuar nos eventos de todos os coordenadores (supervisão/Administrador).'
  )
ON CONFLICT ("code") DO UPDATE
SET
  "module" = EXCLUDED."module",
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description";--> statement-breakpoint
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT "r"."id", "p"."id"
FROM "roles" AS "r"
INNER JOIN "permissions" AS "p" ON "p"."code" IN ('coordinator:read', 'coordinator:manage', 'coordinator:view_all')
WHERE "r"."slug" = 'admin'
ON CONFLICT ("role_id", "permission_id") DO NOTHING;