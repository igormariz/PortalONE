import { useEffect, useRef, useState, type ReactNode } from 'react';
import type {
  LogisticsAvailabilityBreakdownCaseLink,
  LogisticsAvailabilityBreakdownCurrentEvent,
  LogisticsAvailabilityBreakdownEvent,
  LogisticsAvailabilityBreakdownMaintenanceOrder,
  LogisticsAvailabilityBreakdownResponse,
  LogisticsAvailabilityBreakdownSummary,
  LogisticsKitAvailabilityBreakdownComponent,
} from '@portalone/shared';
import {
  AlertTriangle,
  Briefcase,
  CalendarClock,
  Layers,
  Loader2,
  MapPin,
  Package,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AvailabilityBadge } from '@/components/warehouse/studio-primitives';
import { formatDateShort, formatDateTime, getErrorMessage } from '@/lib/format';
import { getLogisticsAvailabilityBreakdown } from '@/lib/resources';
import { cn } from '@/lib/utils';

export type LogisticsAvailabilityTarget = {
  targetType: 'ITEM_MODEL' | 'CASE_MODEL' | 'KIT';
  targetId: string;
  name: string;
};

const CASE_STATUS_LABELS: Record<string, string> = {
  DISPONIVEL: 'Disponível',
  MANUTENCAO: 'Em manutenção',
  AVARIADO: 'Avariado',
  BAIXADO: 'Baixado',
};

const MAINTENANCE_STATUS_LABELS: Record<string, string> = {
  OPEN: 'Aberta',
  IN_PROGRESS: 'Em andamento',
};

const MAINTENANCE_TYPE_LABELS: Record<string, string> = {
  INTERNAL: 'Interna',
  EXTERNAL: 'Externa',
};

function BreakdownSection({
  sectionKey,
  title,
  count,
  icon,
  children,
}: {
  sectionKey: string;
  title: string;
  count?: number;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      data-breakdown-section={sectionKey}
      className="min-w-0 space-y-2 rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-3 sm:p-3.5"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-amber-200/80 bg-amber-50 text-amber-800">
          {icon}
        </span>
        <h3 className="min-w-0 text-sm font-bold break-words text-zinc-900">
          {title}
        </h3>
        {count !== undefined ? (
          <span className="sv-stencil rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-bold text-zinc-600">
            {count}
          </span>
        ) : null}
      </div>
      <div className="min-w-0 space-y-2">{children}</div>
    </section>
  );
}

function CodesLine({ codes }: { codes: string[] }) {
  if (codes.length === 0) return null;
  return (
    <p
      data-breakdown-codes="true"
      className="text-[11px] leading-4 break-words text-zinc-600"
    >
      <span className="font-semibold text-zinc-700">Códigos:</span>{' '}
      {codes.join(', ')}
    </p>
  );
}

function EventBlockCard({
  event,
  onNavigate,
}: {
  event: LogisticsAvailabilityBreakdownEvent;
  onNavigate: () => void;
}) {
  return (
    <article
      data-breakdown-event={event.eventId}
      className="min-w-0 rounded-xl border border-zinc-200/90 bg-white p-3"
    >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="sv-stencil shrink-0 rounded-full border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">
              {event.eventCode}
            </span>
            <p className="min-w-0 text-sm font-semibold break-words text-zinc-900">
              {event.eventName}
            </p>
            <Badge variant="outline" className="text-[10px]">
              {event.lifecycleLabel}
            </Badge>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-zinc-600">
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="size-3.5 shrink-0 text-zinc-400" />
              Evento em {formatDateShort(event.eventDate)}
            </span>
            {event.venueName ? (
              <span className="inline-flex min-w-0 items-center gap-1 break-words">
                <MapPin className="size-3.5 shrink-0 text-zinc-400" />
                {event.venueName}
              </span>
            ) : null}
          </div>
          <p className="text-[11px] leading-4 break-words text-zinc-600">
            Janela: {formatDateTime(event.windowStart)} até{' '}
            {formatDateTime(event.windowEnd)}
          </p>
          <CodesLine codes={event.allocatedItemCodes} />
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <Badge variant="warning" className="text-[11px]">
            {event.quantity} un. reservada(s)
          </Badge>
          <Badge variant="secondary" className="text-[10px]">
            {event.breakdownNote}
          </Badge>
        </div>
      </div>
      <div className="mt-2.5 flex justify-end border-t border-zinc-200/70 pt-2">
        <Button
          asChild
          variant="outline"
          size="sm"
          className="min-h-11 rounded-xl md:min-h-8"
        >
          <Link
            to={`/logistica/eventos/${event.eventId}`}
            onClick={onNavigate}
            data-breakdown-open-event={event.eventId}
          >
            Abrir evento →
          </Link>
        </Button>
      </div>
    </article>
  );
}

