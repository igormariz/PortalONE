import type { ReactNode } from 'react';
import type {
  LogisticsAllocation,
  LogisticsDemand,
  WarehouseCaseType,
} from '@portalone/shared';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  ChevronDown,
  MapPin,
  Package,
  Printer,
  UserRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

export const STUDIO_CATEGORY_COLORS = [
  '#F59E0B',
  '#3B82F6',
  '#10B981',
  '#F43F5E',
  '#06B6D4',
  '#8B5CF6',
  '#EC4899',
  '#64748B',
] as const;

export const CASE_TYPE_LABELS: Record<WarehouseCaseType, string> = {
  INDIVIDUAL: 'Individual',
  MULTIPLO_IGUAL: 'Múltiplo Igual',
  MULTIPLO_MISTO: 'Múltiplo Misto',
};

export function CategoryPill({
  name,
  prefix,
  color,
  className,
}: {
  name: string | null | undefined;
  prefix?: string | null;
  color?: string | null;
  className?: string;
}) {
  if (!name) return null;
  const resolved = color && /^#[0-9A-Fa-f]{6}$/.test(color) ? color : '#F59E0B';

  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-4',
        className,
      )}
      style={{
        backgroundColor: `${resolved}16`,
        borderColor: `${resolved}3D`,
        color: '#27272a',
      }}
    >
      <span
        className="size-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: resolved }}
      />
      <span className="truncate">{name}</span>
      {prefix ? (
        <span className="sv-stencil shrink-0 text-[10px] opacity-65">
          {prefix}
        </span>
      ) : null}
    </span>
  );
}

export function CaseTypePill({
  caseType,
  className,
}: {
  caseType: WarehouseCaseType | null | undefined;
  className?: string;
}) {
  if (!caseType) return null;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border border-zinc-300/80 bg-zinc-100/90 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-700',
        className,
      )}
    >
      {CASE_TYPE_LABELS[caseType]}
    </span>
  );
}

export function AvailabilityBadge({
  available,
  total,
  label = 'disp.',
  className,
}: {
  available: number;
  total?: number;
  label?: string;
  className?: string;
}) {
  const tone =
    available <= 0
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : total !== undefined && available <= Math.max(1, Math.floor(total * 0.25))
        ? 'border-amber-200 bg-amber-50 text-amber-800'
        : 'border-emerald-200 bg-emerald-50 text-emerald-700';

  return (
    <span
      className={cn(
        'sv-stencil inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
        tone,
        className,
      )}
    >
      <span>{available}</span>
      {total !== undefined ? (
        <span className="opacity-65">/ {total}</span>
      ) : null}
      <span className="font-sans text-[10px] font-medium">{label}</span>
    </span>
  );
}

