import { RECORDS_DELETE_PERMISSION } from '@portalone/shared';
import { readFileSync } from 'node:fs';
import { count, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  PERMISSION_CATALOG,
  ROLE_ADMIN_SLUG,
  SYSTEM_ROLE_CATALOG,
} from '../auth/catalog.js';
import { hashPassword } from '../auth/password.js';
import { env } from '../env.js';
import { db } from './client.js';
import {
  auditLogs,
  cities,
  contractTemplates,
  crmEventLines,
  crmEventTypes,
  crmLeadSources,
  crmLossReasons,
  crmStages,
  people,
  permissions,
  personCategories,
  personCategoryLinks,
  rolePermissions,
  roles,
  states,
  systemSettings,
  userJobRoles,
  userRoles,
  users,
  venueTypes,
} from './schema/index.js';
import { CONTRACT_TEMPLATE_SEED } from '../modules/contracts/contract-template-seed.js';

const SEED_ADVISORY_LOCK_KEY = 7_821_420;

const brazilLocationsSchema = z.object({
  states: z.array(
    z.object({
      id: z.number().int().positive(),
      uf: z.string().length(2),
      name: z.string().min(1),
      cities: z.array(
        z.object({
          id: z.number().int().positive(),
          name: z.string().min(1),
        }),
      ),
    }),
  ),
});

const brazilLocations = brazilLocationsSchema.parse(
  JSON.parse(
    readFileSync(new URL('./data/brazil-locations.json', import.meta.url), 'utf8'),
  ),
);

const PERSON_CATEGORY_SEED = [
  { slug: 'cliente', name: 'Cliente', isSystem: true, sortOrder: 10 },
  { slug: 'assessoria', name: 'Assessoria', isSystem: true, sortOrder: 20 },
  { slug: 'fornecedor', name: 'Fornecedor', isSystem: false, sortOrder: 30 },
  { slug: 'colaborador', name: 'Colaborador', isSystem: true, sortOrder: 5 },
] as const;

const USER_JOB_ROLE_SEED = [
  { slug: 'auxiliar', name: 'Auxiliar', sortOrder: 10 },
  { slug: 'coordenador', name: 'Coordenador', sortOrder: 20 },
  { slug: 'freelancer', name: 'Freelancer', sortOrder: 30 },
  { slug: 'produtor', name: 'Produtor', sortOrder: 40 },
] as const;

const VENUE_TYPE_SEED = [
  { slug: 'cerimonial', name: 'Cerimonial', sortOrder: 10 },
  { slug: 'hotel', name: 'Hotel', sortOrder: 20 },
  { slug: 'centro-de-convencoes', name: 'Centro de Convenções', sortOrder: 30 },
  { slug: 'buffet', name: 'Buffet', sortOrder: 40 },
  { slug: 'area-externa-sitio', name: 'Área Externa / Sítio', sortOrder: 50 },
  { slug: 'auditorio', name: 'Auditório', sortOrder: 60 },
  { slug: 'outro', name: 'Outro', sortOrder: 70 },
] as const;

