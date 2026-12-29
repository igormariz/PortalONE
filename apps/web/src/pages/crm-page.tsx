import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import type {
  CrmBoardCard,
  CrmBoardQuery,
  CrmBoardResponse,
  CrmBoardStageColumn,
  CrmLead,
  CrmOptionsResponse,
  CrmStage,
  PersonCategory,
  VenueType,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarCheck,
  CalendarClock,
  ClipboardList,
  FileSignature,
  Kanban,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  UserRound,
} from 'lucide-react';
import { Navigate, Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { useCanDeleteRecords, usePermission } from '@/auth/use-permission';
import {
  CONTRACT_STATUS_LABELS,
  contractStatusVariant,
} from '@/components/contracts/contract-status-badge';
import { LeadDetailModal } from '@/components/crm/lead-detail-modal';
import {
  EventLifecycleBadge,
  EventOperationalTags,
} from '@/components/events/event-lifecycle-badge';
import { NewLeadDialog } from '@/components/crm/new-lead-dialog';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { Input } from '@/components/ui/input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Switch } from '@/components/ui/switch';
import { StudioEmptyState } from '@/components/ui/studio-primitives';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import {
  formatCurrencyCents,
  formatDateShort,
  getErrorMessage,
  initials,
  sortByPtBrName,
} from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  deleteCrmLead,
  getCrmOptions,
  listCrmBoard,
  listPersonCategories,
  listVenueTypes,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 10;
const PAN_THRESHOLD = 6;
const PAN_CLICK_BLOCK_MS = 220;

function FilterToggle({
  label,
  checked,
  onCheckedChange,
  icon,
  highlighted = false,
  ariaLabel,
}: {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  icon?: ReactNode;
  highlighted?: boolean;
  ariaLabel: string;
}) {
  return (
    <div
      className={cn(
        'flex min-h-11 items-center justify-between gap-2 rounded-xl border bg-white px-3.5 transition-colors md:min-h-9',
        highlighted && checked
          ? 'border-amber-300 bg-amber-50/80 shadow-sm'
          : 'border-zinc-200/90',
      )}
    >
      <span
        className={cn(
          'flex min-w-0 items-center gap-1.5 text-sm font-medium',
          highlighted && checked ? 'text-amber-900' : 'text-zinc-600',
        )}
      >
        {icon}
        <span className="truncate">{label}</span>
      </span>
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        aria-label={ariaLabel}
      />
    </div>
  );
}

function TaskBadge({ card }: { card: CrmBoardCard }) {
  if (card.isLost) {
    return <Badge variant="destructive">Lead perdido</Badge>;
  }

  if (card.taskStatus === 'OVERDUE') {
    return (
      <Badge variant="destructive" className="gap-1">
        <AlertTriangle className="size-3" />
        Tarefa atrasada
      </Badge>
    );
  }

  if (card.taskStatus === 'PENDING') {
    return (
      <Badge variant="warning" className="gap-1">
        <CalendarClock className="size-3" />
        Prazo até {formatDateShort(card.taskDueAt)}
      </Badge>
    );
  }

  if (card.taskStatus === 'COMPLETED') {
    return (
      <Badge variant="success" className="gap-1">
        <ClipboardList className="size-3" />
        Etapa concluída — pronto para avançar
      </Badge>
    );
  }

  return (
    <Badge variant="success" className="gap-1">
      <ClipboardList className="size-3" />
      Pronto para avançar
    </Badge>
  );
}

function WonContractBadge({ card }: { card: CrmBoardCard }) {
  const contract = card.activeContract;

  if (!contract) {
    return <Badge variant="warning">Aguardando contrato</Badge>;
  }

  if (contract.status === 'ASSINADO') {
    return <Badge variant="success">Contrato assinado</Badge>;
  }

  if (
    contract.status === 'AGUARDANDO_APROVACAO' ||
    contract.status === 'APROVADO_AGUARDANDO_ASSINATURA'
  ) {
    return <Badge variant="success">Contrato pronto</Badge>;
  }

  return <Badge variant="secondary">Contrato em elaboração</Badge>;
}

function LeadCard({
  card,
  onOpen,
  onDelete,
  canDelete,
}: {
  card: CrmBoardCard;
  onOpen: () => void;
  onDelete: () => void;
  canDelete: boolean;
}) {
  const canOpenEvents =
    usePermission('events:read') || usePermission('events:manage');

  return (
    <article
      className="sv-surface sv-surface-interactive cursor-pointer rounded-2xl p-4"
      onClick={onOpen}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="sv-stencil shrink-0 rounded-full border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-950">
              {card.leadCode}
            </span>
            <p className="line-clamp-2 min-w-0 text-sm font-bold text-zinc-900">
              {card.eventName}
            </p>
          </div>
          <p className="mt-1 flex items-start gap-1.5 text-xs text-muted-foreground">
            <UserRound className="mt-0.5 size-3.5 shrink-0" />
            {card.client?.displayName ? (
              <span className="line-clamp-2">{card.client.displayName}</span>
            ) : card.tempClientName ? (
              <span className="line-clamp-2">
                {card.tempClientName}{' '}
                <span className="text-[10px] text-amber-700">(cadastro pendente)</span>
              </span>
            ) : card.clientPendingViaAgency ? (
              <Badge variant="warning">Via Assessoria — Cliente pendente</Badge>
            ) : (
              <span>Cliente não vinculado</span>
            )}
          </p>
          {card.agency ? (
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              Assessoria: {card.agency.displayName}
            </p>
          ) : null}
        </div>
        {card.isLost ? (
          <Badge variant="destructive">Perdido</Badge>
        ) : card.wonAt ? (
          <WonContractBadge card={card} />
        ) : null}
      </div>

      {!card.isLost ? (
        <div
          data-crm-card-lifecycle="true"
          className="mt-2 flex min-w-0 flex-wrap items-center gap-1"
        >
          <EventLifecycleBadge
            lifecycleStatus={card.lifecycleStatus}
            lifecycleLabel={card.lifecycleLabel}
            lifecycleTone={card.lifecycleTone}
            compact
          />
          <EventOperationalTags tags={card.tags} compact />
        </div>
      ) : null}

      {!card.owner ? (
        <Badge variant="warning" className="mt-2">
          Sem produtor
        </Badge>
      ) : null}

      {card.collaborators.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {card.collaborators.map((collaborator) => (
            <Badge key={collaborator.id} variant="outline" className="gap-1">
              <span className="flex size-4 items-center justify-center rounded-full bg-primary text-[8px] font-semibold text-primary-foreground">
                {initials(collaborator.name)}
              </span>
              <span className="max-w-24 truncate">{collaborator.name}</span>
            </Badge>
          ))}
        </div>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {card.expectedEventAt ? (
          <Badge variant="outline" className="gap-1">
            <CalendarClock className="size-3" />
            {formatDateShort(card.expectedEventAt)}
          </Badge>
        ) : (
          <Badge variant="muted">Data não definida</Badge>
        )}
        {card.latestBudgetAmountCents !== null ? (
          <Badge variant="secondary">
            {formatCurrencyCents(card.latestBudgetAmountCents)}
          </Badge>
        ) : null}
        {card.pendingChecklistItems > 0 ? (
          <Badge variant="warning">
            {card.pendingChecklistItems} pendência(s)
          </Badge>
        ) : (
          <Badge variant="success">Contrato pronto</Badge>
        )}
        {card.activeContract ? (
          <Badge
            variant={contractStatusVariant(card.activeContract.status)}
            className="max-w-full gap-1"
          >
            <FileSignature className="size-3 shrink-0" />
            <span className="truncate">
              {card.activeContract.contractNumber} ·{' '}
              {CONTRACT_STATUS_LABELS[card.activeContract.status]}
              {card.activeContract.currentVersionNumber
                ? ` · v${card.activeContract.currentVersionNumber}`
                : ''}
              {card.activeContract.hasOpenDraft ? ' · rascunho' : ''}
            </span>
          </Badge>
        ) : null}
        {card.linkedEvent ? (
          canOpenEvents ? (
            <Link
              to={`/eventos/${card.linkedEvent.id}`}
              onClick={(event) => event.stopPropagation()}
              className="inline-flex min-h-7 items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
            >
              <CalendarCheck className="size-3" />
              {card.linkedEvent.eventCode}
            </Link>
          ) : (
            <Badge variant="outline" className="gap-1">
              <CalendarCheck className="size-3" />
              {card.linkedEvent.eventCode}
            </Badge>
          )
        ) : null}
      </div>

      <div className="mt-3">
        <TaskBadge card={card} />
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
        <span className="truncate text-[11px] text-muted-foreground">
          {card.owner?.name ?? 'Sem produtor'}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {canDelete ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              data-delete-record-button="true"
              onClick={(event) => {
                event.stopPropagation();
                onDelete();
              }}
              aria-label={`Excluir lead ${card.eventName}`}
              title="Excluir lead"
              className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="size-4" />
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={(event) => {
              event.stopPropagation();
              onOpen();
            }}
            aria-label={`Abrir lead ${card.eventName}`}
          >
            Abrir
            <ArrowRight className="size-4" />
          </Button>
        </div>
      </div>
    </article>
  );
}

function StageColumnHeader({
  stage,
  column,
}: {
  stage: CrmStage;
  column: CrmBoardStageColumn | undefined;
}) {
  const totalCount = column?.totalCount ?? 0;
  const loadedCount = column?.items.length ?? 0;
  const totalValue = column?.totalValue ?? 0;

  return (
    <div className="shrink-0 rounded-t-3xl border-b border-zinc-200/80 bg-white p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="size-2.5 shrink-0 rounded-full ring-2 ring-zinc-900/5"
            style={{ backgroundColor: stage.color }}
          />
          <p className="truncate text-sm font-bold text-zinc-900">{stage.name}</p>
          <span className="sv-stencil shrink-0 rounded-full bg-[#efede7] px-2 py-0.5 text-[11px] font-bold text-zinc-700">
            {loadedCount < totalCount ? `${loadedCount} / ${totalCount}` : totalCount}
          </span>
        </div>
      </div>
      <p className="sv-stencil mt-1.5 text-[11px] font-semibold text-zinc-500">
        {totalValue > 0 ? formatCurrencyCents(totalValue) : 'Sem valor'}
      </p>
    </div>
  );
}

function KanbanColumn({
  stage,
  column,
  canDelete,
  loadingMore,
  onOpen,
  onDelete,
  onLoadMore,
}: {
  stage: CrmStage;
  column: CrmBoardStageColumn | undefined;
  canDelete: boolean;
  loadingMore: boolean;
  onOpen: (leadId: string) => void;
  onDelete: (card: CrmBoardCard) => void;
  onLoadMore: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const onLoadMoreRef = useRef(onLoadMore);
  const items = column?.items ?? [];
  const hasMore = Boolean(column?.hasMore);

  useEffect(() => {
    onLoadMoreRef.current = onLoadMore;
  }, [onLoadMore]);

  useEffect(() => {
    if (!hasMore) return;
    const root = scrollRef.current;
    const sentinel = sentinelRef.current;

    if (!root || !sentinel || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onLoadMoreRef.current();
        }
      },
      { root, rootMargin: '120px', threshold: 0 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, items.length]);

  function handleScroll() {
    const root = scrollRef.current;
    if (!root || !hasMore || loadingMore) return;

    if (root.scrollHeight - root.scrollTop - root.clientHeight < 160) {
      onLoadMoreRef.current();
    }
  }

  return (
    <div
      className="flex max-h-[calc(100dvh-19rem)] min-h-[24rem] w-[326px] min-w-[326px] flex-col overflow-hidden rounded-3xl border border-zinc-200/80 bg-[#efede7]/65 shadow-xs"
      data-kanban-column={stage.id}
    >
      <StageColumnHeader stage={stage} column={column} />
      <div
        ref={scrollRef}
        data-kanban-column-scroll={stage.id}
        onScroll={handleScroll}
        className="min-h-32 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3"
      >
        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300/80 bg-white/50 p-6 text-center text-xs text-zinc-500">
            Nenhum lead nesta etapa.
          </div>
        ) : (
          items.map((card) => (
            <LeadCard
              key={card.id}
              card={card}
              canDelete={canDelete}
              onOpen={() => onOpen(card.id)}
              onDelete={() => onDelete(card)}
            />
          ))
        )}
        {hasMore ? (
          <div ref={sentinelRef} className="h-1 w-full" aria-hidden="true" />
        ) : null}
        {loadingMore ? (
          <p className="flex items-center justify-center gap-2 py-2 text-[11px] font-medium text-zinc-500">
            <Loader2 className="size-3.5 animate-spin text-amber-600" />
            Carregando mais leads...
          </p>
        ) : null}
      </div>
    </div>
  );
}

function MobileStageColumn({
  stage,
  column,
  canDelete,
  loadingMore,
  onOpen,
  onDelete,
  onLoadMore,
}: {
  stage: CrmStage;
  column: CrmBoardStageColumn | undefined;
  canDelete: boolean;
  loadingMore: boolean;
  onOpen: (leadId: string) => void;
  onDelete: (card: CrmBoardCard) => void;
  onLoadMore: () => void;
}) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const onLoadMoreRef = useRef(onLoadMore);
  const items = column?.items ?? [];
  const hasMore = Boolean(column?.hasMore);
  const totalCount = column?.totalCount ?? 0;
  const totalValue = column?.totalValue ?? 0;

  useEffect(() => {
    onLoadMoreRef.current = onLoadMore;
  }, [onLoadMore]);

  useEffect(() => {
    if (!hasMore) return;
    const sentinel = sentinelRef.current;

    if (!sentinel) return;

    if (typeof IntersectionObserver === 'undefined') {
      return;
    }

    const scrollParent = sentinel.closest('main');
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onLoadMoreRef.current();
        }
      },
      { root: scrollParent, rootMargin: '160px', threshold: 0 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, items.length]);

  useEffect(() => {
    if (!hasMore) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const scrollTarget = sentinel.closest('main') ?? window;

    function handleWindowScroll() {
      if (loadingMore) return;
      const sentinelElement = sentinelRef.current;
      if (!sentinelElement) return;
      const rect = sentinelElement.getBoundingClientRect();
      if (rect.top <= window.innerHeight + 160) {
        onLoadMoreRef.current();
      }
    }

    scrollTarget.addEventListener('scroll', handleWindowScroll, { passive: true });
    return () => scrollTarget.removeEventListener('scroll', handleWindowScroll);
  }, [hasMore, loadingMore]);

  return (
    <div className="space-y-3" data-mobile-stage-column={stage.id}>
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="min-w-0">
          <p className="text-sm font-bold text-zinc-900">{stage.name}</p>
          <p className="sv-stencil text-[11px] font-semibold text-zinc-500">
            {items.length < totalCount ? `${items.length} / ${totalCount}` : totalCount}{' '}
            lead{totalCount === 1 ? '' : 's'}
          </p>
        </div>
        <span className="sv-stencil shrink-0 text-xs font-semibold text-zinc-500">
          {formatCurrencyCents(totalValue)}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-[#faf9f6] p-8 text-center text-sm text-zinc-500">
          Nenhum lead nesta etapa.
        </div>
      ) : (
        items.map((card) => (
          <LeadCard
            key={card.id}
            card={card}
            canDelete={canDelete}
            onOpen={() => onOpen(card.id)}
            onDelete={() => onDelete(card)}
          />
        ))
      )}

      {hasMore ? (
        <div ref={sentinelRef} className="h-2 w-full" aria-hidden="true" />
      ) : null}
      {loadingMore ? (
        <p className="flex items-center justify-center gap-2 py-2 text-xs font-medium text-zinc-500">
          <Loader2 className="size-4 animate-spin text-amber-600" />
          Carregando mais leads...
        </p>
      ) : null}
    </div>
  );
}

