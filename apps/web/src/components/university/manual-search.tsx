import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { searchManual } from '@/data/university-manual';
import type { ManualSearchResult } from '@/data/university-manual/types';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const KIND_CHIP_CLASSES: Record<ManualSearchResult['kind'], string> = {
  modulo: 'border-amber-300 bg-amber-50 text-amber-950',
  secao: 'border-zinc-300 bg-zinc-100 text-zinc-700',
  campo: 'border-sky-300 bg-sky-50 text-sky-900',
  botao: 'border-violet-300 bg-violet-50 text-violet-900',
  status: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  passo: 'border-purple-300 bg-purple-50 text-purple-900',
  dica: 'border-orange-300 bg-orange-50 text-orange-950',
  imagem: 'border-rose-300 bg-rose-50 text-rose-900',
};

export function ManualSearch({
  className,
  inputClassName,
  placeholder = 'Buscar no manual: botão, campo, status ou assunto...',
}: {
  className?: string;
  inputClassName?: string;
  placeholder?: string;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();
  const navigate = useNavigate();
  const location = useLocation();

  const results = useMemo(() => searchManual(query, 40), [query]);
  const trimmed = query.trim();

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  function selectResult(result: ManualSearchResult) {
    setOpen(false);
    setQuery('');
    const [pathname, hash] = result.href.split('#');
    const targetHash = hash ? `#${hash}` : '';
    const isSameDocument =
      pathname === location.pathname && targetHash === location.hash;
    if (isSameDocument) {
      document
        .getElementById(result.anchorId)
        ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      return;
    }
    navigate(result.href);
    window.setTimeout(() => {
      document
        .getElementById(result.anchorId)
        ?.scrollIntoView({ block: 'start' });
    }, 80);
  }

  return (
    <div
      ref={containerRef}
      data-manual-search="true"
      className={cn('relative min-w-0', className)}
    >
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-zinc-400"
        aria-hidden="true"
      />
      <Input
        data-manual-search-input="true"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          if (query.trim()) setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && results[0]) {
            event.preventDefault();
            selectResult(results[0]);
          }
          if (event.key === 'Escape') {
            setOpen(false);
          }
        }}
        placeholder={placeholder}
        aria-label="Buscar no Manual do Portal ONE"
        aria-controls={listId}
        aria-expanded={open && Boolean(trimmed)}
        className={cn(
          'h-11 w-full rounded-xl border-amber-200/90 bg-white pr-9 pl-9 text-base shadow-2xs focus-visible:border-amber-400 md:h-9 md:text-sm',
          inputClassName,
        )}
      />
      {query ? (
        <button
          type="button"
          aria-label="Limpar busca do manual"
          onClick={() => {
            setQuery('');
            setOpen(false);
          }}
          className="absolute top-1/2 right-1.5 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none md:size-7"
        >
          <X className="size-3.5" />
        </button>
      ) : null}

      {open && trimmed ? (
        <div
          id={listId}
          data-manual-search-results="true"
          className="absolute top-full right-0 z-50 mt-2 max-h-[min(70dvh,460px)] w-[min(92vw,480px)] min-w-0 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-2 shadow-2xl"
        >
          {results.length === 0 ? (
            <p
              data-manual-search-empty="true"
              className="px-3 py-4 text-center text-xs leading-5 text-zinc-500"
            >
              Nenhum resultado para “{trimmed}”. Tente buscar pelo nome de um botão,
              campo, status ou assunto.
            </p>
          ) : (
            <>
              <p className="px-2.5 pt-1 pb-2 font-mono text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                {results.length} resultado(s) · Manual do Portal ONE
              </p>
              <ul className="space-y-1">
                {results.map((result) => (
                  <li key={result.id}>
                    <button
                      type="button"
                      data-manual-search-result="true"
                      data-manual-search-kind={result.kind}
                      data-manual-search-module={result.moduleSlug}
                      data-manual-search-anchor={result.anchorId}
                      onClick={() => selectResult(result)}
                      className="flex w-full min-w-0 items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-amber-50/80 focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none"
                    >
                      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700">
                        <BookOpen className="size-3.5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase',
                              KIND_CHIP_CLASSES[result.kind],
                            )}
                          >
                            {result.kindLabel}
                          </span>
                          <span className="min-w-0 truncate text-[10px] font-semibold text-zinc-500">
                            Cap. {result.chapterNumber} · {result.moduleTitle} ›{' '}
                            {result.sectionTitle}
                          </span>
                        </span>
                        <span
                          data-manual-search-result-title="true"
                          className="mt-0.5 block break-words text-xs leading-4 font-bold text-zinc-900"
                        >
                          {result.title}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block break-words text-[11px] leading-4 text-zinc-500">
                          {result.snippet}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