const CRM_STAGE_SEED = [
  {
    slug: 'triagem',
    name: 'Novo Lead / Triagem',
    color: '#64748b',
    sortOrder: 0,
    stageKind: 'TRIAGE',
    autoAdvanceOnComplete: true,
    autoAdvanceTrigger: 'ON_OWNER_ASSIGNED',
    autoTaskEnabled: false,
    autoTaskTitle: 'TRIAGEM DO LEAD',
    autoTaskDeadlineDays: 2,
    requireObservationToComplete: false,
    requireBudgetToAdvance: false,
    requireApprovedBudgetToAdvance: false,
    autoTaskInstructions: null,
  },
  {
    slug: 'raio-x',
    name: 'Raio-X do Evento',
    color: '#0ea5e9',
    sortOrder: 1,
    stageKind: 'NORMAL',
    autoAdvanceOnComplete: true,
    autoAdvanceTrigger: 'MANUAL_COMPLETE',
    autoTaskEnabled: true,
    autoTaskTitle: 'RAIO-X DO EVENTO',
    autoTaskDeadlineDays: 2,
    requireObservationToComplete: false,
    requireBudgetToAdvance: false,
    requireApprovedBudgetToAdvance: false,
    autoTaskInstructions:
      'Entrar em contato direto com o cliente para extrair o máximo de informações possíveis (o "Raio-X" do evento). Adicionar informações de assessoria, local, data prevista, informações do cliente caso disponível e o valor do orçamento previsto pelo cliente, outras informações poderão ser adicionadas na descrição do lead.',
  },
  {
    slug: 'orcamento',
    name: 'Orçamento e Viabilidade',
    color: '#2563eb',
    sortOrder: 2,
    stageKind: 'NORMAL',
    autoAdvanceOnComplete: true,
    autoAdvanceTrigger: 'ON_BUDGET_UPLOAD',
    autoTaskEnabled: true,
    autoTaskTitle: 'ORÇAMENTO E VIABILIDADE',
    autoTaskDeadlineDays: 4,
    requireObservationToComplete: false,
    requireBudgetToAdvance: true,
    requireApprovedBudgetToAdvance: false,
    autoTaskInstructions:
      'O que o produtor deve fazer: Analisar a viabilidade técnica e financeira. Calcular o custo de logística (frete, alimentação, hospedagem), dimensionar a equipe necessária (técnicos, coordenadores, freelancers) e checar a disponibilidade de equipamentos no estoque. Aplicar a margem de lucro e redigir a proposta comercial oficial.\n\nAção no Sistema: Anexar o arquivo do orçamento no formulário do LEAD e adicionar algumas observações sobre o orçamento.',
  },
  {
    slug: 'followup-orcamento',
    name: 'Follow-up do Orçamento',
    color: '#d97706',
    sortOrder: 3,
    stageKind: 'NORMAL',
    autoAdvanceOnComplete: true,
    autoAdvanceTrigger: 'MANUAL_COMPLETE',
    autoTaskEnabled: true,
    autoTaskTitle: 'FOLLOW-UP DO ORÇAMENTO',
    autoTaskDeadlineDays: 4,
    requireObservationToComplete: true,
    requireBudgetToAdvance: false,
    requireApprovedBudgetToAdvance: false,
    autoTaskInstructions:
      'Objetivo: Garantir o recebimento, a leitura e a compreensão do orçamento pelo cliente.\n\nAção do Produtor: Atuar de forma consultiva em vez de realizar uma espera passiva. Esteja prontamente disponível para sanar dúvidas técnicas do projeto (ex: justificar a necessidade de um processador NovaStar específico ou o dimensionamento de um gerador).\n\nPrazo: 4 dias. Caso o cliente não dê um retorno, entre em contato durante esse período para buscar um feedback sobre o orçamento.\n\nCritério de Conclusão: Pelo menos um contato de acompanhamento direto. O produtor deve escrever o feedback do cliente a respeito do orçamento no campo abaixo para liberar o avanço para a próxima etapa.',
  },
  {
    slug: 'negociacao',
    name: 'Negociação',
    color: '#7c3aed',
    sortOrder: 4,
    stageKind: 'NORMAL',
    autoAdvanceOnComplete: true,
    autoAdvanceTrigger: 'ON_BUDGET_APPROVED',
    autoTaskEnabled: true,
    autoTaskTitle: 'NEGOCIAÇÃO',
    autoTaskDeadlineDays: 4,
    requireObservationToComplete: false,
    requireBudgetToAdvance: false,
    requireApprovedBudgetToAdvance: true,
    autoTaskInstructions:
      'O que o produtor deve fazer: Contornar objeções e ajustar o escopo. Se o cliente pedir desconto, o produtor deve readequar a estrutura técnica (reduzir uma diária de montagem, trocar o tamanho do painel, ajustar o rider de som) para proteger a margem da empresa. Discutir as condições e prazos de pagamento.\n\nAção no Sistema: Registrar cada contraproposta no histórico e atualizar o valor final do negócio se houver concessões.',
  },
  {
    slug: 'fechamento',
    name: 'Fechamento / Contrato',
    color: '#059669',
    sortOrder: 5,
    stageKind: 'CLOSING',
    autoAdvanceOnComplete: false,
    autoAdvanceTrigger: 'NONE',
    autoTaskEnabled: true,
    autoTaskTitle: 'FECHAMENTO / CONTRATO',
    autoTaskDeadlineDays: 4,
    requireObservationToComplete: false,
    requireBudgetToAdvance: false,
    requireApprovedBudgetToAdvance: true,
    autoTaskInstructions:
      "O que o produtor deve fazer: Formalizar o fechamento comercial. Completar todos os dados obrigatórios no checklist (cliente PF/PJ, representante legal quando PJ, data, duração, local, orçamento aprovado e projeto anexado) e clicar em 'Concluir lead e enviar para Ganho' para liberar o lead ao setor Adm/Financeiro elaborar o contrato.",
  },
  {
    slug: 'ganho',
    name: 'Ganho',
    color: '#16a34a',
    sortOrder: 6,
    stageKind: 'WON',
    autoAdvanceOnComplete: false,
    autoAdvanceTrigger: 'NONE',
    autoTaskEnabled: false,
    autoTaskTitle: 'GANHO',
    autoTaskDeadlineDays: 4,
    requireObservationToComplete: false,
    requireBudgetToAdvance: false,
    requireApprovedBudgetToAdvance: false,
    autoTaskInstructions: null,
  },
  {
    slug: 'perdido',
    name: 'Lead Perdido',
    color: '#dc2626',
    sortOrder: 99,
    stageKind: 'LOST',
    autoAdvanceOnComplete: false,
    autoAdvanceTrigger: 'NONE',
    autoTaskEnabled: false,
    autoTaskTitle: 'LEAD PERDIDO',
    autoTaskDeadlineDays: 4,
    requireObservationToComplete: false,
    requireBudgetToAdvance: false,
    requireApprovedBudgetToAdvance: false,
    autoTaskInstructions: null,
  },
] as const;

