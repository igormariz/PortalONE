ALTER TABLE "contracts" DROP CONSTRAINT "contracts_status_check";--> statement-breakpoint
UPDATE "contracts"
SET "status" = CASE
  WHEN "status" = 'DRAFT' THEN 'RASCUNHO'
  WHEN "status" = 'SIGNED' THEN 'ASSINADO'
  WHEN "status" = 'CANCELED' THEN 'CANCELADO'
  WHEN "status" = 'ACTIVE' AND "approved_for_signature_at" IS NOT NULL THEN 'APROVADO_AGUARDANDO_ASSINATURA'
  WHEN "status" = 'ACTIVE' THEN 'AGUARDANDO_APROVACAO'
  ELSE "status"
END
WHERE "status" IN ('DRAFT', 'ACTIVE', 'SIGNED', 'CANCELED');--> statement-breakpoint
DROP INDEX "contracts_one_active_per_lead_idx";--> statement-breakpoint
ALTER TABLE "contracts" ALTER COLUMN "status" SET DEFAULT 'RASCUNHO';--> statement-breakpoint
CREATE UNIQUE INDEX "contracts_one_active_per_lead_idx" ON "contracts" USING btree ("lead_id") WHERE "contracts"."status" <> 'CANCELADO';--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_status_check" CHECK ("contracts"."status" in ('RASCUNHO', 'AGUARDANDO_APROVACAO', 'APROVADO_AGUARDANDO_ASSINATURA', 'ASSINADO', 'CANCELADO'));