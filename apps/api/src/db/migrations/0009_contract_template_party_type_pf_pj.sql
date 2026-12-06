ALTER TABLE "contract_templates" DROP CONSTRAINT "contract_templates_party_type_check";--> statement-breakpoint
UPDATE "contract_templates"
SET "party_type" = CASE
  WHEN "name" ~* '(^|[^a-z])pf([^a-z]|$)'
    OR "slug" ~* '(^|-)pf($|-)'
    OR "name" ~* 'pessoa[[:space:]]+f[ií]sica'
    OR "slug" ~* 'pessoa-fisica'
  THEN 'PF'
  ELSE 'PJ'
END
WHERE "party_type" IS NULL OR "party_type" NOT IN ('PF', 'PJ');--> statement-breakpoint
ALTER TABLE "contract_templates" ALTER COLUMN "party_type" SET DEFAULT 'PJ';--> statement-breakpoint
ALTER TABLE "contract_templates" ADD CONSTRAINT "contract_templates_party_type_check" CHECK ("contract_templates"."party_type" in ('PF', 'PJ'));