const CRM_LEAD_SOURCE_SEED = [
  { slug: 'whatsapp', name: 'WhatsApp', sortOrder: 10 },
  { slug: 'instagram', name: 'Instagram', sortOrder: 20 },
  { slug: 'indicacao', name: 'Indicação', sortOrder: 30 },
  { slug: 'assessoria', name: 'Assessoria', sortOrder: 40 },
  { slug: 'site', name: 'Site', sortOrder: 50 },
  { slug: 'cliente-recorrente', name: 'Cliente Recorrente', sortOrder: 60 },
] as const;

const CRM_EVENT_LINE_SEED = [
  { slug: 'painel-de-led', name: 'Painel de LED', sortOrder: 10 },
  { slug: 'iluminacao', name: 'Iluminação', sortOrder: 20 },
  { slug: 'sonorizacao', name: 'Sonorização', sortOrder: 30 },
  { slug: 'estrutura-box-truss', name: 'Estrutura / Box Truss', sortOrder: 40 },
  { slug: 'projecao-video', name: 'Projeção / Vídeo', sortOrder: 50 },
  { slug: 'transmissao-streaming', name: 'Transmissão / Streaming', sortOrder: 60 },
] as const;

const CRM_EVENT_TYPE_SEED = [
  { slug: 'corporativo', name: 'Corporativo', sortOrder: 10 },
  { slug: 'casamento', name: 'Casamento', sortOrder: 20 },
  { slug: 'show-festival', name: 'Show / Festival', sortOrder: 30 },
  { slug: 'formatura', name: 'Formatura', sortOrder: 40 },
  { slug: 'aniversario-15-anos', name: 'Aniversário / 15 Anos', sortOrder: 50 },
  { slug: 'feira-congresso', name: 'Feira / Congresso', sortOrder: 60 },
  { slug: 'religioso', name: 'Religioso', sortOrder: 70 },
  { slug: 'outro', name: 'Outro', sortOrder: 80 },
] as const;

