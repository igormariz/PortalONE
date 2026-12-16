CREATE TABLE "user_job_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_job_roles_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
INSERT INTO "user_job_roles" ("name", "slug", "sort_order", "is_system", "is_active")
VALUES
	('Auxiliar', 'auxiliar', 10, true, true),
	('Coordenador', 'coordenador', 20, true, true),
	('Freelancer', 'freelancer', 30, true, true),
	('Produtor', 'produtor', 40, true, true)
ON CONFLICT ("slug") DO NOTHING;--> statement-breakpoint
ALTER TABLE "user_job_function_assignments" ADD COLUMN "role_id" uuid;--> statement-breakpoint
ALTER TABLE "user_job_functions" ADD COLUMN "role_id" uuid;--> statement-breakpoint
UPDATE "user_job_functions" AS "f"
SET "role_id" = "r"."id"
FROM "user_job_roles" AS "r"
WHERE "f"."role_id" IS NULL
	AND "r"."slug" = CASE "f"."family"
		WHEN 'AUXILIAR' THEN 'auxiliar'
		WHEN 'COORDENADOR' THEN 'coordenador'
		WHEN 'PRODUTOR' THEN 'produtor'
		WHEN 'FREELANCER' THEN 'freelancer'
	END;--> statement-breakpoint
UPDATE "user_job_function_assignments" AS "a"
SET "role_id" = "r"."id"
FROM "user_job_roles" AS "r"
WHERE "a"."role_id" IS NULL
	AND "r"."slug" = CASE "a"."family"
		WHEN 'AUXILIAR' THEN 'auxiliar'
		WHEN 'COORDENADOR' THEN 'coordenador'
		WHEN 'PRODUTOR' THEN 'produtor'
		WHEN 'FREELANCER' THEN 'freelancer'
	END;--> statement-breakpoint
ALTER TABLE "user_job_functions" ALTER COLUMN "role_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "user_job_function_assignments" ALTER COLUMN "role_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "user_job_function_assignments" ADD CONSTRAINT "user_job_function_assignments_role_id_user_job_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."user_job_roles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_job_functions" ADD CONSTRAINT "user_job_functions_role_id_user_job_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."user_job_roles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
DROP INDEX "user_job_function_assignments_user_family_unique";--> statement-breakpoint
DROP INDEX "user_job_functions_family_level_unique";--> statement-breakpoint
ALTER TABLE "user_job_function_assignments" DROP CONSTRAINT "user_job_function_assignments_family_check";--> statement-breakpoint
ALTER TABLE "user_job_functions" DROP CONSTRAINT "user_job_functions_family_check";--> statement-breakpoint
CREATE UNIQUE INDEX "user_job_functions_role_level_unique" ON "user_job_functions" USING btree ("role_id","level");--> statement-breakpoint
CREATE UNIQUE INDEX "user_job_function_assignments_user_role_unique" ON "user_job_function_assignments" USING btree ("user_id","role_id");--> statement-breakpoint
CREATE INDEX "user_job_function_assignments_role_id_idx" ON "user_job_function_assignments" USING btree ("role_id");--> statement-breakpoint
ALTER TABLE "user_job_function_assignments" DROP COLUMN "family";--> statement-breakpoint
ALTER TABLE "user_job_functions" DROP COLUMN "family";
