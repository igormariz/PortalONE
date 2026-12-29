import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  GraduationCap,
  Layers3,
  PlayCircle,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  UNIVERSITY_MANUAL,
  getManualStats,
} from '@/data/university-manual';
import { ManualSearch } from '@/components/university/manual-search';
import {
  UniversityBackLink,
  UniversityBrandMark,
  UniversityModuleIcon,
} from '@/components/university/university-brand';
import { cn } from '@/lib/utils';

function formatDateBr(value: string): string {
  const [year, month, day] = value.split('-');
  return year && month && day ? `${day}/${month}/${year}` : value;
}

export function UniversityOnePage() {
  const stats = getManualStats();
  const moduleCount = UNIVERSITY_MANUAL.length;

  return (
    <div
      className="flex h-dvh min-w-0 flex-col overflow-hidden bg-[#f6f5f1] text-zinc-900"
      data-university-hub="true"
    >
      <header className="sv-no-print relative z-30 shrink-0 border-b border-zinc-200/80 bg-white/92 backdrop-blur-md">
        <div className="h-1 w-full bg-gradient-to-r from-amber-400 via-amber-500 to-zinc-900" />
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-2 px-3 py-2.5 sm:px-6 lg:flex-nowrap lg:gap-4">
          <UniversityBackLink />
          <div className="hidden min-w-0 items-center gap-2 lg:flex">
            <span className="h-5 w-px bg-zinc-200" aria-hidden="true" />
            <UniversityBrandMark />
          </div>
          <div className="ml-auto flex min-w-0 flex-1 justify-end sm:flex-none">
            <ManualSearch
              className="w-full sm:w-80 md:w-96"
              placeholder="Buscar no manual: botão, campo, status ou assunto..."
            />
          </div>
        </div>
      </header>

      <main
        data-university-hub-main="true"
        className="sv-university-main min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto"
      >
        <div className="mx-auto w-full max-w-7xl space-y-6 px-3 py-4 sm:px-6 sm:py-6 lg:space-y-8 lg:py-8">
          <section className="sv-surface sv-spotlight-cone min-w-0 overflow-hidden rounded-3xl border-amber-200/80 p-5 sm:p-7 lg:p-8">
            <div className="flex min-w-0 flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 max-w-3xl space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <UniversityBrandMark />
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-amber-900 uppercase">
                    <GraduationCap className="size-3.5" aria-hidden="true" />
                    Portal de estudos e treinamentos
                  </span>
                </div>
                <h1 className="text-2xl leading-tight font-bold tracking-tight text-zinc-900 sm:text-3xl lg:text-4xl">
                  Universidade ONE
                </h1>
                <p className="max-w-2xl text-sm leading-6 text-zinc-600">
                  Central oficial de aprendizado do Portal ONE. Aqui você encontra o
                  Manual Completo do Usuário, com todos os módulos, telas, campos,
                  botões, status e fluxos reais do sistema — sempre atualizado junto
                  com o produto.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700">
                    <Layers3 className="size-3.5 text-amber-600" aria-hidden="true" />
                    {moduleCount} módulos
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700">
                    <BookOpen className="size-3.5 text-amber-600" aria-hidden="true" />
                    {stats.sectionCount} páginas/seções documentadas
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700">
                    <Clock3 className="size-3.5 text-amber-600" aria-hidden="true" />
                    Atualizado em {formatDateBr(stats.lastUpdated)}
                  </span>
                </div>
              </div>
              <div className="grid min-w-0 shrink-0 grid-cols-2 gap-2 sm:grid-cols-4 lg:w-[330px] lg:grid-cols-2">
                <div className="min-w-0 rounded-2xl border border-zinc-200/80 bg-white/85 p-3">
                  <p className="font-mono text-[9px] font-semibold tracking-wider text-zinc-500 uppercase">
                    Módulos
                  </p>
                  <p className="sv-stencil mt-1 text-2xl font-bold text-zinc-900">
                    {stats.moduleCount}
                  </p>
                </div>
                <div className="min-w-0 rounded-2xl border border-zinc-200/80 bg-white/85 p-3">
                  <p className="font-mono text-[9px] font-semibold tracking-wider text-zinc-500 uppercase">
                    Páginas
                  </p>
                  <p className="sv-stencil mt-1 text-2xl font-bold text-zinc-900">
                    {stats.sectionCount}
                  </p>
                </div>
                <div className="min-w-0 rounded-2xl border border-zinc-200/80 bg-white/85 p-3">
                  <p className="font-mono text-[9px] font-semibold tracking-wider text-zinc-500 uppercase">
                    Imagens das telas
                  </p>
                  <p className="sv-stencil mt-1 text-2xl font-bold text-zinc-900">
                    {stats.imageCount}
                  </p>
                </div>
                <div className="min-w-0 rounded-2xl border border-zinc-200/80 bg-white/85 p-3">
                  <p className="font-mono text-[9px] font-semibold tracking-wider text-zinc-500 uppercase">
                    Campos e ações
                  </p>
                  <p className="sv-stencil mt-1 text-2xl font-bold text-zinc-900">
                    {stats.fieldCount + stats.actionCount}
                  </p>
                </div>
              </div>
            </div>

            <Link
              to="/universidade-one/manual"
              data-university-manual-card="true"
              className="group mt-6 flex min-w-0 flex-col gap-4 rounded-3xl border border-amber-300/80 bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-950 p-5 text-zinc-50 shadow-[0_18px_45px_-24px_rgba(245,158,11,0.85)] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none sm:flex-row sm:items-center sm:justify-between sm:p-6"
            >
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-amber-300 uppercase">
                    <Sparkles className="size-3.5" aria-hidden="true" />
                    Destaque principal
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-400">
                    <CheckCircle2 className="size-3 text-emerald-400" aria-hidden="true" />
                    Conteúdo extraído do sistema real
                  </span>
                </div>
                <h2 className="text-xl leading-tight font-bold tracking-tight sm:text-2xl">
                  Manual Completo do Portal ONE
                </h2>
                <p className="max-w-2xl text-xs leading-5 text-zinc-300 sm:text-sm">
                  Do primeiro acesso ao pós-evento: ciclo de vida do evento, avisos
                  paralelos, CRM / Pipeline, Agenda, Armazém, Logística, Coordenador e
                  Administração — com imagens reais das telas, tabelas de campos, botões,
                  status e passo a passo.
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-zinc-300">
                  <span>{moduleCount} módulos</span>
                  <span aria-hidden="true">·</span>
                  <span>{stats.sectionCount} páginas documentadas</span>
                  <span aria-hidden="true">·</span>
                  <span>{stats.imageCount} imagens reais das telas</span>
                  <span aria-hidden="true">·</span>
                  <span>Atualizado em {formatDateBr(stats.lastUpdated)}</span>
                </div>
              </div>
              <span
                data-university-open-manual="true"
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-zinc-950 shadow-[0_0_22px_rgba(251,191,36,0.35)] transition-colors group-hover:bg-amber-300"
              >
                Abrir Manual →
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </Link>
          </section>

          <section className="min-w-0 space-y-3" aria-labelledby="university-quick-access-title">
            <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.75)]" />
                  <p className="sv-eyebrow">Acesso rápido</p>
                </div>
                <h2
                  id="university-quick-access-title"
                  className="mt-1 text-lg font-bold tracking-tight text-zinc-900 sm:text-xl"
                >
                  Acesso rápido por módulo
                </h2>
              </div>
              <Link
                to="/universidade-one/manual"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-amber-300/80 bg-white px-3 py-1.5 text-xs font-bold text-amber-950 shadow-2xs transition-colors hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none"
              >
                Ver manual completo
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {UNIVERSITY_MANUAL.map((module) => (
                <Link
                  key={module.slug}
                  to={`/universidade-one/manual/${module.slug}`}
                  data-university-module-card={module.slug}
                  className="sv-surface sv-surface-interactive group flex min-w-0 flex-col gap-3 rounded-3xl p-4 focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none sm:p-5"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={cn(
                        'flex size-10 shrink-0 items-center justify-center rounded-2xl border text-zinc-900 shadow-2xs',
                        module.accent === 'emerald'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : module.accent === 'sky'
                            ? 'border-sky-200 bg-sky-50 text-sky-800'
                            : module.accent === 'violet'
                              ? 'border-violet-200 bg-violet-50 text-violet-800'
                              : module.accent === 'purple'
                                ? 'border-purple-200 bg-purple-50 text-purple-800'
                                : module.accent === 'rose'
                                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                                  : module.accent === 'zinc'
                                    ? 'border-zinc-200 bg-zinc-100 text-zinc-700'
                                    : 'border-amber-200 bg-amber-50 text-amber-800',
                      )}
                    >
                      <UniversityModuleIcon name={module.icon} className="size-4.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                        Capítulo {String(module.order).padStart(2, '0')} · {module.group}
                      </p>
                      <h3 className="mt-0.5 break-words text-sm font-bold text-zinc-900 group-hover:text-amber-800">
                        {module.title}
                      </h3>
                    </div>
                  </div>
                  <p className="line-clamp-3 text-xs leading-5 text-zinc-600">
                    {module.description}
                  </p>
                  <div className="mt-auto flex min-w-0 flex-wrap items-center gap-1.5 border-t border-zinc-100 pt-2.5 text-[10px] font-semibold text-zinc-500">
                    <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5">
                      {module.sections.length} seções
                    </span>
                    <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5">
                      {module.sections.reduce((total, section) => total + (section.fields?.length ?? 0), 0)} campos
                    </span>
                    <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5">
                      {module.sections.reduce((total, section) => total + (section.actions?.length ?? 0), 0)} botões
                    </span>
                    <span className="ml-auto inline-flex items-center gap-1 text-amber-800">
                      Abrir capítulo
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          <section
            data-university-roadmap="true"
            className="flex min-w-0 flex-col gap-3 rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50/90 via-white to-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-5"
          >
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-amber-200 bg-white text-amber-700 shadow-2xs">
                <PlayCircle className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="sv-eyebrow">Próximos passos</p>
                <h2 className="mt-1 text-sm font-bold text-zinc-900 sm:text-base">
                  Em breve na Universidade ONE
                </h2>
                <p className="mt-1 max-w-3xl text-xs leading-5 text-zinc-600">
                  Trilhas em vídeo por função e avaliações práticas estão nos planos de
                  evolução desta área. Nenhum atalho vazio ou página provisória foi
                  criado: novidades só entram quando estiverem prontas para uso.
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-amber-300/80 bg-white px-3 py-1.5 text-[11px] font-semibold text-amber-900 sm:self-center">
              <Sparkles className="size-3.5 text-amber-600" aria-hidden="true" />
              Evolução contínua
            </span>
          </section>

          <footer className="pb-2 text-center text-[11px] leading-5 text-zinc-500">
            Universidade ONE · Manual Completo do Portal ONE · Última atualização em{' '}
            {formatDateBr(stats.lastUpdated)} · {stats.fieldCount} campos,{' '}
            {stats.actionCount} botões e {stats.statusCount} status e avisos documentados.
          </footer>
        </div>
      </main>
    </div>
  );
}