const CRM_LOSS_REASON_SEED = [
  { slug: 'preco-fora-orcamento', name: 'Preço fora do orçamento', sortOrder: 10 },
  { slug: 'fechou-concorrente', name: 'Fechou com concorrente', sortOrder: 20 },
  {
    slug: 'sem-disponibilidade',
    name: 'Sem disponibilidade de equipamentos/data',
    sortOrder: 30,
  },
  {
    slug: 'evento-cancelado-adiado',
    name: 'Evento cancelado ou adiado',
    sortOrder: 40,
  },
  { slug: 'sem-retorno-cliente', name: 'Sem retorno do cliente', sortOrder: 50 },
  { slug: 'outro', name: 'Outro', sortOrder: 60 },
] as const;

export type SeedResult = {
  permissionCount: number;
  roleCount: number;
  stateCount: number;
  cityCount: number;
  personCategoryCount: number;
  userJobRoleCount: number;
  venueTypeCount: number;
  crmStageCount: number;
  crmLeadSourceCount: number;
  crmEventLineCount: number;
  crmEventTypeCount: number;
  crmLossReasonCount: number;
  contractTemplateCount: number;
  locationsSeeded: boolean;
  bootstrapAdminCreated: boolean;
};

/**
 * Idempotent catalog/bootstrap seed. Runs after migrations on every boot.
 * A transaction-scoped advisory lock makes it safe when several API replicas
 * start at the same time.
 */
