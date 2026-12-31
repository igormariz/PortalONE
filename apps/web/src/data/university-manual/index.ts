import type {
  ManualModule,
  ManualSearchResult,
  ManualStats,
} from './types';
import { modulePrimeirosPassos } from './primeiros-passos';
import { moduleCicloDeVida } from './ciclo-de-vida';
import { moduleDashboard } from './dashboard';
import { moduleMeusEventos } from './meus-eventos';
import { moduleCrmPipeline } from './crm-pipeline';
import { moduleAgendaEventos } from './agenda-eventos';
import { moduleEventosDetalhe } from './eventos-detalhe';
import { moduleArmazemExpedicao } from './armazem-expedicao';
import { moduleManutencao } from './manutencao';
import { moduleLogisticaReservas } from './logistica-reservas';
import { moduleCoordenador } from './coordenador';
import { moduleAdmFinanceiro } from './adm-financeiro';
import { moduleCadastrosAdministracao } from './cadastros-administracao';

export const UNIVERSITY_MANUAL_LAST_UPDATED = '2026-12-31';

export const UNIVERSITY_MANUAL: ManualModule[] = [
  modulePrimeirosPassos,
  moduleCicloDeVida,
  moduleDashboard,
  moduleMeusEventos,
  moduleCrmPipeline,
  moduleAgendaEventos,
  moduleEventosDetalhe,
  moduleArmazemExpedicao,
  moduleManutencao,
  moduleLogisticaReservas,
  moduleCoordenador,
  moduleAdmFinanceiro,
  moduleCadastrosAdministracao,
].sort((left, right) => left.order - right.order);

export const UNIVERSITY_MANUAL_GROUPS = [
  'Fundamentos',
  'Comercial e Planejamento',
  'Operação',
  'Gestão e Administração',
] as const;

export function getManualModuleBySlug(slug: string | undefined): ManualModule | null {
  if (!slug) return null;
  return UNIVERSITY_MANUAL.find((module) => module.slug === slug) ?? null;
}

export function getAdjacentModules(slug: string): {
  previous: ManualModule | null;
  next: ManualModule | null;
} {
  const index = UNIVERSITY_MANUAL.findIndex((module) => module.slug === slug);
  if (index < 0) return { previous: null, next: null };
  return {
    previous: UNIVERSITY_MANUAL[index - 1] ?? null,
    next: UNIVERSITY_MANUAL[index + 1] ?? null,
  };
}

export function getSectionAnchorId(moduleSlug: string, sectionId: string): string {
  return `secao-${moduleSlug}-${sectionId}`;
}

export function getManualStats(): ManualStats {
  let sectionCount = 0;
  let fieldCount = 0;
  let actionCount = 0;
  let statusCount = 0;
  let flowStepCount = 0;
  const imageFiles = new Set<string>();

  for (const module of UNIVERSITY_MANUAL) {
    for (const section of module.sections) {
      sectionCount += 1;
      fieldCount += section.fields?.length ?? 0;
      actionCount += section.actions?.length ?? 0;
      statusCount += section.statuses?.length ?? 0;
      flowStepCount += section.flow?.length ?? 0;
      for (const image of section.images ?? []) imageFiles.add(image.file);
    }
  }

  return {
    moduleCount: UNIVERSITY_MANUAL.length,
    sectionCount,
    fieldCount,
    actionCount,
    statusCount,
    imageCount: imageFiles.size,
    flowStepCount,
    lastUpdated: UNIVERSITY_MANUAL_LAST_UPDATED,
  };
}

export function normalizeManualSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

type SearchIndexEntry = {
  result: ManualSearchResult;
  titleNormalized: string;
  haystackNormalized: string;
  order: number;
};

let cachedSearchIndex: SearchIndexEntry[] | null = null;

const KIND_LABELS: Record<ManualSearchResult['kind'], string> = {
  modulo: 'Módulo',
  secao: 'Seção',
  campo: 'Campo',
  botao: 'Botão / ação',
  status: 'Status / aviso',
  passo: 'Passo a passo',
  dica: 'Dica',
  imagem: 'Imagem da tela',
};

