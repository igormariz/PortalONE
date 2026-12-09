import { Loader2 } from 'lucide-react';

export function FullPageLoader({ label = 'Carregando...' }: { label?: string }) {
  return (
    <div className="flex min-h-svh items-center justify-center bg-[#f6f5f1]">
      <div className="sv-surface flex items-center gap-3 rounded-2xl px-5 py-3.5 text-sm font-medium text-zinc-600">
        <Loader2 className="size-5 animate-spin text-amber-600" />
        {label}
      </div>
    </div>
  );
}
