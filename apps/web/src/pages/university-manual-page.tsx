import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Clock3,
  Layers3,
  ListTree,
  Printer,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  UNIVERSITY_MANUAL,
  getAdjacentModules,
  getManualModuleBySlug,
  getManualStats,
} from '@/data/university-manual';
import { ManualSearch } from '@/components/university/manual-search';
import { ManualSectionView } from '@/components/university/manual-section-view';
import { ManualToc } from '@/components/university/manual-toc';
import {
  UniversityBackLink,
  UniversityModuleIcon,
} from '@/components/university/university-brand';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

function formatDateBr(value: string): string {
  const [year, month, day] = value.split('-');
  return year && month && day ? `${day}/${month}/${year}` : value;
}

export function UniversityManualPage() {
  const { moduleSlug } = useParams<{ moduleSlug?: string }>();
  const location = useLocation();
  const mainRef = useRef<HTMLElement | null>(null);
  const [tocOpen, setTocOpen] = useState(false);

  const stats = getManualStats();
  const requestedModule = getManualModuleBySlug(moduleSlug);
  const fallbackModule = !moduleSlug ? UNIVERSITY_MANUAL[0] ?? null : null;
  const activeModule = requestedModule ?? fallbackModule;

  const adjacent = useMemo(
    () => (activeModule ? getAdjacentModules(activeModule.slug) : { previous: null, next: null }),
    [activeModule],
  );

  useEffect(() => {
    const hash = location.hash.replace(/^#/, '');
    if (!hash) {
      mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    const timer = window.setTimeout(() => {
      const target = document.getElementById(hash);
      if (target) {
        target.scrollIntoView({ block: 'start', behavior: 'auto' });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [activeModule?.slug, location.hash]);

  if (!activeModule) {
    return (
      <div
        className="sv-university-print-root flex h-dvh min-w-0 flex-col overflow-hidden bg-[#f6f5f1]"
        data-university-manual-page="true"
        data-university-manual-not-found="true"
      >
        <header className="sv-no-print shrink-0 border-b border-zinc-200/80 bg-white/92">
          <div className="h-1 w-full bg-gradient-to-r from-amber-400 via-amber-500 to-zinc-900" />
          <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-3 py-2.5 sm:px-6">
            <UniversityBackLink />
            <span className="text-xs font-semibold text-zinc-500">
              Universidade ONE / Manual do Portal ONE
            </span>
          </div>
        </header>
        <main
          ref={mainRef}
          className="sv-university-main min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-10"
        >
          <div className="sv-surface mx-auto max-w-xl rounded-3xl p-6 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-700">
              <BookOpen className="size-5" aria-hidden="true" />
            </div>
            <h1 className="mt-3 text-xl font-bold text-zinc-900">
              Capítulo não encontrado
            </h1>
            <p className="mt-1.5 text-sm leading-6 text-zinc-600">
              O capítulo solicitado não existe no Manual Completo do Portal ONE.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button asChild>
                <Link to="/universidade-one/manual">Abrir o início do manual</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/universidade-one">Ir para o início</Link>
              </Button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const module = activeModule;
  const moduleFields = module.sections.reduce((total, section) => total + (section.fields?.length ?? 0), 0);
  const moduleActions = module.sections.reduce((total, section) => total + (section.actions?.length ?? 0), 0);
  const moduleStatuses = module.sections.reduce((total, section) => total + (section.statuses?.length ?? 0), 0);

  return (
    <div
      className="sv-university-print-root flex h-dvh min-w-0 flex-col overflow-hidden bg-[#f6f5f1] text-zinc-900"
      data-university-manual-page="true"
      data-manual-module-slug={module.slug}
      data-manual-module-order={module.order}
    >
      <header className="sv-university-topbar sv-no-print relative z-40 shrink-0 border-b border-zinc-200/80 bg-white/92 backdrop-blur-md">
        <div className="h-1 w-full bg-gradient-to-r from-amber-400 via-amber-500 to-zinc-900" />
        <div className="mx-auto flex w-full max-w-[1680px] flex-wrap items-center gap-2 px-3 py-2.5 sm:px-5 lg:flex-nowrap lg:gap-3">
          <UniversityBackLink />
          <div
            data-university-breadcrumb="true"
            className="hidden min-w-0 flex-1 items-center gap-1.5 text-xs text-zinc-500 lg:flex"
          >
            <Link
              to="/universidade-one"
              className="truncate font-medium text-zinc-500 hover:text-amber-800"
            >
              Universidade ONE
            </Link>
            <span aria-hidden="true">/</span>
            <span className="truncate font-semibold text-zinc-800">
              Manual do Portal ONE
            </span>
          </div>
          <div className="ml-auto flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 sm:flex-nowrap lg:flex-none">
            <button
              type="button"
              data-manual-toc-toggle="true"
              onClick={() => setTocOpen(true)}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-amber-300/80 bg-white px-3 py-2 text-xs font-bold text-amber-950 shadow-2xs transition-colors hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none lg:hidden"
            >
              <ListTree className="size-4" aria-hidden="true" />
              Sumário
            </button>
            <ManualSearch
              className="min-w-0 flex-1 sm:w-64 md:w-80"
              placeholder="Buscar no manual: botão, campo, status ou assunto..."
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-manual-print="true"
              onClick={() => window.print()}
              className="min-h-11 shrink-0 rounded-xl border-zinc-300 bg-white text-xs font-bold text-zinc-900 shadow-2xs hover:border-amber-300 hover:bg-amber-50 sm:min-h-9"
            >
              <Printer className="size-4 text-amber-600" aria-hidden="true" />
              <span className="whitespace-nowrap">Imprimir / Salvar PDF</span>
            </Button>
          </div>
        </div>
        <div
          data-university-breadcrumb-mobile="true"
          className="flex min-w-0 items-center gap-1.5 border-t border-zinc-100 px-3 py-1.5 text-[11px] text-zinc-500 sm:px-5 lg:hidden"
        >
          <Link to="/universidade-one" className="font-medium text-zinc-500">
            Universidade ONE
          </Link>
          <span aria-hidden="true">/</span>
          <span className="font-semibold text-zinc-800">Manual do Portal ONE</span>
        </div>
      </header>

      <div className="flex min-h-0 min-w-0 flex-1">
        <aside className="sv-university-toc sv-no-print hidden min-h-0 w-72 shrink-0 flex-col border-r border-zinc-200/80 bg-[#fcfbf9] lg:flex">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
            <ManualToc modules={UNIVERSITY_MANUAL} activeSlug={module.slug} />
          </div>
          <div className="shrink-0 border-t border-zinc-200/80 bg-[#faf9f6] p-3">
            <Link
              to="/universidade-one"
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-amber-300/80 bg-white px-3 py-2 text-xs font-bold text-amber-950 shadow-2xs transition-colors hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none"
            >
              <Layers3 className="size-3.5 text-amber-600" aria-hidden="true" />
              Início da Universidade ONE
            </Link>
          </div>
        </aside>

        <main
          ref={mainRef}
          data-university-manual-main="true"
          className="sv-university-main min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto bg-[#f6f5f1]"
        >
          <article className="sv-university-article mx-auto w-full max-w-5xl space-y-4 px-3 py-4 sm:space-y-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
            <header className="sv-surface sv-spotlight-cone min-w-0 overflow-hidden rounded-3xl border-amber-200/80 p-4 sm:p-6">
              <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-amber-900 uppercase">
                      <UniversityModuleIcon name={module.icon} className="size-3.5" />
                      Capítulo {String(module.order).padStart(2, '0')} · {module.group}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-zinc-600">
                      <Clock3 className="size-3 text-amber-600" aria-hidden="true" />
                      Leitura estimada: {module.estimatedMinutes} min
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-zinc-600">
                      Atualizado em {formatDateBr(module.lastUpdated)}
                    </span>
                  </div>
                  <h1
                    data-manual-chapter-title="true"
                    className="break-words text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl lg:text-3xl"
                  >
                    {module.title}
                  </h1>
                  <p className="max-w-3xl text-xs leading-5 text-zinc-600 sm:text-sm sm:leading-6">
                    {module.description}
                  </p>
                </div>
                <div className="grid shrink-0 grid-cols-3 gap-2 sm:w-56 sm:grid-cols-1 sm:gap-1.5">
                  <div className="rounded-xl border border-zinc-200 bg-white/85 px-2.5 py-2 text-center sm:text-left">
                    <p className="font-mono text-[9px] font-semibold tracking-wider text-zinc-500 uppercase">
                      Campos
                    </p>
                    <p className="sv-stencil text-base font-bold text-zinc-900">
                      {moduleFields}
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-200 bg-white/85 px-2.5 py-2 text-center sm:text-left">
                    <p className="font-mono text-[9px] font-semibold tracking-wider text-zinc-500 uppercase">
                      Botões
                    </p>
                    <p className="sv-stencil text-base font-bold text-zinc-900">
                      {moduleActions}
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-200 bg-white/85 px-2.5 py-2 text-center sm:text-left">
                    <p className="font-mono text-[9px] font-semibold tracking-wider text-zinc-500 uppercase">
                      Status e avisos
                    </p>
                    <p className="sv-stencil text-base font-bold text-zinc-900">
                      {moduleStatuses}
                    </p>
                  </div>
                </div>
              </div>

              {(module.whereToFind && module.whereToFind.length > 0) ||
              (module.whoCanAccess && module.whoCanAccess.length > 0) ||
              (module.audiences && module.audiences.length > 0) ? (
                <div className="mt-4 grid min-w-0 gap-2 border-t border-zinc-200/70 pt-3 text-[11px] sm:grid-cols-2">
                  {module.whereToFind && module.whereToFind.length > 0 ? (
                    <div className="min-w-0">
                      <p className="font-mono text-[9px] font-semibold tracking-wider text-zinc-400 uppercase">
                        Onde encontrar no menu
                      </p>
                      <ul className="mt-1 space-y-1">
                        {module.whereToFind.map((menuPath) => (
                          <li
                            key={menuPath}
                            className="max-w-full rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] leading-4 break-words text-zinc-700"
                          >
                            {menuPath}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <div className="min-w-0 space-y-1.5">
                    {module.whoCanAccess && module.whoCanAccess.length > 0 ? (
                      <div>
                        <p className="flex items-center gap-1 font-mono text-[9px] font-semibold tracking-wider text-zinc-400 uppercase">
                          <ShieldCheck className="size-3" aria-hidden="true" />
                          Quem pode acessar
                        </p>
                        <ul className="mt-1 space-y-1">
                          {module.whoCanAccess.map((accessRule) => (
                            <li
                              key={accessRule}
                              className="max-w-full rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] leading-4 break-words text-zinc-700"
                            >
                              {accessRule}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {module.audiences && module.audiences.length > 0 ? (
                      <div>
                        <p className="font-mono text-[9px] font-semibold tracking-wider text-zinc-400 uppercase">
                          Quem usa esta área
                        </p>
                        <p className="mt-0.5 break-words text-zinc-600">
                          {module.audiences.join(' · ')}
                        </p>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </header>

            {module.sections.map((section) => (
              <ManualSectionView key={section.id} module={module} section={section} />
            ))}

            <nav
              data-manual-chapter-nav="true"
              aria-label="Navegação entre capítulos do manual"
              className="sv-university-chapter-nav sv-no-print grid min-w-0 gap-3 pt-2 sm:grid-cols-2"
            >
              {adjacent.previous ? (
                <Link
                  to={`/universidade-one/manual/${adjacent.previous.slug}`}
                  data-manual-prev-chapter="true"
                  className="sv-surface sv-surface-interactive group flex min-w-0 flex-col gap-1 rounded-2xl p-3.5 focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none"
                >
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900">
                    <ArrowLeft className="size-3.5" aria-hidden="true" />
                    ← Capítulo anterior
                  </span>
                  <span className="break-words text-xs font-semibold text-zinc-700 group-hover:text-zinc-950">
                    {String(adjacent.previous.order).padStart(2, '0')}. {adjacent.previous.title}
                  </span>
                </Link>
              ) : (
                <span className="hidden sm:block" aria-hidden="true" />
              )}
              {adjacent.next ? (
                <Link
                  to={`/universidade-one/manual/${adjacent.next.slug}`}
                  data-manual-next-chapter="true"
                  className="sv-surface sv-surface-interactive group flex min-w-0 flex-col gap-1 rounded-2xl p-3.5 text-right focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none"
                >
                  <span className="inline-flex items-center justify-end gap-1.5 text-[11px] font-bold text-amber-900">
                    Próximo capítulo →
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </span>
                  <span className="break-words text-xs font-semibold text-zinc-700 group-hover:text-zinc-950">
                    {String(adjacent.next.order).padStart(2, '0')}. {adjacent.next.title}
                  </span>
                </Link>
              ) : (
                <span className="hidden sm:block" aria-hidden="true" />
              )}
            </nav>

            <footer className="flex min-w-0 flex-wrap items-center justify-between gap-2 pb-3 text-[11px] text-zinc-500">
              <span>
                Manual Completo do Portal ONE · {stats.moduleCount} módulos ·{' '}
                {stats.sectionCount} páginas/seções · atualizado em{' '}
                {formatDateBr(stats.lastUpdated)}
              </span>
              <Link
                to="/universidade-one"
                className="font-semibold text-amber-900 underline decoration-amber-300 underline-offset-2 hover:text-amber-700"
              >
                Voltar ao início da Universidade ONE
              </Link>
            </footer>
          </article>
        </main>
      </div>

      <Dialog open={tocOpen} onOpenChange={setTocOpen}>
        <DialogContent
          showCloseButton={false}
          data-manual-mobile-toc-dialog="true"
          className="top-0 left-0 h-svh max-h-svh w-[88vw] max-w-sm translate-x-0 translate-y-0 gap-0 rounded-none border-y-0 border-l-0 p-0"
        >
          <DialogTitle className="sr-only">Sumário do Manual do Portal ONE</DialogTitle>
          <DialogDescription className="sr-only">
            Navegue por capítulos e subtópicos do manual.
          </DialogDescription>
          <div className="flex h-full min-h-0 flex-col">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-950 px-4 py-3 text-zinc-50">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-semibold tracking-wider text-amber-300 uppercase">
                  Universidade ONE
                </p>
                <p className="text-sm font-bold">Sumário do manual</p>
              </div>
              <DialogClose asChild>
                <button
                  type="button"
                  data-manual-toc-close="true"
                  aria-label="Fechar sumário"
                  className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-zinc-100 hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none"
                >
                  <X className="size-4" />
                </button>
              </DialogClose>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
              <ManualToc
                modules={UNIVERSITY_MANUAL}
                activeSlug={module.slug}
                onNavigate={() => setTocOpen(false)}
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