function buildSearchIndex(): SearchIndexEntry[] {
  if (cachedSearchIndex) return cachedSearchIndex;
  const entries: SearchIndexEntry[] = [];
  let order = 0;

  function pushEntry(input: {
    module: ManualModule;
    sectionId: string;
    sectionTitle: string;
    kind: ManualSearchResult['kind'];
    title: string;
    snippet: string;
    searchable: string[];
  }) {
    const module = input.module;
    const anchorId = getSectionAnchorId(module.slug, input.sectionId);
    const titleNormalized = normalizeManualSearch(input.title);
    const haystackNormalized = normalizeManualSearch(
      [input.title, input.snippet, ...input.searchable, module.title, input.sectionTitle].join(' '),
    );
    const result: ManualSearchResult = {
      id: `${module.slug}:${input.sectionId}:${input.kind}:${order}`,
      moduleSlug: module.slug,
      moduleTitle: module.title,
      chapterNumber: module.order,
      sectionId: input.sectionId,
      sectionTitle: input.sectionTitle,
      anchorId,
      kind: input.kind,
      kindLabel: KIND_LABELS[input.kind],
      title: input.title,
      snippet: input.snippet,
      href: `/universidade-one/manual/${module.slug}#${anchorId}`,
    };
    entries.push({ result, titleNormalized, haystackNormalized, order });
    order += 1;
  }

  for (const module of UNIVERSITY_MANUAL) {
    const firstSection = module.sections[0];
    const firstSectionId = firstSection?.id ?? 'visao-geral';
    const firstSectionTitle = firstSection?.title ?? module.title;
    pushEntry({
      module,
      sectionId: firstSectionId,
      sectionTitle: firstSectionTitle,
      kind: 'modulo',
      title: module.title,
      snippet: module.description,
      searchable: [
        module.shortTitle ?? '',
        module.description,
        ...(module.overviewKeywords ?? []),
        ...(module.audiences ?? []),
        ...(module.whereToFind ?? []),
        ...(module.whoCanAccess ?? []),
      ],
    });

    for (const section of module.sections) {
      const sectionFreeText = [
        section.title,
        section.lead ?? '',
        ...(section.paragraphs ?? []),
        ...(section.bullets ?? []),
        section.callout?.title ?? '',
        section.callout?.body ?? '',
        ...(section.tips ?? []).flatMap((tip) => [tip.title, tip.body]),
        ...(section.commonErrors ?? []).flatMap((item) => [item.question, item.answer]),
        ...(section.images ?? []).flatMap((image) => [image.alt, image.caption]),
        ...(section.statuses ?? []).flatMap((status) => [status.label, status.kind, status.meaning, status.when ?? '']),
        ...(section.fields ?? []).flatMap((field) => [field.name, field.type, field.rules]),
        ...(section.actions ?? []).flatMap((action) => [action.label, action.location, action.behavior, action.conditions ?? '']),
        ...(section.flow ?? []).flatMap((step) => [step.label, step.detail ?? '']),
        ...(section.steps ?? []).flatMap((step) => [step.title, step.description]),
      ].join(' ');

      pushEntry({
        module,
        sectionId: section.id,
        sectionTitle: section.title,
        kind: 'secao',
        title: section.title,
        snippet:
          section.lead ??
          section.paragraphs?.[0] ??
          section.bullets?.[0] ??
          section.callout?.body ??
          module.title,
        searchable: [sectionFreeText],
      });

      for (const field of section.fields ?? []) {
        pushEntry({
          module,
          sectionId: section.id,
          sectionTitle: section.title,
          kind: 'campo',
          title: field.name,
          snippet: `${field.type} · ${field.required} — ${field.rules}`,
          searchable: [field.name, field.type, field.required, field.rules, sectionFreeText],
        });
      }

      for (const action of section.actions ?? []) {
        pushEntry({
          module,
          sectionId: section.id,
          sectionTitle: section.title,
          kind: 'botao',
          title: action.label,
          snippet: `${action.location} — ${action.behavior}`,
          searchable: [
            action.label,
            action.location,
            action.behavior,
            action.conditions ?? '',
            sectionFreeText,
          ],
        });
      }

      for (const status of section.statuses ?? []) {
        pushEntry({
          module,
          sectionId: section.id,
          sectionTitle: section.title,
          kind: 'status',
          title: status.label,
          snippet: `${status.kind} — ${status.meaning}`,
          searchable: [
            status.label,
            status.kind,
            status.meaning,
            status.when ?? '',
            sectionFreeText,
          ],
        });
      }

      for (const step of section.steps ?? []) {
        pushEntry({
          module,
          sectionId: section.id,
          sectionTitle: section.title,
          kind: 'passo',
          title: step.title,
          snippet: step.description,
          searchable: [step.title, step.description, sectionFreeText],
        });
      }

      for (const tip of section.tips ?? []) {
        pushEntry({
          module,
          sectionId: section.id,
          sectionTitle: section.title,
          kind: 'dica',
          title: tip.title,
          snippet: tip.body,
          searchable: [tip.title, tip.body, sectionFreeText],
        });
      }

      for (const image of section.images ?? []) {
        pushEntry({
          module,
          sectionId: section.id,
          sectionTitle: section.title,
          kind: 'imagem',
          title: image.caption,
          snippet: image.alt,
          searchable: [image.alt, image.caption, image.file, sectionFreeText],
        });
      }
    }
  }

  cachedSearchIndex = entries;
  return entries;
}

export function searchManual(query: string, limit = 60): ManualSearchResult[] {
  const normalized = normalizeManualSearch(query);
  if (!normalized) return [];
  const entries = buildSearchIndex();
  const scored: Array<{ entry: SearchIndexEntry; score: number }> = [];

  for (const entry of entries) {
    if (!entry.haystackNormalized.includes(normalized)) continue;
    let score = 3;
    if (entry.titleNormalized === normalized) score = 0;
    else if (entry.titleNormalized.startsWith(normalized)) score = 1;
    else if (entry.titleNormalized.includes(normalized)) score = 2;
    scored.push({ entry, score });
  }

  scored.sort((left, right) => {
    if (left.score !== right.score) return left.score - right.score;
    return left.entry.order - right.entry.order;
  });

  const seen = new Set<string>();
  const results: ManualSearchResult[] = [];
  for (const { entry } of scored) {
    const key = `${entry.result.kind}:${entry.result.title}:${entry.result.moduleSlug}:${entry.result.sectionId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(entry.result);
    if (results.length >= limit) break;
  }
  return results;
}
