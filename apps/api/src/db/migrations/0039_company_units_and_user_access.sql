CREATE TABLE "user_company_unit_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	"can_access_warehouse" boolean DEFAULT true NOT NULL,
	"module_permissions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "warehouses" ADD COLUMN "unit_type" text DEFAULT 'FILIAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "warehouses" ADD COLUMN "has_warehouse" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "warehouses" ADD COLUMN "is_cost_center" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "warehouses" ADD COLUMN "cost_center_code" text;--> statement-breakpoint
ALTER TABLE "warehouses" ADD COLUMN "cnpj" text;--> statement-breakpoint
ALTER TABLE "user_company_unit_permissions" ADD CONSTRAINT "user_company_unit_permissions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_company_unit_permissions" ADD CONSTRAINT "user_company_unit_permissions_unit_id_warehouses_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."warehouses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "user_company_unit_permissions_user_unit_unique" ON "user_company_unit_permissions" USING btree ("user_id","unit_id");--> statement-breakpoint
CREATE INDEX "user_company_unit_permissions_user_id_idx" ON "user_company_unit_permissions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_company_unit_permissions_unit_id_idx" ON "user_company_unit_permissions" USING btree ("unit_id");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouses_cnpj_unique" ON "warehouses" USING btree ("cnpj") WHERE "warehouses"."cnpj" is not null;--> statement-breakpoint
CREATE INDEX "warehouses_unit_type_idx" ON "warehouses" USING btree ("unit_type");--> statement-breakpoint
CREATE INDEX "warehouses_has_warehouse_idx" ON "warehouses" USING btree ("has_warehouse");--> statement-breakpoint
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_unit_type_check" CHECK ("warehouses"."unit_type" in ('MATRIZ', 'FILIAL', 'UNIDADE'));--> statement-breakpoint
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_cnpj_format_check" CHECK ("warehouses"."cnpj" is null or "warehouses"."cnpj" ~ '^[0-9]{14}$');
--> statement-breakpoint
-- Backfill idempotente e conservador:
-- 1) Só ocorre se já existirem unidades ativas com has_warehouse = true no momento da migration.
-- 2) Vincula somente usuários ativos que já possuam, por perfil, a permissão de módulo
--    equipment:read ou equipment:manage, garantindo a transição de bases existentes.
-- 3) Usuários criados depois (ou sem essa permissão) permanecem sem vínculo e respeitam
--    integralmente a trava de 0 unidades. Em banco novo, este INSERT não cria linhas.
INSERT INTO "user_company_unit_permissions" ("user_id", "unit_id", "can_access_warehouse", "module_permissions")
SELECT DISTINCT u."id", w."id", true, '{}'::jsonb
FROM "users" u
INNER JOIN "warehouses" w ON w."is_active" = true AND w."has_warehouse" = true
WHERE u."is_active" = true
  AND EXISTS (
    SELECT 1
    FROM "user_roles" ur
    INNER JOIN "role_permissions" rp ON rp."role_id" = ur."role_id"
    INNER JOIN "permissions" p ON p."id" = rp."permission_id"
    WHERE ur."user_id" = u."id"
      AND p."code" IN ('equipment:read', 'equipment:manage')
  )
ON CONFLICT ("user_id", "unit_id") DO NOTHING;