export async function seedDatabase(): Promise<SeedResult> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${SEED_ADVISORY_LOCK_KEY})`);

    for (const permission of PERMISSION_CATALOG) {
      await tx
        .insert(permissions)
        .values(permission)
        .onConflictDoUpdate({
          target: permissions.code,
          set: {
            module: permission.module,
            name: permission.name,
            description: permission.description,
          },
        });
    }

    const permissionRows = await tx
      .select({ id: permissions.id, code: permissions.code })
      .from(permissions);
    const permissionIdByCode = new Map(
      permissionRows.map((permission) => [permission.code, permission.id]),
    );

    const existingRoles = await tx.select({ slug: roles.slug }).from(roles);
    const existingRoleSlugs = new Set(existingRoles.map((role) => role.slug));
    const roleIdBySlug = new Map<string, string>();

    for (const roleDefinition of SYSTEM_ROLE_CATALOG) {
      const existedBeforeSeed = existingRoleSlugs.has(roleDefinition.slug);
      const [role] = await tx
        .insert(roles)
        .values({
          slug: roleDefinition.slug,
          name: roleDefinition.name,
          description: roleDefinition.description,
          isSystem: true,
        })
        .onConflictDoUpdate({
          target: roles.slug,
          set: { isSystem: true },
        })
        .returning({ id: roles.id });

      if (!role) {
        throw new Error(`Unable to seed role ${roleDefinition.slug}`);
      }

      roleIdBySlug.set(roleDefinition.slug, role.id);

      const permissionCodes =
        roleDefinition.permissionCodes === 'all'
          ? PERMISSION_CATALOG.map((permission) => permission.code).filter(
              (code) =>
                !existedBeforeSeed || code !== RECORDS_DELETE_PERMISSION,
            )
          : roleDefinition.permissionCodes;

      const permissionIds = permissionCodes
        .map((code) => permissionIdByCode.get(code))
        .filter((permissionId): permissionId is string => Boolean(permissionId));

      if (permissionIds.length > 0) {
        await tx
          .insert(rolePermissions)
          .values(
            permissionIds.map((permissionId) => ({
              roleId: role.id,
              permissionId,
            })),
          )
          .onConflictDoNothing();
      }
    }

    await tx.insert(systemSettings).values({ id: 1 }).onConflictDoNothing();

    for (const role of USER_JOB_ROLE_SEED) {
      await tx
        .insert(userJobRoles)
        .values({
          slug: role.slug,
          name: role.name,
          sortOrder: role.sortOrder,
          isSystem: true,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: userJobRoles.slug,
          set: { isSystem: true },
        });
    }

    for (const category of PERSON_CATEGORY_SEED) {
      await tx
        .insert(personCategories)
        .values({
          ...category,
          isActive: true,
        })
        .onConflictDoNothing();
    }

    const categoryRows = await tx
      .select({ id: personCategories.id, slug: personCategories.slug })
      .from(personCategories);
    const categoryIdBySlug = new Map(
      categoryRows.map((category) => [category.slug, category.id]),
    );

    for (const venueType of VENUE_TYPE_SEED) {
      await tx
        .insert(venueTypes)
        .values({
          ...venueType,
          isActive: true,
        })
        .onConflictDoNothing();
    }

    for (const stage of CRM_STAGE_SEED) {
      await tx
        .insert(crmStages)
        .values({
          slug: stage.slug,
          name: stage.name,
          color: stage.color,
          sortOrder: stage.sortOrder,
          stageKind: stage.stageKind,
          isActive: true,
          autoAdvanceOnComplete: stage.autoAdvanceOnComplete,
          autoAdvanceTrigger: stage.autoAdvanceTrigger,
          autoTaskEnabled: stage.autoTaskEnabled,
          autoTaskTitle: stage.autoTaskTitle,
          autoTaskInstructions: stage.autoTaskInstructions,
          autoTaskDeadlineDays: stage.autoTaskDeadlineDays,
          requireObservationToComplete: stage.requireObservationToComplete,
          requireBudgetToAdvance: stage.requireBudgetToAdvance,
          requireApprovedBudgetToAdvance: stage.requireApprovedBudgetToAdvance,
        })
        .onConflictDoNothing();
    }

    const [crmSourceCountRow] = await tx
      .select({ value: count() })
      .from(crmLeadSources);

    if ((crmSourceCountRow?.value ?? 0) === 0) {
      for (const source of CRM_LEAD_SOURCE_SEED) {
        await tx
          .insert(crmLeadSources)
          .values({ ...source, isActive: true })
          .onConflictDoNothing();
      }
    }

    const [crmEventLineCountRow] = await tx
      .select({ value: count() })
      .from(crmEventLines);

    if ((crmEventLineCountRow?.value ?? 0) === 0) {
      for (const line of CRM_EVENT_LINE_SEED) {
        await tx
          .insert(crmEventLines)
          .values({ ...line, isActive: true })
          .onConflictDoNothing();
      }
    }

    const [crmEventTypeCountRow] = await tx
      .select({ value: count() })
      .from(crmEventTypes);

    if ((crmEventTypeCountRow?.value ?? 0) === 0) {
      for (const eventType of CRM_EVENT_TYPE_SEED) {
        await tx
          .insert(crmEventTypes)
          .values({ ...eventType, isActive: true })
          .onConflictDoNothing();
      }
    }

    const [crmLossReasonCountRow] = await tx
      .select({ value: count() })
      .from(crmLossReasons);

    if ((crmLossReasonCountRow?.value ?? 0) === 0) {
      for (const lossReason of CRM_LOSS_REASON_SEED) {
        await tx
          .insert(crmLossReasons)
          .values({ ...lossReason, isActive: true })
          .onConflictDoNothing();
      }
    }

    const [contractTemplateCountRow] = await tx
      .select({ value: count() })
      .from(contractTemplates);

    if ((contractTemplateCountRow?.value ?? 0) === 0) {
      for (const template of CONTRACT_TEMPLATE_SEED) {
        await tx
          .insert(contractTemplates)
          .values({
            name: template.name,
            slug: template.slug,
            description: template.description,
            visibility: template.visibility,
            partyType: template.partyType,
            isDefault: template.isDefault,
            isActive: true,
            bodyHtml: template.bodyHtml,
            headerHtml: template.headerHtml,
            footerHtml: template.footerHtml,
            pageSettings: template.pageSettings,
            updatedAt: new Date(),
          })
          .onConflictDoNothing();
      }
    }

    const [stateCountRow] = await tx.select({ value: count() }).from(states);
    let locationsSeeded = false;
    const totalCities = brazilLocations.states.reduce(
      (sum, state) => sum + state.cities.length,
      0,
    );

    if ((stateCountRow?.value ?? 0) === 0) {
      await tx
        .insert(states)
        .values(
          brazilLocations.states.map((state) => ({
            id: state.id,
            uf: state.uf,
            name: state.name,
          })),
        )
        .onConflictDoNothing();

      const cityRows = brazilLocations.states.flatMap((state) =>
        state.cities.map((city) => ({
          id: city.id,
          stateId: state.id,
          name: city.name,
        })),
      );

      for (let offset = 0; offset < cityRows.length; offset += 1_000) {
        await tx
          .insert(cities)
          .values(cityRows.slice(offset, offset + 1_000))
          .onConflictDoNothing();
      }

      locationsSeeded = true;
    }

    const [userCountRow] = await tx.select({ value: count() }).from(users);
    const userCount = userCountRow?.value ?? 0;
    let bootstrapAdminCreated = false;

    if (userCount === 0) {
      const adminRoleId = roleIdBySlug.get(ROLE_ADMIN_SLUG);

      if (!adminRoleId) {
        throw new Error('Admin role was not seeded');
      }

      if (env.BOOTSTRAP_ADMIN_EMAIL && env.BOOTSTRAP_ADMIN_PASSWORD) {
        const passwordHash = await hashPassword(env.BOOTSTRAP_ADMIN_PASSWORD);
        const adminName = env.BOOTSTRAP_ADMIN_NAME ?? 'Administrador';

        const [adminPerson] = await tx
          .insert(people)
          .values({
            isPf: true,
            isPj: false,
            name: adminName,
            email: env.BOOTSTRAP_ADMIN_EMAIL,
            isActive: true,
          })
          .returning({ id: people.id });

        if (!adminPerson) {
          throw new Error('Unable to create bootstrap admin person');
        }

        const collaboratorCategoryId = categoryIdBySlug.get('colaborador');

        if (collaboratorCategoryId) {
          await tx.insert(personCategoryLinks).values({
            personId: adminPerson.id,
            categoryId: collaboratorCategoryId,
          });
        }

        const [admin] = await tx
          .insert(users)
          .values({
            personId: adminPerson.id,
            email: env.BOOTSTRAP_ADMIN_EMAIL,
            passwordHash,
            isActive: true,
          })
          .returning({ id: users.id });

        if (!admin) {
          throw new Error('Unable to create bootstrap admin');
        }

        await tx.insert(userRoles).values({
          userId: admin.id,
          roleId: adminRoleId,
        });

        await tx.insert(auditLogs).values({
          actorUserId: admin.id,
          action: 'user.create',
          resource: 'users',
          resourceId: admin.id,
          metadata: { source: 'bootstrap', personId: adminPerson.id },
          ipAddress: null,
        });

        bootstrapAdminCreated = true;
      } else {
        console.warn(
          '[seed] No users exist. Define BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD to create the first administrator.',
        );
      }
    }

    return {
      permissionCount: PERMISSION_CATALOG.length,
      roleCount: SYSTEM_ROLE_CATALOG.length,
      stateCount: brazilLocations.states.length,
      cityCount: totalCities,
      personCategoryCount: PERSON_CATEGORY_SEED.length,
      userJobRoleCount: USER_JOB_ROLE_SEED.length,
      venueTypeCount: VENUE_TYPE_SEED.length,
      crmStageCount: CRM_STAGE_SEED.length,
      crmLeadSourceCount: CRM_LEAD_SOURCE_SEED.length,
      crmEventLineCount: CRM_EVENT_LINE_SEED.length,
      crmEventTypeCount: CRM_EVENT_TYPE_SEED.length,
      crmLossReasonCount: CRM_LOSS_REASON_SEED.length,
      contractTemplateCount: CONTRACT_TEMPLATE_SEED.length,
      locationsSeeded,
      bootstrapAdminCreated,
    };
  });
}