function CurrentEventCard({
  event,
}: {
  event: LogisticsAvailabilityBreakdownCurrentEvent;
}) {
  return (
    <article
      data-breakdown-current-event={event.eventId}
      className="min-w-0 rounded-xl border border-amber-200/90 bg-amber-50/40 p-3"
    >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="sv-stencil shrink-0 rounded-full border border-amber-300/80 bg-white px-2 py-0.5 text-[10px] font-bold text-amber-900">
              {event.eventCode}
            </span>
            <p className="min-w-0 text-sm font-semibold break-words text-zinc-900">
              {event.eventName}
            </p>
          </div>
          <p className="text-[11px] leading-4 break-words text-zinc-600">
            Quantidade considerada na reserva deste evento: {event.quantity} un.
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <Badge variant="warning" className="text-[11px]">
            {event.quantity} un.
          </Badge>
          <Badge variant="secondary" className="text-[10px]">
            {event.breakdownNote}
          </Badge>
        </div>
      </div>
    </article>
  );
}

function MaintenanceOrderCard({
  order,
  onNavigate,
}: {
  order: LogisticsAvailabilityBreakdownMaintenanceOrder;
  onNavigate: () => void;
}) {
  return (
    <article
      data-breakdown-maintenance-order={order.orderId}
      className="min-w-0 rounded-xl border border-zinc-200/90 bg-white p-3"
    >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="sv-stencil shrink-0 rounded-full border border-sky-300/80 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-900">
              {order.orderCode}
            </span>
            <Badge variant="outline" className="text-[10px]">
              {MAINTENANCE_STATUS_LABELS[order.status] ?? order.status}
            </Badge>
            <Badge variant="secondary" className="text-[10px]">
              {MAINTENANCE_TYPE_LABELS[order.maintenanceType] ??
                order.maintenanceType}
            </Badge>
          </div>
          {order.externalProviderName ? (
            <p className="text-[11px] leading-4 break-words text-zinc-600">
              Prestador: {order.externalProviderName}
            </p>
          ) : null}
          {order.expectedReturnDate ? (
            <p className="text-[11px] leading-4 text-zinc-600">
              Previsão de retorno: {formatDateShort(order.expectedReturnDate)}
            </p>
          ) : null}
          <CodesLine codes={order.itemCodes} />
        </div>
        <Badge variant="warning" className="shrink-0 text-[11px]">
          {order.quantity} un. em manutenção
        </Badge>
      </div>
      <div className="mt-2.5 flex justify-end border-t border-zinc-200/70 pt-2">
        <Button
          asChild
          variant="outline"
          size="sm"
          className="min-h-11 rounded-xl md:min-h-8"
        >
          <Link
            to={`/manutencao/${order.orderId}`}
            onClick={onNavigate}
            data-breakdown-open-maintenance={order.orderId}
          >
            Abrir O.S. →
          </Link>
        </Button>
      </div>
    </article>
  );
}

function CaseLinkCard({
  caseLink,
  onNavigate,
}: {
  caseLink: LogisticsAvailabilityBreakdownCaseLink;
  onNavigate: () => void;
}) {
  return (
    <article
      data-breakdown-case-link={caseLink.caseId}
      className="min-w-0 rounded-xl border border-zinc-200/90 bg-white p-3"
    >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="sv-stencil shrink-0 rounded-full border border-violet-300/80 bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-900">
              {caseLink.caseCode}
            </span>
            <p className="min-w-0 text-sm font-semibold break-words text-zinc-900">
              {caseLink.caseName}
            </p>
            <Badge variant="outline" className="text-[10px]">
              {CASE_STATUS_LABELS[caseLink.caseStatus] ?? caseLink.caseStatus}
            </Badge>
          </div>
          <CodesLine codes={caseLink.assetCodes} />
        </div>
        <Badge variant="secondary" className="shrink-0 text-[11px]">
          {caseLink.quantity} un. no Case
        </Badge>
      </div>
      {caseLink.caseModelId ? (
        <div className="mt-2.5 flex justify-end border-t border-zinc-200/70 pt-2">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="min-h-11 rounded-xl md:min-h-8"
          >
            <Link
              to={`/armazem/cases/${caseLink.caseModelId}`}
              onClick={onNavigate}
              data-breakdown-open-case={caseLink.caseId}
            >
              Abrir Case →
            </Link>
          </Button>
        </div>
      ) : null}
    </article>
  );
}

