import { useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import type { ManualImage } from '@/data/university-manual/types';
import { cn } from '@/lib/utils';

const VIEWPORT_LABELS: Record<NonNullable<ManualImage['viewport']>, string> = {
  computador: 'No computador',
  celular: 'No celular',
  janela: 'Janela aberta na tela',
};

function manualImageSrc(file: string): string {
  return `/universidade-one/manual/${file}`;
}

export function ManualImageFigure({
  image,
  className,
}: {
  image: ManualImage;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const src = manualImageSrc(image.file);

  return (
    <>
      <figure
        data-manual-image={image.id}
        data-manual-image-file={image.file}
        className={cn(
          'min-w-0 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-xs',
          className,
        )}
      >
        <button
          type="button"
          data-manual-image-button={image.id}
          onClick={() => setOpen(true)}
          aria-label={`Ampliar imagem: ${image.caption}`}
          className="group relative block w-full min-w-0 overflow-hidden bg-[#faf9f6] text-left focus-visible:ring-2 focus-visible:ring-amber-400/70 focus-visible:outline-none"
        >
          <img
            src={src}
            alt={image.alt}
            loading="eager"
            decoding="async"
            className="block h-auto w-full max-w-full transition-transform duration-200 group-hover:scale-[1.01]"
          />
          <span className="pointer-events-none absolute top-2 right-2 inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-zinc-950/85 px-2 py-1 text-[10px] font-bold text-amber-200 opacity-90 shadow-sm backdrop-blur-sm">
            <Maximize2 className="size-3" aria-hidden="true" />
            Ampliar
          </span>
          {image.viewport ? (
            <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center rounded-full border border-zinc-300/80 bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 shadow-2xs">
              {VIEWPORT_LABELS[image.viewport]}
            </span>
          ) : null}
        </button>
        <figcaption className="border-t border-zinc-200/80 bg-white px-3.5 py-3 text-xs leading-5 text-zinc-600">
          <span className="font-semibold text-zinc-900">O que observar: </span>
          {image.caption}
        </figcaption>
      </figure>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          data-manual-lightbox="true"
          data-manual-lightbox-image-id={image.id}
          className="flex h-[min(94dvh,920px)] w-[min(96vw,1320px)] max-w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0"
        >
          <DialogTitle className="sr-only">{image.caption}</DialogTitle>
          <DialogDescription className="sr-only">{image.alt}</DialogDescription>
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-200/80 bg-zinc-950 px-4 py-3 text-zinc-50">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30">
                <Maximize2 className="size-3.5" aria-hidden="true" />
              </span>
              <p className="min-w-0 truncate text-xs font-semibold text-zinc-100 sm:text-sm">
                Imagem ampliada · Manual do Portal ONE
              </p>
            </div>
            <DialogClose asChild>
              <button
                type="button"
                data-manual-lightbox-close="true"
                aria-label="Fechar imagem ampliada"
                title="Fechar (Esc)"
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-zinc-100 transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none"
              >
                <X className="size-4" />
              </button>
            </DialogClose>
          </div>
          <div className="min-h-0 flex-1 overflow-auto bg-[#111113] p-3 sm:p-5">
            <img
              data-manual-lightbox-img="true"
              src={src}
              alt={image.alt}
              loading="eager"
              className="mx-auto block h-auto max-h-none w-auto max-w-full rounded-xl border border-white/10 shadow-2xl"
            />
          </div>
          <div className="shrink-0 border-t border-zinc-200/80 bg-[#faf9f6] px-4 py-3 text-xs leading-5 text-zinc-600 sm:px-5">
            <span className="font-semibold text-zinc-900">O que observar: </span>
            {image.caption}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
