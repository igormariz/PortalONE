CREATE TABLE "crm_lead_collaborators" (
	"lead_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_lead_collaborators_lead_id_user_id_pk" PRIMARY KEY("lead_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "crm_stages" DROP CONSTRAINT "crm_stages_kind_check";--> statement-breakpoint
ALTER TABLE "crm_leads" ALTER COLUMN "owner_user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "contracts" ADD COLUMN "approved_for_signature_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "contracts" ADD COLUMN "approved_for_signature_by" uuid;--> statement-breakpoint
ALTER TABLE "contracts" ADD COLUMN "signed_by" uuid;--> statement-breakpoint
ALTER TABLE "contracts" ADD COLUMN "signed_pdf_original_filename" text;--> statement-breakpoint
ALTER TABLE "contracts" ADD COLUMN "signed_pdf_storage_path" text;--> statement-breakpoint
ALTER TABLE "contracts" ADD COLUMN "signed_pdf_mime_type" text;--> statement-breakpoint
ALTER TABLE "contracts" ADD COLUMN "signed_pdf_size_bytes" integer;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "temp_client_name" text;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "temp_client_phone" text;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "temp_client_email" text;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "client_budget_cents" integer;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "won_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "crm_stages" ADD COLUMN "auto_advance_on_complete" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_stages" ADD COLUMN "auto_advance_trigger" text DEFAULT 'MANUAL_COMPLETE' NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_lead_collaborators" ADD CONSTRAINT "crm_lead_collaborators_lead_id_crm_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."crm_leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_lead_collaborators" ADD CONSTRAINT "crm_lead_collaborators_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crm_lead_collaborators_user_id_idx" ON "crm_lead_collaborators" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_approved_for_signature_by_users_id_fk" FOREIGN KEY ("approved_for_signature_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_signed_by_users_id_fk" FOREIGN KEY ("signed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crm_leads_won_at_idx" ON "crm_leads" USING btree ("won_at");--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_client_budget_check" CHECK ("crm_leads"."client_budget_cents" is null or "crm_leads"."client_budget_cents" >= 0);--> statement-breakpoint
ALTER TABLE "crm_stages" ADD CONSTRAINT "crm_stages_auto_advance_trigger_check" CHECK ("crm_stages"."auto_advance_trigger" in ('ON_OWNER_ASSIGNED', 'MANUAL_COMPLETE', 'ON_BUDGET_UPLOAD', 'ON_BUDGET_APPROVED', 'ON_SIGNED_CONTRACT_UPLOAD', 'NONE'));--> statement-breakpoint
ALTER TABLE "crm_stages" ADD CONSTRAINT "crm_stages_kind_check" CHECK ("crm_stages"."stage_kind" in ('TRIAGE', 'NORMAL', 'CLOSING', 'WON', 'LOST'));
--> statement-breakpoint
DELETE FROM "contract_version_photos";--> statement-breakpoint
DELETE FROM "contract_versions";--> statement-breakpoint
DELETE FROM "contracts";--> statement-breakpoint
DELETE FROM "contract_number_sequences";--> statement-breakpoint
DELETE FROM "crm_lead_activities";--> statement-breakpoint
DELETE FROM "crm_lead_documents";--> statement-breakpoint
DELETE FROM "crm_lead_event_lines";--> statement-breakpoint
DELETE FROM "crm_lead_collaborators";--> statement-breakpoint
DELETE FROM "crm_leads";--> statement-breakpoint
DELETE FROM "crm_stages";--> statement-breakpoint
INSERT INTO "crm_stages" ("slug", "name", "color", "sort_order", "stage_kind", "is_active", "auto_advance_on_complete", "auto_advance_trigger", "auto_task_enabled", "auto_task_title", "auto_task_instructions", "auto_task_deadline_days", "require_observation_to_complete", "require_budget_to_advance", "require_approved_budget_to_advance") VALUES
('triagem', 'Novo Lead / Triagem', '#64748b', 0, 'TRIAGE', true, true, 'ON_OWNER_ASSIGNED', false, 'TRIAGEM DO LEAD', NULL, 2, false, false, false),
('raio-x', 'Raio-X do Evento', '#0ea5e9', 1, 'NORMAL', true, true, 'MANUAL_COMPLETE', true, 'RAIO-X DO EVENTO', 'Entrar em contato direto com o cliente para extrair o máximo de informações possíveis (o "Raio-X" do evento). Adicionar informações de assessoria, local, data prevista, informações do cliente caso disponível e o valor do orçamento previsto pelo cliente, outras informações poderão ser adicionadas na descrição do lead.', 2, false, false, false),
('orcamento', 'Orçamento e Viabilidade', '#2563eb', 2, 'NORMAL', true, true, 'ON_BUDGET_UPLOAD', true, 'ORÇAMENTO E VIABILIDADE', 'O que o produtor deve fazer: Analisar a viabilidade técnica e financeira. Calcular o custo de logística (frete, alimentação, hospedagem), dimensionar a equipe necessária (técnicos, coordenadores, freelancers) e checar a disponibilidade de equipamentos no estoque. Aplicar a margem de lucro e redigir a proposta comercial oficial.

Ação no Sistema: Anexar o arquivo do orçamento no formulário do LEAD e adicionar algumas observações sobre o orçamento.', 4, false, true, false),
('followup-orcamento', 'Follow-up do Orçamento', '#d97706', 3, 'NORMAL', true, true, 'MANUAL_COMPLETE', true, 'FOLLOW-UP DO ORÇAMENTO', 'Objetivo: Garantir o recebimento, a leitura e a compreensão do orçamento pelo cliente.

Ação do Produtor: Atuar de forma consultiva em vez de realizar uma espera passiva. Esteja prontamente disponível para sanar dúvidas técnicas do projeto (ex: justificar a necessidade de um processador NovaStar específico ou o dimensionamento de um gerador).

Prazo: 4 dias. Caso o cliente não dê um retorno, entre em contato durante esse período para buscar um feedback sobre o orçamento.

Critério de Conclusão: Pelo menos um contato de acompanhamento direto. O produtor deve escrever o feedback do cliente a respeito do orçamento no campo abaixo para liberar o avanço para a próxima etapa.', 4, true, false, false),
('negociacao', 'Negociação', '#7c3aed', 4, 'NORMAL', true, true, 'ON_BUDGET_APPROVED', true, 'NEGOCIAÇÃO', 'O que o produtor deve fazer: Contornar objeções e ajustar o escopo. Se o cliente pedir desconto, o produtor deve readequar a estrutura técnica (reduzir uma diária de montagem, trocar o tamanho do painel, ajustar o rider de som) para proteger a margem da empresa. Discutir as condições e prazos de pagamento.

Ação no Sistema: Registrar cada contraproposta no histórico e atualizar o valor final do negócio se houver concessões.', 4, false, false, true),
('fechamento', 'Fechamento / Contrato', '#059669', 5, 'CLOSING', true, true, 'ON_SIGNED_CONTRACT_UPLOAD', true, 'FECHAMENTO / CONTRATO', 'O que o produtor deve fazer: Formalizar a venda. Completar todos os dados para contrato, criar e aprovar o contrato, coletar a assinatura e fazer o upload do PDF assinado para concluir o ganho do lead e liberar o evento para Operações.', 4, false, false, true),
('ganho', 'Ganho — Contrato Assinado', '#16a34a', 6, 'WON', true, false, 'NONE', false, 'GANHO', NULL, 4, false, false, false),
('perdido', 'Lead Perdido', '#dc2626', 99, 'LOST', true, false, 'NONE', false, 'LEAD PERDIDO', NULL, 4, false, false, false);