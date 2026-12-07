UPDATE "crm_stages"
SET
  "auto_advance_on_complete" = false,
  "auto_advance_trigger" = 'NONE',
  "auto_task_instructions" = 'O que o produtor deve fazer: Formalizar o fechamento comercial. Completar todos os dados obrigatórios no checklist (cliente PF/PJ, representante legal quando PJ, data, duração, local, orçamento aprovado e projeto anexado) e clicar em ''Concluir lead e enviar para Ganho'' para liberar o lead ao setor Adm/Financeiro elaborar o contrato.',
  "updated_at" = now()
WHERE "slug" = 'fechamento';--> statement-breakpoint
UPDATE "crm_stages"
SET
  "name" = 'Ganho',
  "updated_at" = now()
WHERE "slug" = 'ganho';