export function CrmPage() {
  const { hasPermission } = useAuth();
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');

  if (requestedTab === 'contratos' || requestedTab === 'modelos') {
    return (
      <Navigate
        to={`/adm-financeiro?tab=${requestedTab}`}
        replace
      />
    );
  }

  const canAccessCrm = ['crm:read', 'crm:manage', 'crm:view_all'].some(
    (permission) => hasPermission(permission),
  );

  if (!canAccessCrm) {
    const canAccessTemplates = [
      'contracts:read',
      'contracts:manage',
      'contracts:view_all',
      'settings:read',
      'settings:manage',
    ].some((permission) => hasPermission(permission));

    return (
      <Navigate
        to={`/adm-financeiro?tab=${canAccessTemplates ? 'modelos' : 'contratos'}`}
        replace
      />
    );
  }

  return <CrmWorkspacePage />;
}

function CrmWorkspacePage() {
  const { user, hasPermission } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const canManage = usePermission('crm:manage');
  const canViewAll = usePermission('crm:view_all');
  const canAccessEvents =
    hasPermission('events:read') || hasPermission('events:manage');
  const canReadPersonCategories =
    hasPermission('settings:read') || hasPermission('people:read');
  const canReadVenueTypes =
    hasPermission('settings:read') || hasPermission('venues:read');
  const canDeleteRecords = useCanDeleteRecords();
  const leadIdParam = searchParams.get('leadId');
  const [leadToDelete, setLeadToDelete] = useState<CrmBoardCard | null>(null);

  const [options, setOptions] = useState<CrmOptionsResponse | null>(null);
  const [categories, setCategories] = useState<PersonCategory[]>([]);
  const [venueTypes, setVenueTypes] = useState<VenueType[]>([]);
  const [board, setBoard] = useState<CrmBoardResponse | null>(null);
  const [columns, setColumns] = useState<Record<string, CrmBoardStageColumn>>({});
  const columnsRef = useRef<Record<string, CrmBoardStageColumn>>({});
  const [loadingMoreByStage, setLoadingMoreByStage] = useState<
    Record<string, boolean>
  >({});
  const loadingMoreRef = useRef<Set<string>>(new Set());
  const boardRequestIdRef = useRef(0);
  const activeFilterKeyRef = useRef('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [ownerFilter, setOwnerFilter] = useState('');
  const [scope, setScope] = useState<CrmBoardQuery['scope']>('ALL');
  const [includeLost, setIncludeLost] = useState(false);
  const [includeWon, setIncludeWon] = useState(false);
  const [overdueTasksOnly, setOverdueTasksOnly] = useState(false);
  const [mobileStageId, setMobileStageId] = useState('');
  const [newLeadOpen, setNewLeadOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLeadId, setDetailLeadId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [boardScrollWidth, setBoardScrollWidth] = useState(0);
  const [boardClientWidth, setBoardClientWidth] = useState(0);
  const kanbanBoardRef = useRef<HTMLDivElement | null>(null);
  const kanbanContentRef = useRef<HTMLDivElement | null>(null);
  const kanbanTopScrollRef = useRef<HTMLDivElement | null>(null);
  const panStateRef = useRef<{
    startX: number;
    startScrollLeft: number;
    active: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const panListenersRef = useRef<{
    move: (event: MouseEvent) => void;
    end: () => void;
  } | null>(null);

  const filterKey = useMemo(
    () =>
      JSON.stringify({
        q: debouncedSearch.trim(),
        ownerUserId: ownerFilter,
        scope,
        includeLost,
        includeWon,
        overdueTasksOnly,
      }),
    [
      debouncedSearch,
      ownerFilter,
      scope,
      includeLost,
      includeWon,
      overdueTasksOnly,
    ],
  );

  const loadOptions = useCallback(async () => {
    const crmOptions = await getCrmOptions();
    setOptions({
      ...crmOptions,
      leadSources: sortByPtBrName(crmOptions.leadSources),
      eventLines: sortByPtBrName(crmOptions.eventLines),
      eventTypes: sortByPtBrName(crmOptions.eventTypes),
      lossReasons: sortByPtBrName(crmOptions.lossReasons),
    });

    const [personCategoriesResult, venueTypesResult] = await Promise.allSettled([
      canReadPersonCategories ? listPersonCategories() : Promise.resolve([]),
      canReadVenueTypes ? listVenueTypes() : Promise.resolve([]),
    ]);

    if (personCategoriesResult.status === 'fulfilled') {
      setCategories(sortByPtBrName(personCategoriesResult.value));
    }

    if (venueTypesResult.status === 'fulfilled') {
      setVenueTypes(sortByPtBrName(venueTypesResult.value));
    }
  }, [canReadPersonCategories, canReadVenueTypes]);

  const loadBoard = useCallback(async (silent = false) => {
    const requestId = boardRequestIdRef.current + 1;
    boardRequestIdRef.current = requestId;
    activeFilterKeyRef.current = filterKey;
    if (!silent) {
      setLoading(true);
      setError(null);
      loadingMoreRef.current.clear();
      setLoadingMoreByStage({});
    }

    try {
      const result = await listCrmBoard({
        q: debouncedSearch.trim() || undefined,
        ownerUserId: ownerFilter || undefined,
        scope,
        includeLost,
        includeWon,
        overdueTasksOnly,
        limit: PAGE_SIZE,
        offset: 0,
      });

      if (requestId !== boardRequestIdRef.current) return;

      const nextColumns: Record<string, CrmBoardStageColumn> = {};
      for (const column of result.columns) {
        nextColumns[column.stageId] = column;
      }

      columnsRef.current = nextColumns;
      setColumns(nextColumns);
      setBoard(result);
      setMobileStageId((current) =>
        result.stages.some((stage) => stage.id === current)
          ? current
          : (result.stages[0]?.id ?? ''),
      );
    } catch (caughtError) {
      if (!silent && requestId === boardRequestIdRef.current) {
        setError(getErrorMessage(caughtError));
      }
    } finally {
      if (!silent && requestId === boardRequestIdRef.current) {
        setLoading(false);
      }
    }
  }, [
    debouncedSearch,
    ownerFilter,
    scope,
    includeLost,
    includeWon,
    overdueTasksOnly,
    filterKey,
  ]);

  const loadMoreByStage = useCallback(
    async (stageId: string) => {
      if (loadingMoreRef.current.has(stageId)) return;

      const column = columnsRef.current[stageId];
      if (!column?.hasMore) return;

      const requestId = boardRequestIdRef.current;
      const requestFilterKey = filterKey;
      loadingMoreRef.current.add(stageId);
      setLoadingMoreByStage((current) => ({ ...current, [stageId]: true }));

      try {
        const result = await listCrmBoard({
          q: debouncedSearch.trim() || undefined,
          ownerUserId: ownerFilter || undefined,
          scope,
          includeLost,
          includeWon,
          overdueTasksOnly,
          stageId,
          limit: PAGE_SIZE,
          offset: column.items.length,
        });

        if (
          requestId !== boardRequestIdRef.current ||
          activeFilterKeyRef.current !== requestFilterKey
        ) {
          return;
        }

        const nextColumn = result.columns.find(
          (item) => item.stageId === stageId,
        );

        if (!nextColumn) return;

        setColumns((current) => {
          const currentColumn = current[stageId];
          if (!currentColumn) return current;

          const knownIds = new Set(currentColumn.items.map((item) => item.id));
          const items = [
            ...currentColumn.items,
            ...nextColumn.items.filter((item) => !knownIds.has(item.id)),
          ];
          const next = {
            ...current,
            [stageId]: { ...nextColumn, items },
          };
          columnsRef.current = next;
          return next;
        });
      } catch (caughtError) {
        setActionError(getErrorMessage(caughtError));
      } finally {
        loadingMoreRef.current.delete(stageId);
        setLoadingMoreByStage((current) => ({ ...current, [stageId]: false }));
      }
    },
    [
      debouncedSearch,
      ownerFilter,
      scope,
      includeLost,
      includeWon,
      overdueTasksOnly,
      filterKey,
    ],
  );

  useEffect(() => {
    void loadOptions().catch((caughtError) =>
      setError(getErrorMessage(caughtError)),
    );
  }, [loadOptions]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  useRealtimeSubscription({
    domains: ['crm', 'events', 'contracts'],
    onEvent: (event) => {
      void loadBoard(true);
      if (event.domain === 'crm') {
        void loadOptions().catch((caughtError) =>
          setActionError(getErrorMessage(caughtError)),
        );
      }
    },
  });

  useEffect(() => {
    function updateBoardWidth() {
      const boardElement = kanbanBoardRef.current;
      if (!boardElement) return;

      setBoardScrollWidth(boardElement.scrollWidth);
      setBoardClientWidth(boardElement.clientWidth);

      const topScrollbar = kanbanTopScrollRef.current;
      if (
        topScrollbar &&
        Math.abs(topScrollbar.scrollLeft - boardElement.scrollLeft) > 1
      ) {
        topScrollbar.scrollLeft = boardElement.scrollLeft;
      }
    }

    updateBoardWidth();

    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateBoardWidth);

    const boardElement = kanbanBoardRef.current;
    const contentElement = kanbanContentRef.current;

    if (observer && boardElement) observer.observe(boardElement);
    if (observer && contentElement) observer.observe(contentElement);

    window.addEventListener('resize', updateBoardWidth);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateBoardWidth);
    };
  }, [board?.stages.length]);

  useEffect(() => {
    if (!leadIdParam) return;

    setDetailLeadId(leadIdParam);
    setDetailOpen(true);
  }, [leadIdParam]);

  function openLead(leadId: string) {
    setDetailLeadId(leadId);
    setDetailOpen(true);
  }

  function handleDetailOpenChange(open: boolean) {
    setDetailOpen(open);

    if (!open) {
      setDetailLeadId(null);
      if (searchParams.has('leadId')) {
        const next = new URLSearchParams(searchParams);
        next.delete('leadId');
        setSearchParams(next, { replace: true });
      }
    }
  }

  function handleChanged(lead: CrmLead) {
    setDetailLeadId(lead.id);
    void loadBoard();
  }

  function handleCreated(lead: CrmLead) {
    setNotice('Lead criado com sucesso.');
    setDetailLeadId(lead.id);
    setDetailOpen(true);
    void loadBoard();
  }

  function removePanListeners() {
    const listeners = panListenersRef.current;
    if (!listeners) return;
    window.removeEventListener('mousemove', listeners.move);
    window.removeEventListener('mouseup', listeners.end);
    window.removeEventListener('blur', listeners.end);
    panListenersRef.current = null;
  }

  function finishPan(blockClick: boolean) {
    const state = panStateRef.current;
    panStateRef.current = null;
    removePanListeners();
    setIsPanning(false);

    if (blockClick && state?.active) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, PAN_CLICK_BLOCK_MS);
    }
  }

  function handleBoardMouseDown(event: ReactMouseEvent<HTMLDivElement>) {
    if (event.button !== 0) return;

    const target = event.target;
    if (!(target instanceof Element)) return;
    if (
      target.closest(
        'button, a, input, textarea, select, [role="button"], [data-no-pan]',
      )
    ) {
      return;
    }

    const boardElement = kanbanBoardRef.current;
    if (!boardElement) return;

    panStateRef.current = {
      startX: event.clientX,
      startScrollLeft: boardElement.scrollLeft,
      active: false,
    };

    function handleMove(moveEvent: MouseEvent) {
      const state = panStateRef.current;
      const boardNode = kanbanBoardRef.current;
      if (!state || !boardNode) return;

      const deltaX = moveEvent.clientX - state.startX;

      if (!state.active) {
        if (Math.abs(deltaX) < PAN_THRESHOLD) return;
        state.active = true;
        setIsPanning(true);
      }

      moveEvent.preventDefault();
      boardNode.scrollLeft = state.startScrollLeft - deltaX;
      syncBoardToTop();
    }

    function handleEnd() {
      finishPan(true);
    }

    panListenersRef.current = { move: handleMove, end: handleEnd };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('blur', handleEnd);
  }

  function handleBoardClickCapture(event: ReactMouseEvent<HTMLDivElement>) {
    if (!suppressClickRef.current) return;

    suppressClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  function syncBoardToTop() {
    const boardElement = kanbanBoardRef.current;
    const topScrollbar = kanbanTopScrollRef.current;
    if (!boardElement || !topScrollbar) return;
    if (Math.abs(topScrollbar.scrollLeft - boardElement.scrollLeft) > 1) {
      topScrollbar.scrollLeft = boardElement.scrollLeft;
    }
  }

  function handleTopScroll() {
    const boardElement = kanbanBoardRef.current;
    const topScrollbar = kanbanTopScrollRef.current;
    if (!boardElement || !topScrollbar) return;
    if (Math.abs(boardElement.scrollLeft - topScrollbar.scrollLeft) > 1) {
      boardElement.scrollLeft = topScrollbar.scrollLeft;
    }
  }

  function handleBoardScroll() {
    syncBoardToTop();
  }

  useEffect(() => {
    return () => finishPan(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mobileStage = board?.stages.find((stage) => stage.id === mobileStageId);
  const mobileColumn = mobileStage ? columns[mobileStage.id] : undefined;
  const hasHorizontalOverflow = boardScrollWidth > boardClientWidth + 1;

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        eyebrow="COMERCIAL & FUNIL"
        title="CRM / Pipeline"
        description="Kanban comercial com avanço automático, Colab, checklist de fechamento e acompanhamento de contrato."
        actions={
          <div className="flex flex-wrap gap-2">
            {canAccessEvents ? (
              <Button
                asChild
                variant="outline"
                className="rounded-xl border-amber-300 bg-white text-amber-950 hover:bg-amber-50"
              >
                <Link to="/eventos" data-crm-events-link="true">
                  <Calendar className="size-4" />
                  Eventos
                </Link>
              </Button>
            ) : null}
            {canManage ? (
              <Button onClick={() => setNewLeadOpen(true)} className="rounded-xl">
                <Plus className="size-4" />
                Novo Lead
              </Button>
            ) : null}
          </div>
        }
      />

      {error ? (
        <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadBoard()}
            className="border-red-200 bg-white/60"
          >
            <RefreshCw className="size-4" />
            Tentar novamente
          </Button>
        </div>
      ) : null}

      {actionError ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {actionError}
          </span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-xs font-medium underline"
          >
            Fechar
          </button>
        </div>
      ) : null}

      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}

      <section className="sv-glass-bar rounded-3xl p-4">
        <div
          className={cn(
            'grid gap-3 sm:grid-cols-2',
            canViewAll ? 'xl:grid-cols-12' : 'xl:grid-cols-8',
          )}
        >
          <div
            className={cn(
              'min-w-0 space-y-1.5 sm:col-span-2',
              canViewAll ? 'xl:col-span-6' : 'xl:col-span-5',
            )}
          >
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Busca
            </p>
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por código (ex.: L00001 ou 1), evento, cliente ou assessoria..."
              aria-label="Buscar leads"
            />
          </div>
          <div className="min-w-0 space-y-1.5 xl:col-span-3">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Participação
            </p>
            <div
              role="group"
              aria-label="Filtrar por participação"
              className="grid min-h-11 w-full grid-cols-3 gap-1 rounded-xl border border-zinc-200/90 bg-[#efede7]/85 p-1"
            >
              {[
                { value: 'ALL' as const, label: 'Todos' },
                { value: 'MINE' as const, label: 'Meus Leads' },
                { value: 'COLLAB' as const, label: 'Em colab' },
              ].map((option) => {
                const selected = scope === option.value;

                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setScope(option.value)}
                    className={cn(
                      'min-h-9 rounded-lg px-1.5 text-[11px] font-semibold transition-colors sm:text-xs',
                      selected
                        ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-900/10'
                        : 'text-zinc-600 hover:bg-white/60 hover:text-zinc-900',
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
          {canViewAll ? (
            <div className="min-w-0 space-y-1.5 sm:col-span-2 xl:col-span-3">
              <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                Produtor
              </p>
              <SearchableSelect
                value={ownerFilter || null}
                onChange={(value) => setOwnerFilter(value ?? '')}
                placeholder="Todos os produtores"
                searchPlaceholder="Buscar produtor..."
                allowClear
                options={(board?.owners ?? options?.owners ?? []).map((owner) => ({
                  value: owner.id,
                  label: owner.name,
                }))}
                aria-label="Filtrar por produtor"
              />
            </div>
          ) : null}
        </div>

        <div className="mt-3 grid gap-3 border-t border-zinc-200/80 pt-3 sm:grid-cols-2 xl:grid-cols-3">
          <FilterToggle
            label="Mostrar perdidos"
            checked={includeLost}
            onCheckedChange={setIncludeLost}
            ariaLabel="Mostrar perdidos"
          />
          <FilterToggle
            label="Mostrar ganhos"
            checked={includeWon}
            onCheckedChange={setIncludeWon}
            ariaLabel="Mostrar ganhos"
          />
          <FilterToggle
            label="Tarefas atrasadas"
            checked={overdueTasksOnly}
            onCheckedChange={setOverdueTasksOnly}
            highlighted
            icon={<AlertTriangle className="size-4 shrink-0 text-amber-600" />}
            ariaLabel="Tarefas atrasadas"
          />
        </div>
      </section>

      {loading && !board ? (
        <div className="sv-surface flex min-h-64 items-center justify-center gap-2 rounded-3xl text-sm text-zinc-500">
          <Loader2 className="size-4 animate-spin text-amber-600" />
          Carregando pipeline...
        </div>
      ) : !board || board.stages.length === 0 ? (
        <StudioEmptyState
          icon={<Kanban className="size-5" />}
          title="Nenhuma etapa ativa no Kanban"
          description="Configure as etapas do funil para começar a usar o CRM."
        />
      ) : (
        <>
          {/* Mobile */}
          <div className="space-y-3 lg:hidden" data-kanban-mobile="true">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {board.stages.map((stage) => {
                const count = columns[stage.id]?.totalCount ?? 0;
                const selected = stage.id === mobileStageId;

                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => setMobileStageId(stage.id)}
                    className={cn(
                      'flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition-all',
                      selected
                        ? 'border-zinc-900 bg-zinc-900 text-white shadow-sm'
                        : 'border-zinc-200/90 bg-white text-zinc-600 hover:text-zinc-900',
                    )}
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: selected ? '#fbbf24' : stage.color }}
                    />
                    {stage.name}
                    <span
                      className={cn(
                        'sv-stencil rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                        selected ? 'bg-white/15 text-amber-300' : 'bg-[#efede7] text-zinc-700',
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {mobileStage ? (
              <MobileStageColumn
                stage={mobileStage}
                column={mobileColumn}
                canDelete={canDeleteRecords}
                loadingMore={Boolean(loadingMoreByStage[mobileStage.id])}
                onOpen={openLead}
                onDelete={setLeadToDelete}
                onLoadMore={() => void loadMoreByStage(mobileStage.id)}
              />
            ) : null}
          </div>

          {/* Desktop */}
          <div className="hidden min-w-0 space-y-2 lg:block">
            <div className="flex items-center justify-between gap-2 px-1">
              <p className="text-[11px] font-medium text-zinc-500">
                Arraste o Kanban para os lados ou use a barra de rolagem acima.
              </p>
              <span className="sv-stencil shrink-0 text-[10px] font-semibold text-zinc-500">
                {board.stages.length} etapas
              </span>
            </div>

            <div
              ref={kanbanTopScrollRef}
              role="group"
              aria-label="Barra de rolagem horizontal do Kanban"
              tabIndex={0}
              onScroll={handleTopScroll}
              className={cn(
                'sv-kanban-scrollbar overflow-x-auto rounded-full border border-zinc-200/80 bg-white/70',
                hasHorizontalOverflow ? 'opacity-100' : 'opacity-60',
              )}
            >
              <div
                className="h-1"
                style={{ width: Math.max(boardScrollWidth, 1) }}
              />
            </div>

            <div
              ref={kanbanBoardRef}
              role="region"
              aria-label="Kanban de leads"
              data-kanban-board="true"
              onScroll={handleBoardScroll}
              onMouseDown={handleBoardMouseDown}
              onClickCapture={handleBoardClickCapture}
              onDragStart={(event) => event.preventDefault()}
              className={cn(
                'sv-kanban-scroll-hidden flex min-w-0 gap-4 overflow-x-auto pb-3',
                isPanning ? 'cursor-grabbing select-none' : 'cursor-grab',
              )}
            >
              <div
                ref={kanbanContentRef}
                className="flex min-w-max gap-4"
              >
                {board.stages.map((stage) => (
                  <KanbanColumn
                    key={stage.id}
                    stage={stage}
                    column={columns[stage.id]}
                    canDelete={canDeleteRecords}
                    loadingMore={Boolean(loadingMoreByStage[stage.id])}
                    onOpen={openLead}
                    onDelete={setLeadToDelete}
                    onLoadMore={() => void loadMoreByStage(stage.id)}
                  />
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {options ? (
        <>
          <NewLeadDialog
            open={newLeadOpen}
            onOpenChange={setNewLeadOpen}
            options={options}
            categories={categories}
            currentUserId={user?.id ?? ''}
            lockOwnerToCurrentUser={!canViewAll}
            onCreated={handleCreated}
          />
          <LeadDetailModal
            open={detailOpen}
            onOpenChange={handleDetailOpenChange}
            leadId={detailLeadId}
            options={options}
            categories={categories}
            venueTypes={venueTypes}
            onChanged={handleChanged}
            onDeleted={() => {
              setNotice('Lead excluído com sucesso.');
              handleDetailOpenChange(false);
              void loadBoard();
            }}
          />
        </>
      ) : null}

      <ConfirmDeleteDialog
        open={Boolean(leadToDelete)}
        onOpenChange={(open) => {
          if (!open) setLeadToDelete(null);
        }}
        entityLabel="lead"
        itemName={leadToDelete?.eventName ?? ''}
        itemCode={leadToDelete?.leadCode}
        itemDetails={leadToDelete?.client?.displayName ?? leadToDelete?.tempClientName}
        onConfirm={async () => {
          if (!leadToDelete) return;
          await deleteCrmLead(leadToDelete.id);
          setNotice(`Lead ${leadToDelete.eventName} excluído.`);
          if (detailLeadId === leadToDelete.id) {
            handleDetailOpenChange(false);
          }
          await loadBoard();
        }}
      />
    </div>
  );
}
