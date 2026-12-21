ALTER TABLE "event_team_assignments" ADD COLUMN "is_technical_execution" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "event_team_assignments" ADD COLUMN "technical_job_role_id" uuid;--> statement-breakpoint
ALTER TABLE "user_job_roles" ADD COLUMN "is_technical_execution" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "event_team_assignments" ADD CONSTRAINT "event_team_assignments_technical_job_role_id_user_job_roles_id_fk" FOREIGN KEY ("technical_job_role_id") REFERENCES "public"."user_job_roles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_team_assignments_technical_job_role_id_idx" ON "event_team_assignments" USING btree ("technical_job_role_id");