function SummaryBand({
  summary,
}: {
  summary: LogisticsAvailabilityBreakdownSummary;
}) {
  const cells = [
    {
      key: 'available',
      label: 'Disponível agora',
      value: `${summary.availableQuantity} de ${summary.totalStandaloneQuantity}`,
      emphasized: true,
    },
    {
      key: 'physical',
      label: 'Total físico',
      value: `${summary.totalPhysicalQuantity} un.`,
    },
    {
      key: 'standalone',
      label: 'Avulsos (fora de Cases)',
      value: `${summary.totalStandaloneQuantity} un.`,
    },
    {
      key: 'other-events',
      label: 'Em outros eventos',
      value: `${summary.reservedOtherEventsQuantity} un.`,
    },
    {
      key: 'current-event',
      label: 'Neste evento',
      value: `${summary.reservedCurrentEventQuantity} un.`,
    },
    {
      key: 'maintenance',
      label: 'Em manutenção',
      value: `${summary.inMaintenanceQuantity} un.`,
    },
    {
      key: 'cases',
      label: 'Em Cases',
      value: `${summary.inCasesQuantity} un.`,
    },
  ];

  return (
    <div
      data-breakdown-summary="true"
      className="min-w-0 rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/70 via-white to-white p-3"
    >
      <dl className="grid min-w-0 grid-cols-2 gap-2 min-[480px]:grid-cols-3 lg:grid-cols-4">
        {cells.map((cell) => (
          <div
            key={cell.key}
            data-breakdown-stat={cell.key}
            className={cn(
              'min-w-0 rounded-xl border border-zinc-200/80 bg-white/90 px-2.5 py-2',
              cell.emphasized &&
                'border-amber-300/80 bg-amber-50/80 shadow-xs',
            )}
          >
            <dt className="text-[10px] leading-3 font-medium break-words text-zinc-500">
              {cell.label}
            </dt>
            <dd
              className={cn(
                'sv-stencil mt-1 text-sm font-bold break-words text-zinc-900',
                cell.emphasized && 'text-amber-900',
              )}
            >
              {cell.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function BreakdownSections({
  summary,
  otherEvents,
  currentEvent,
  maintenanceOrders,
  caseLinks,
  onNavigate,
}: {
  summary: LogisticsAvailabilityBreakdownSummary;
  otherEvents: LogisticsAvailabilityBreakdownEvent[];
  currentEvent: LogisticsAvailabilityBreakdownCurrentEvent | null;
  maintenanceOrders: LogisticsAvailabilityBreakdownMaintenanceOrder[];
  caseLinks: LogisticsAvailabilityBreakdownCaseLink[];
  onNavigate: () => void;
}) {
  const hasAnySection =
    otherEvents.length > 0 ||
    currentEvent !== null ||
    maintenanceOrders.length > 0 ||
    caseLinks.length > 0;

  if (!hasAnySection) {
    return (
      <div
        data-breakdown-empty="true"
        className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-4 text-xs leading-5 text-zinc-600"
      >
        {summary.totalPhysicalQuantity === 0 &&
        summary.totalStandaloneQuantity === 0
          ? 'Não há unidades físicas cadastradas para este item no período. Por isso o saldo aparece como 0 / 0 dispensáveis.'
          : 'Nenhuma unidade está reservada por outros eventos, neste evento, em manutenção ou vinculada a Cases. A redução do saldo vem do status operacional das unidades no Armazém.'}
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-3">
      {otherEvents.length > 0 ? (
        <BreakdownSection
          sectionKey="other-events"
          title="Em outros eventos"
          count={otherEvents.length}
          icon={<CalendarClock className="size-3.5" />}
        >
          {otherEvents.map((event) => (
            <EventBlockCard
              key={event.eventId}
              event={event}
              onNavigate={onNavigate}
            />
          ))}
        </BreakdownSection>
      ) : null}

      {currentEvent ? (
        <BreakdownSection
          sectionKey="current-event"
          title="Neste evento"
          icon={<Layers className="size-3.5" />}
        >
          <CurrentEventCard event={currentEvent} />
        </BreakdownSection>
      ) : null}

      {maintenanceOrders.length > 0 ? (
        <BreakdownSection
          sectionKey="maintenance"
          title="Em manutenção / O.S."
          count={maintenanceOrders.length}
          icon={<Wrench className="size-3.5" />}
        >
          {maintenanceOrders.map((order) => (
            <MaintenanceOrderCard
              key={order.orderId}
              order={order}
              onNavigate={onNavigate}
            />
          ))}
        </BreakdownSection>
      ) : null}

      {caseLinks.length > 0 ? (
        <BreakdownSection
          sectionKey="case-links"
          title="Cases vinculados"
          count={caseLinks.length}
          icon={<Briefcase className="size-3.5" />}
        >
          {caseLinks.map((caseLink) => (
            <CaseLinkCard
              key={caseLink.caseId}
              caseLink={caseLink}
              onNavigate={onNavigate}
            />
          ))}
        </BreakdownSection>
      ) : null}
    </div>
  );
}

function KitComponentCard({
  component,
  onNavigate,
}: {
  component: LogisticsKitAvailabilityBreakdownComponent;
  onNavigate: () => void;
}) {
  return (
    <article
      data-breakdown-kit-component={component.targetId}
      className="min-w-0 space-y-3 rounded-2xl border border-zinc-200/90 bg-white p-3 sm:p-4"
    >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-[#faf9f6] text-zinc-600">
              {component.targetType === 'CASE_MODEL' ? (
                <Briefcase className="size-4" />
              ) : (
                <Package className="size-4" />
              )}
            </span>
            <h3 className="min-w-0 text-sm font-bold break-words text-zinc-900">
              {component.name}
            </h3>
            {component.bulkCode ? (
              <span className="sv-stencil shrink-0 rounded-full border border-zinc-200 bg-[#faf9f6] px-2 py-0.5 text-[10px] font-bold text-zinc-700">
                {component.bulkCode}
              </span>
            ) : null}
          </div>
          <p className="text-[11px] leading-4 break-words text-zinc-600">
            Cada Kit exige {component.requiredPerKit} un. deste componente ·
            máximo de {component.maxKitsFromComponent} Kit(s) por este
            componente.
          </p>
        </div>
        <AvailabilityBadge
          available={component.summary.availableQuantity}
          total={component.summary.totalStandaloneQuantity}
        />
      </div>
      <SummaryBand summary={component.summary} />
      <BreakdownSections
        summary={component.summary}
        otherEvents={component.otherEvents}
        currentEvent={component.currentEvent}
        maintenanceOrders={component.maintenanceOrders}
        caseLinks={component.caseLinks}
        onNavigate={onNavigate}
      />
    </article>
  );
}

export function LogisticsAvailabilityDialog({
  open,
  onOpenChange,
  eventId,
  target,
  refreshKey,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  target: LogisticsAvailabilityTarget | null;
  refreshKey: number;
}) {
  const [data, setData] =
    useState<LogisticsAvailabilityBreakdownResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const loadedKeyRef = useRef<string | null>(null);
  const targetKey = target
    ? `${eventId}:${target.targetType}:${target.targetId}`
    : '';

  useEffect(() => {
    if (!open || !target || !eventId) return;
    let cancelled = false;
    const isNewTarget = loadedKeyRef.current !== targetKey;
    if (isNewTarget) {
      setLoading(true);
      setError(null);
      setData(null);
    } else {
      setRefreshing(true);
    }
    void getLogisticsAvailabilityBreakdown(eventId, {
      targetType: target.targetType,
      targetId: target.targetId,
    })
      .then((response) => {
        if (cancelled) return;
        setData(response);
        setError(null);
        loadedKeyRef.current = targetKey;
      })
      .catch((caught) => {
        if (cancelled) return;
        setError(getErrorMessage(caught));
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
        setRefreshing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    open,
    eventId,
    target?.targetType,
    target?.targetId,
    targetKey,
    refreshKey,
    reloadTick,
  ]);

  const handleNavigate = () => {
    onOpenChange(false);
  };

  const singleData = data && 'item' in data ? data : null;
  const kitData = data && 'kitId' in data ? data : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-3xl"
        data-logistics-availability-dialog="true"
        data-breakdown-target-type={target?.targetType ?? ''}
      >
        <DialogHeader>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <p className="sv-eyebrow">ONDE ESTÃO AS UNIDADES</p>
            {refreshing ? (
              <span
                data-breakdown-refreshing="true"
                className="inline-flex items-center gap-1 text-[10px] text-amber-800"
              >
                <Loader2 className="size-3 animate-spin" />
                Atualizando
              </span>
            ) : null}
          </div>
          <DialogTitle>Onde estão os equipamentos</DialogTitle>
          <DialogDescription className="break-words">
            {target?.name
              ? `Disponibilidade detalhada para ${target.name}.`
              : 'Disponibilidade detalhada no período logístico do evento.'}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="sv-subtle-scroll space-y-4">
          {loading && !data ? (
            <div className="flex items-center justify-center py-10 text-xs text-zinc-500">
              <Loader2 className="mr-2 size-4 animate-spin text-amber-600" />
              Carregando onde estão as unidades...
            </div>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <p className="min-w-0 flex-1 break-words">{error}</p>
              </div>
              {!data ? (
                <div className="mt-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11 rounded-xl md:min-h-8"
                    onClick={() => setReloadTick((current) => current + 1)}
                  >
                    <RefreshCw className="size-3.5" />
                    Tentar novamente
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          {singleData ? (
            <div className="min-w-0 space-y-3">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2 rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-3 sm:p-3.5">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <p className="min-w-0 text-base font-bold break-words text-zinc-900">
                      {singleData.item.name}
                    </p>
                    <Badge variant="outline" className="text-[10px]">
                      {singleData.item.targetType === 'CASE_MODEL'
                        ? 'Case'
                        : singleData.item.trackByAsset
                          ? 'Código individual'
                          : 'Por quantidade'}
                    </Badge>
                  </div>
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-zinc-600">
                    {singleData.item.categoryName ? (
                      <span>{singleData.item.categoryName}</span>
                    ) : null}
                    {singleData.item.unitName ? (
                      <span>{singleData.item.unitName}</span>
                    ) : null}
                    {singleData.item.bulkCode ? (
                      <span className="sv-stencil">
                        Código único: {singleData.item.bulkCode}
                      </span>
                    ) : null}
                  </div>
                </div>
                <AvailabilityBadge
                  available={singleData.summary.availableQuantity}
                  total={singleData.summary.totalStandaloneQuantity}
                />
              </div>

              <div className="flex min-w-0 items-start gap-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] px-3 py-2 text-[11px] leading-4 text-zinc-600">
                <CalendarClock className="mt-0.5 size-3.5 shrink-0 text-amber-700" />
                <span className="min-w-0 break-words">
                  Período logístico do evento:{' '}
                  {formatDateTime(singleData.eventWindow.start)} até{' '}
                  {formatDateTime(singleData.eventWindow.end)}
                </span>
              </div>

              <SummaryBand summary={singleData.summary} />

              <BreakdownSections
                summary={singleData.summary}
                otherEvents={singleData.otherEvents}
                currentEvent={singleData.currentEvent}
                maintenanceOrders={singleData.maintenanceOrders}
                caseLinks={singleData.caseLinks}
                onNavigate={handleNavigate}
              />
            </div>
          ) : null}

          {kitData ? (
            <div className="min-w-0 space-y-3">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2 rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-3 sm:p-3.5">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <p className="min-w-0 text-base font-bold break-words text-zinc-900">
                      {kitData.kitName}
                    </p>
                    <Badge variant="outline" className="gap-1 text-[10px]">
                      <Layers className="size-3" />
                      Kit de equipamentos
                    </Badge>
                  </div>
                  {kitData.unitName ? (
                    <p className="text-[11px] text-zinc-600">
                      {kitData.unitName}
                    </p>
                  ) : null}
                  <p className="text-[11px] leading-4 break-words text-zinc-600">
                    {kitData.components.length} componente(s) com alguma
                    indisponibilidade no período.
                  </p>
                </div>
                <div className="shrink-0 rounded-xl border border-amber-300/80 bg-amber-50/80 px-3 py-2 text-right">
                  <p className="text-[10px] font-medium text-amber-800">
                    Kits disponíveis agora
                  </p>
                  <p className="sv-stencil mt-0.5 text-lg leading-none font-bold text-amber-950">
                    {kitData.maxAvailableKits}
                  </p>
                </div>
              </div>

              <div className="flex min-w-0 items-start gap-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] px-3 py-2 text-[11px] leading-4 text-zinc-600">
                <CalendarClock className="mt-0.5 size-3.5 shrink-0 text-amber-700" />
                <span className="min-w-0 break-words">
                  Período logístico do evento:{' '}
                  {formatDateTime(kitData.eventWindow.start)} até{' '}
                  {formatDateTime(kitData.eventWindow.end)}
                </span>
              </div>

              {kitData.components.length > 0 ? (
                kitData.components.map((component) => (
                  <KitComponentCard
                    key={`${component.targetType}:${component.targetId}`}
                    component={component}
                    onNavigate={handleNavigate}
                  />
                ))
              ) : (
                <div
                  data-breakdown-empty="true"
                  className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-4 text-xs leading-5 text-zinc-600"
                >
                  Nenhum componente do Kit está indisponível no período.
                </div>
              )}
            </div>
          ) : null}
        </DialogBody>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 rounded-xl sm:min-h-9"
            onClick={() => onOpenChange(false)}
          >
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
