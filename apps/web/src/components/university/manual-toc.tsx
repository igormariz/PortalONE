import { ChevronRight, GraduationCap } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  UNIVERSITY_MANUAL_GROUPS,
  getSectionAnchorId,
} from '@/data/university-manual';
import type { ManualModule } from '@/data/university-manual/types';
import { cn } from '@/lib/utils';

export function ManualToc({
  modules,
  activeSlug,
  onNavigate,
  className,
}: {
  modules: ManualModule[];
  activeSlug: string | null;
  onNavigate?: () => void;
  className?: string;
}) {
  const grouped = new Map<string, ManualModule[]>();
  for (const module of modules) {
    const group = module.group;
    const current = grouped.get(group) ?? [];
    current.push(module);
    grouped.set(group, current);
  }
  const groupOrder = [
    ...UNIVERSITY_MANUAL_GROUPS.filter((group) => grouped.has(group)),
    ...[...grouped.keys()].filter(
      (group) => !(UNIVERSITY_MANUAL_GROUPS as readonly string[]).includes(group),
    ),
  ];
  const activeModule = modules.find((module) => module.slug === activeSlug) ?? null;
  const activeModuleSections = activeModule?.sections ?? [];

  return (
    <nav
      data-manual-toc="true"
      aria-label="Sumário do Manual do Portal ONE"
      className={cn('min-w-0 space-y-4', className)}
    >
      <div className="flex items-center gap-2 px-1">
        <GraduationCap className="size-4 shrink-0 text-amber-600" aria-hidden="true" />
        <p className="sv-eyebrow">Sumário do manual</p>
      </div>
      {groupOrder.map((group) => (
        <div key={group} className="min-w-0 space-y-1">
          <p className="px-1 font-mono text-[10px] font-semibold tracking-[0.12em] text-zinc-400 uppercase">
            {group}
          </p>
          <ul className="min-w-0 space-y-0.5">
            {(grouped.get(group) ?? []).map((module) => {
              const active = module.slug === activeSlug;
              return (
                <li key={module.slug} className="min-w-0">
                  <Link
                    to={`/universidade-one/manual/${module.slug}`}
                    onClick={onNavigate}
                    data-manual-toc-link={module.slug}
                    data-manual-toc-active={active ? 'true' : 'false'}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex min-h-10 min-w-0 items-start gap-2 rounded-xl px-2.5 py-2 text-xs leading-4 font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none',
                      active
                        ? 'bg-zinc-900 text-white shadow-sm ring-1 ring-zinc-900/10'
                        : 'text-zinc-600 hover:bg-amber-50/70 hover:text-zinc-900',
                    )}
                  >
                    <span
                      className={cn(
                        'sv-stencil mt-0.5 inline-flex h-5 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold',
                        active
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-[#efede7] text-zinc-500',
                      )}
                    >
                      {String(module.order).padStart(2, '0')}
                    </span>
                    <span className="min-w-0 flex-1 break-words">{module.title}</span>
                    <ChevronRight
                      className={cn(
                        'mt-0.5 size-3.5 shrink-0',
                        active ? 'text-amber-300' : 'text-zinc-300',
                      )}
                      aria-hidden="true"
                    />
                  </Link>
                  {active && activeModuleSections.length > 0 ? (
                    <ul
                      data-manual-toc-subtopics="true"
                      className="mt-1 ml-4 space-y-0.5 border-l border-amber-300/70 pl-2.5"
                    >
                      {activeModuleSections.map((section) => (
                        <li key={section.id} className="min-w-0">
                          <Link
                            to={`/universidade-one/manual/${module.slug}#${getSectionAnchorId(module.slug, section.id)}`}
                            onClick={onNavigate}
                            data-manual-toc-subtopic={section.id}
                            className="block min-h-8 min-w-0 rounded-lg px-2 py-1.5 text-[11px] leading-4 break-words text-zinc-600 transition-colors hover:bg-amber-50/80 hover:text-amber-950 focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none"
                          >
                            {section.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