export function StudioPageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <div className="flex items-center gap-2">
          <span className="size-2 shrink-0 rounded-full bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.75)]" />
          <p className="sv-eyebrow truncate">{eyebrow}</p>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
          {title}
        </h1>
        {subtitle ? (
          <p className="max-w-2xl text-sm leading-6 text-zinc-600">
            {subtitle}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}

export function StudioKpiCard({
  label,
  value,
  caption,
  icon,
  tone = 'default',
  spotlight = false,
}: {
  label: string;
  value: number | string;
  caption?: string;
  icon?: ReactNode;
  tone?: 'default' | 'amber' | 'emerald' | 'rose' | 'blue';
  spotlight?: boolean;
}) {
  const toneRing =
    tone === 'amber'
      ? 'sv-warm-amber-glow'
      : tone === 'emerald'
        ? 'border-emerald-200/80 bg-gradient-to-br from-emerald-50/70 via-white to-white'
        : tone === 'rose'
          ? 'border-rose-200/80 bg-gradient-to-br from-rose-50/70 via-white to-white'
          : tone === 'blue'
            ? 'border-sky-200/80 bg-gradient-to-br from-sky-50/70 via-white to-white'
            : 'sv-surface';

  const iconTone =
    tone === 'amber'
      ? 'border-amber-200 bg-amber-100/80 text-amber-700'
      : tone === 'emerald'
        ? 'border-emerald-200 bg-emerald-100/80 text-emerald-700'
        : tone === 'rose'
          ? 'border-rose-200 bg-rose-100/80 text-rose-700'
          : tone === 'blue'
            ? 'border-sky-200 bg-sky-100/80 text-sky-700'
            : 'border-zinc-200 bg-zinc-100 text-zinc-700';

  const valueTone =
    tone === 'amber'
      ? 'text-amber-800'
      : tone === 'emerald'
        ? 'text-emerald-800'
        : tone === 'rose'
          ? 'text-rose-700'
          : tone === 'blue'
            ? 'text-sky-800'
            : 'text-zinc-900';

  return (
    <div
      className={cn(
        'min-w-0 rounded-2xl border p-4 shadow-xs',
        toneRing,
        spotlight && 'sv-spotlight-cone',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          {label}
        </p>
        {icon ? (
          <span
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-xl border',
              iconTone,
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <p
        className={cn(
          'sv-stencil mt-2 text-2xl font-bold leading-none sm:text-3xl',
          valueTone,
        )}
      >
        {value}
      </p>
      {caption ? (
        <p className="mt-2 truncate text-xs text-zinc-500">{caption}</p>
      ) : null}
    </div>
  );
}

export type SlidingTabOption<T extends string> = {
  id: T;
  label: string;
  count?: number;
  icon?: ReactNode;
};

export function StudioSlidingTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel = 'Abas',
  className,
}: {
  tabs: Array<SlidingTabOption<T>>;
  activeTab: T;
  onChange: (tab: T) => void;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-zinc-200/80 bg-[#efede7]/85 p-1.5',
        className,
      )}
    >
      {tabs.map((tab) => {
        const active = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              'inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm',
              active
                ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-900/10'
                : 'text-zinc-600 hover:bg-white/60 hover:text-zinc-900',
            )}
          >
            {tab.icon ? <span className="shrink-0">{tab.icon}</span> : null}
            <span>{tab.label}</span>
            {tab.count !== undefined ? (
              <span
                className={cn(
                  'sv-stencil rounded-full px-2 py-0.5 text-[11px] font-bold',
                  active
                    ? 'bg-amber-500/15 text-amber-800'
                    : 'bg-zinc-200/80 text-zinc-600',
                )}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function StudioAccordion({
  open,
  onToggle,
  header,
  actions,
  children,
  className,
}: {
  open: boolean;
  onToggle: () => void;
  header: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'min-w-0 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-xs transition-colors',
        open && 'border-amber-300/70',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3 sm:px-4">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-h-10 min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <ChevronDown
            className={cn(
              'size-4 shrink-0 text-zinc-500 transition-transform duration-200',
              open && 'rotate-180 text-amber-600',
            )}
          />
          <div className="min-w-0 flex-1">{header}</div>
        </button>
        {actions ? (
          <div className="flex flex-wrap items-center gap-1.5">{actions}</div>
        ) : null}
      </div>
      {open ? (
        <div className="border-t border-zinc-100 bg-[#faf9f6]/80 px-3.5 py-3 sm:px-4">
          {children}
        </div>
      ) : null}
    </div>
  );
}

const PT_MONTHS_SHORT = [
  'JAN',
  'FEV',
  'MAR',
  'ABR',
  'MAI',
  'JUN',
  'JUL',
  'AGO',
  'SET',
  'OUT',
  'NOV',
  'DEZ',
];

export function DateTicketStamp({
  isoDate,
  highlight = false,
}: {
  isoDate: string | null | undefined;
  highlight?: boolean;
}) {
  const parsed = isoDate ? new Date(isoDate) : null;
  const valid = parsed && !Number.isNaN(parsed.getTime());
  const day = valid ? String(parsed.getDate()).padStart(2, '0') : '--';
  const month = valid ? PT_MONTHS_SHORT[parsed.getMonth()] : '---';

  return (
    <div
      className={cn(
        'flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl border text-center',
        highlight
          ? 'border-amber-300 bg-amber-50 text-amber-900'
          : 'border-zinc-200/90 bg-[#faf9f6] text-zinc-900',
      )}
    >
      <span
        className={cn(
          'font-mono text-[10px] font-bold uppercase tracking-widest',
          highlight ? 'text-amber-700' : 'text-zinc-500',
        )}
      >
        {month}
      </span>
      <span className="sv-stencil text-lg font-bold leading-tight">{day}</span>
    </div>
  );
}

export function EventCallSheetHeader({
  backTo,
  backLabel,
  eventCode,
  eventName,
  clientName,
  venueName,
  venueCityUf,
  departureAt,
  eventStartAt,
  eventEndAt,
  returnAt,
  badges,
  actions,
}: {
  backTo: string;
  backLabel: string;
  eventCode: string;
  eventName: string;
  clientName: string;
  venueName: string;
  venueCityUf?: string | null;
  departureAt: string | null;
  eventStartAt: string;
  eventEndAt: string;
  returnAt: string | null;
  badges?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="sv-surface sv-spotlight-cone rounded-3xl p-4 sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm" className="rounded-full">
              <Link to={backTo}>
                <ArrowLeft className="size-4" />
                {backLabel}
              </Link>
            </Button>
            <span className="sv-stencil rounded-full border border-amber-300/70 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900">
              {eventCode}
            </span>
            {badges}
          </div>

          <h1 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
            {eventName}
          </h1>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-600 sm:text-sm">
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <UserRound className="size-4 shrink-0 text-amber-600" />
              <span className="truncate font-medium text-zinc-800">
                {clientName}
              </span>
            </span>
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <MapPin className="size-4 shrink-0 text-amber-600" />
              <span className="truncate">
                {venueName}
                {venueCityUf ? ` · ${venueCityUf}` : ''}
              </span>
            </span>
          </div>
        </div>

        {actions ? (
          <div className="sv-no-print flex flex-wrap items-center gap-2">
            {actions}
          </div>
        ) : null}
      </div>

      <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
          <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            <CalendarClock className="size-3.5 text-amber-600" />
            Saída / Retirada
          </p>
          <p className="sv-stencil mt-1 truncate text-xs font-semibold text-zinc-900 sm:text-sm">
            {departureAt ? formatDateTime(departureAt) : 'Janela pendente'}
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Início do Evento
          </p>
          <p className="sv-stencil mt-1 truncate text-xs font-semibold text-zinc-900 sm:text-sm">
            {formatDateTime(eventStartAt)}
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Fim do Evento
          </p>
          <p className="sv-stencil mt-1 truncate text-xs font-semibold text-zinc-900 sm:text-sm">
            {formatDateTime(eventEndAt)}
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-amber-300/70 bg-amber-50/70 p-3">
          <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-800">
            <CalendarClock className="size-3.5 text-amber-600" />
            Retorno ao Armazém
          </p>
          <p className="sv-stencil mt-1 truncate text-xs font-semibold text-amber-950 sm:text-sm">
            {returnAt ? formatDateTime(returnAt) : 'Janela pendente'}
          </p>
        </div>
      </div>
    </section>
  );
}

export function StudioEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="sv-surface flex flex-col items-center justify-center rounded-3xl px-6 py-12 text-center">
      <div className="flex size-12 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-700">
        {icon ?? <Package className="size-5" />}
      </div>
      <h3 className="mt-3 text-base font-semibold text-zinc-900">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-5 text-zinc-500 sm:text-sm">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function PhysicalWarehouseChip({
  warehouse,
  locationLabel,
  className,
}: {
  warehouse:
    | { name: string; city: string; state: string }
    | null
    | undefined;
  locationLabel?: string | null;
  className?: string;
}) {
  if (!warehouse && !locationLabel) {
    return (
      <span className={cn('text-xs text-zinc-400', className)}>
        Sem armazém vinculado
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex max-w-full flex-wrap items-center gap-1.5 text-xs text-zinc-600',
        className,
      )}
    >
      {warehouse ? (
        <span className="inline-flex max-w-full items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-medium text-zinc-700">
          <Building2 className="size-3 shrink-0 text-amber-600" />
          <span className="truncate">
            {warehouse.name} ({warehouse.city}/{warehouse.state})
          </span>
        </span>
      ) : null}
      {locationLabel ? (
        <span className="truncate text-[11px] text-zinc-500">
          {locationLabel}
        </span>
      ) : null}
    </span>
  );
}

export function RomaneioPackingSheet({
  eventCode,
  eventName,
  clientName,
  venueName,
  venueCityUf,
  departureAt,
  returnAt,
  demands,
  allocations,
}: {
  eventCode: string;
  eventName: string;
  clientName: string;
  venueName: string;
  venueCityUf?: string | null;
  departureAt: string | null;
  returnAt: string | null;
  demands: LogisticsDemand[];
  allocations: LogisticsAllocation[];
}) {
  const activeAllocations = allocations.filter(
    (item) => item.status !== 'CANCELADO',
  );
  const bulkDemands = demands.filter((item) => !item.trackByAsset);

  return (
    <section className="sv-surface sv-print-sheet space-y-5 rounded-3xl p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 pb-4">
        <div className="min-w-0">
          <p className="sv-eyebrow">ROMANEIO DE EXPEDIÇÃO &amp; CONFERÊNCIA</p>
          <h2 className="mt-1 text-lg font-bold text-zinc-900 sm:text-xl">
            {eventCode} — {eventName}
          </h2>
          <p className="mt-0.5 text-xs text-zinc-600">
            Cliente: <strong>{clientName}</strong> · Local: {venueName}
            {venueCityUf ? ` (${venueCityUf})` : ''}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500">
            Saída: {departureAt ? formatDateTime(departureAt) : 'Pendente'} ·
            Retorno: {returnAt ? formatDateTime(returnAt) : 'Pendente'}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="sv-no-print rounded-full"
          onClick={() => window.print()}
        >
          <Printer className="size-4" />
          Imprimir Romaneio
        </Button>
      </div>

      <div className="space-y-2">
        <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-700">
          1. Lista Planejada pela Logística ({demands.length} linha(s))
        </h3>
        {demands.length === 0 ? (
          <p className="text-xs text-zinc-500">Nenhuma demanda planejada.</p>
        ) : (
          <div className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200">
            {demands.map((demand) => {
              const separated = demand.trackByAsset
                ? demand.allocatedCount
                : (demand.bulkCheckout?.checkedOutQuantity ?? 0);
              return (
                <div
                  key={demand.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-zinc-900">
                      {demand.quantity}x{' '}
                      {demand.itemModelName ?? demand.caseModelName}
                    </span>
                    <span className="ml-2 text-zinc-500">
                      {demand.targetType === 'CASE_MODEL'
                        ? '[Case]'
                        : demand.trackByAsset
                          ? '[Equipamento]'
                          : '[Por quantidade]'}
                    </span>
                    {demand.sourceBundleName ? (
                      <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        Kit: {demand.sourceBundleName}
                      </span>
                    ) : null}
                  </div>
                  <span className="sv-stencil font-semibold text-zinc-700">
                    Separado: {separated}/{demand.quantity}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="space-y-2">
        <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-700">
          2. Unidades Físicas &amp; Conteúdo dos Cases ({activeAllocations.length})
        </h3>
        {activeAllocations.length === 0 && bulkDemands.length === 0 ? (
          <p className="text-xs text-zinc-500">
            Nenhuma unidade física separada pelo Armazém até o momento.
          </p>
        ) : (
          <div className="space-y-2">
            {activeAllocations.map((alloc) => (
              <div
                key={alloc.id}
                className="rounded-2xl border border-zinc-200 bg-[#faf9f6] p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="sv-stencil font-bold text-zinc-900">
                      [ ] {alloc.entityCode}
                    </span>
                    <span className="ml-2 font-medium text-zinc-800">
                      {alloc.modelName}
                    </span>
                    {alloc.caseNickname ? (
                      <span className="ml-1.5 text-zinc-500">
                        ({alloc.caseNickname})
                      </span>
                    ) : null}
                  </div>
                  <span className="text-[11px] text-zinc-500">
                    {alloc.warehouse
                      ? `${alloc.warehouse.name} · `
                      : ''}
                    Status: <strong>{alloc.status}</strong>
                  </span>
                </div>

                {alloc.entityType === 'CASE' &&
                (alloc.children.length > 0 ||
                  alloc.caseAccessories.length > 0) ? (
                  <div className="mt-2 grid gap-1 border-t border-zinc-200/80 pt-2 pl-4 text-[11px] text-zinc-600 sm:grid-cols-2">
                    {alloc.children.map((child) => (
                      <div key={child.id} className="truncate">
                        •{' '}
                        <span className="sv-stencil font-semibold text-zinc-800">
                          {child.entityCode}
                        </span>{' '}
                        — {child.modelName}
                      </div>
                    ))}
                    {alloc.caseAccessories.map((acc) => (
                      <div key={acc.itemModelId} className="truncate">
                        •{' '}
                        <span className="sv-stencil font-semibold text-amber-800">
                          {acc.currentQuantity}/{acc.expectedQuantity}x
                        </span>{' '}
                        {acc.itemModelName} (Acessório)
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}

            {bulkDemands.map((demand) => (
              <div
                key={demand.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-[#faf9f6] p-3 text-xs"
              >
                <div>
                  <span className="sv-stencil font-bold text-zinc-900">
                    [ ] QTD
                  </span>
                  <span className="ml-2 font-medium text-zinc-800">
                    {demand.itemModelName}
                  </span>
                </div>
                <span className="sv-stencil text-zinc-700">
                  Saída: {demand.bulkCheckout?.checkedOutQuantity ?? 0}/
                  {demand.quantity} · Retorno:{' '}
                  {demand.bulkCheckout?.checkedInQuantity ?? 0}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-6 border-t border-zinc-200 pt-6 text-xs text-zinc-500 sm:grid-cols-2">
        <div className="border-t border-zinc-300 pt-2">
          Responsável Expedição / Armazém — Data e Assinatura
        </div>
        <div className="border-t border-zinc-300 pt-2">
          Responsável Recebimento / Produção — Data e Assinatura
        </div>
      </div>
    </section>
  );
}
