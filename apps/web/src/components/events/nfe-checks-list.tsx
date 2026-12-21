import type { NfeCheckResult, NfeChecks } from '@portalone/shared';
import { CheckCircle2, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

const CHECK_ORDER: Array<{ key: keyof NfeChecks; label: string }> = [
  { key: 'issuerName', label: 'Nome do Emissor' },
  { key: 'issuerCnpj', label: 'CNPJ do Emissor' },
  { key: 'takerCnpj', label: 'CNPJ do Tomador' },
  { key: 'totalValue', label: 'Valor Total' },
];

function CheckRow({
  checkKey,
  label,
  result,
  compact,
}: {
  checkKey: keyof NfeChecks;
  label: string;
  result: NfeCheckResult;
  compact: boolean;
}) {
  return (
    <div
      data-nfe-check={checkKey}
      data-passed={result.passed ? 'true' : 'false'}
      className={cn(
        'flex min-w-0 items-start gap-2 rounded-xl border px-2.5 py-2',
        result.passed
          ? 'border-emerald-200/85 bg-emerald-50/70'
          : 'border-rose-200/85 bg-rose-50/75',
        compact ? 'text-[11px]' : 'text-xs',
      )}
    >
      {result.passed ? (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
      ) : (
        <XCircle className="mt-0.5 size-4 shrink-0 text-rose-600" />
      )}
      <div className="min-w-0 flex-1 space-y-0.5">
        <p
          className={cn(
            'font-semibold',
            result.passed ? 'text-emerald-900' : 'text-rose-900',
          )}
        >
          {label}: {result.passed ? 'Conferiu' : 'Divergente'}
        </p>
        <p
          className={cn(
            'break-words',
            result.passed ? 'text-emerald-800/85' : 'text-rose-800',
          )}
        >
          {result.message}
        </p>
      </div>
    </div>
  );
}

export function NfeChecksList({
  checks,
  compact = false,
}: {
  checks: NfeChecks;
  compact?: boolean;
}) {
  return (
    <div
      data-nfe-checks="true"
      className={cn('grid min-w-0 gap-2', compact ? 'md:grid-cols-2' : 'sm:grid-cols-2')}
    >
      {CHECK_ORDER.map((item) => (
        <CheckRow
          key={item.key}
          checkKey={item.key}
          label={item.label}
          result={checks[item.key]}
          compact={compact}
        />
      ))}
    </div>
  );
}
