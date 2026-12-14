import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  CrmBoardCard,
  CrmBoardQuery,
  CrmBoardResponse,
  CrmLead,
  CrmOptionsResponse,
  PersonCategory,
  VenueType,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowRight,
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
import { NewLeadDialog } from '@/components/crm/new-lead-dialog';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { Input } from '@/components/ui/input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { StudioEmptyState } from '@/components/ui/studio-primitives';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import {
  formatCurrencyCents,
  formatDateShort,
  getErrorMessage,
  initials,
} from '@/lib/format';
import {
  deleteCrmLead,
  getCrmOptions,
  listCrmBoard,
  listPersonCategories,
  listVenueTypes,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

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
    <article className="sv-surface sv-surface-interactive rounded-2xl p-4">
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
            onClick={onOpen}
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
  cards,
}: {
  stage: CrmBoardResponse['stages'][number];
  cards: CrmBoardCard[];
}) {
  const total = cards.reduce(
    (sum, card) => sum + (card.latestBudgetAmountCents ?? 0),
    0,
  );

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
            {cards.length}
          </span>
        </div>
      </div>
      <p className="sv-stencil mt-1.5 text-[11px] font-semibold text-zinc-500">
        {total > 0 ? formatCurrencyCents(total) : 'Sem valor'}
      </p>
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
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const canManage = usePermission('crm:manage');
  const canViewAll = usePermission('crm:view_all');
  const canDeleteRecords = useCanDeleteRecords();
  const leadIdParam = searchParams.get('leadId');
  const [leadToDelete, setLeadToDelete] = useState<CrmBoardCard | null>(null);

  const [options, setOptions] = useState<CrmOptionsResponse | null>(null);
  const [categories, setCategories] = useState<PersonCategory[]>([]);
  const [venueTypes, setVenueTypes] = useState<VenueType[]>([]);
  const [board, setBoard] = useState<CrmBoardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [ownerFilter, setOwnerFilter] = useState('');
  const [scope, setScope] = useState<CrmBoardQuery['scope']>('ALL');
  const [includeLost, setIncludeLost] = useState(false);
  const [mobileStageId, setMobileStageId] = useState('');
  const [newLeadOpen, setNewLeadOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLeadId, setDetailLeadId] = useState<string | null>(null);

  const loadOptions = useCallback(async () => {
    const crmOptions = await getCrmOptions();
    setOptions(crmOptions);

    const [personCategoriesResult, venueTypesResult] = await Promise.allSettled([
      listPersonCategories(),
      listVenueTypes(),
    ]);

    if (personCategoriesResult.status === 'fulfilled') {
      setCategories(personCategoriesResult.value);
    }

    if (venueTypesResult.status === 'fulfilled') {
      setVenueTypes(venueTypesResult.value);
    }
  }, []);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await listCrmBoard({
        q: debouncedSearch.trim() || undefined,
        ownerUserId: ownerFilter || undefined,
        scope,
        includeLost,
      });
      setBoard(result);
      setMobileStageId((current) =>
        result.stages.some((stage) => stage.id === current)
          ? current
          : (result.stages[0]?.id ?? ''),
      );
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, ownerFilter, includeLost, scope]);

  useEffect(() => {
    void loadOptions().catch((caughtError) =>
      setError(getErrorMessage(caughtError)),
    );
  }, [loadOptions]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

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

  const cardsByStage = useMemo(() => {
    const map = new Map<string, CrmBoardCard[]>();

    for (const stage of board?.stages ?? []) {
      map.set(stage.id, []);
    }

    for (const card of board?.cards ?? []) {
      const list = map.get(card.stageId);

      if (list) {
        list.push(card);
      }
    }

    return map;
  }, [board]);

  const mobileStage = board?.stages.find((stage) => stage.id === mobileStageId);
  const mobileCards = mobileStage ? (cardsByStage.get(mobileStage.id) ?? []) : [];

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        eyebrow="COMERCIAL & FUNIL"
        title="CRM / Pipeline"
        description="Kanban comercial com avanço automático, Colab, checklist de fechamento e acompanhamento de contrato."
        actions={
          <div className="flex flex-wrap gap-2">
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
            'grid gap-3 md:grid-cols-2',
            canViewAll ? 'xl:grid-cols-4' : 'xl:grid-cols-3',
          )}
        >
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por evento, cliente ou assessoria..."
            aria-label="Buscar leads"
          />
          <Select
            value={scope}
            onChange={(event) => setScope(event.target.value as CrmBoardQuery['scope'])}
            aria-label="Filtrar por escopo"
          >
            <option value="ALL">
              {canViewAll ? 'Todos os leads' : 'Todos os meus leads'}
            </option>
            <option value="MINE">Sou dono</option>
            <option value="COLLAB">Sou Colab</option>
          </Select>
          {canViewAll ? (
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
          ) : null}
          <div className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-zinc-200/90 bg-white px-3.5 md:min-h-9">
            <span className="text-sm font-medium text-zinc-600">Mostrar Perdidos</span>
            <Switch
              checked={includeLost}
              onCheckedChange={setIncludeLost}
              aria-label="Mostrar leads perdidos"
            />
          </div>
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
          <div className="space-y-3 lg:hidden">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {board.stages.map((stage) => {
                const count = cardsByStage.get(stage.id)?.length ?? 0;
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
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <p className="text-sm font-bold text-zinc-900">{mobileStage.name}</p>
                  <span className="sv-stencil text-xs font-semibold text-zinc-500">
                    {formatCurrencyCents(
                      mobileCards.reduce(
                        (sum, card) => sum + (card.latestBudgetAmountCents ?? 0),
                        0,
                      ),
                    )}
                  </span>
                </div>

                {mobileCards.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-zinc-300 bg-[#faf9f6] p-8 text-center text-sm text-zinc-500">
                    Nenhum lead nesta etapa.
                  </div>
                ) : (
                  mobileCards.map((card) => (
                    <LeadCard
                      key={card.id}
                      card={card}
                      canDelete={canDeleteRecords}
                      onOpen={() => openLead(card.id)}
                      onDelete={() => setLeadToDelete(card)}
                    />
                  ))
                )}
              </div>
            ) : null}
          </div>

          {/* Desktop */}
          <div className="hidden gap-4 overflow-x-auto pb-4 lg:flex">
            {board.stages.map((stage) => {
              const cards = cardsByStage.get(stage.id) ?? [];

              return (
                <div
                  key={stage.id}
                  className="flex max-h-[calc(100dvh-17rem)] w-[326px] min-w-[326px] flex-col overflow-hidden rounded-3xl border border-zinc-200/80 bg-[#efede7]/65 shadow-xs"
                >
                  <StageColumnHeader stage={stage} cards={cards} />
                  <div className="min-h-32 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3">
                    {cards.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-zinc-300/80 bg-white/50 p-6 text-center text-xs text-zinc-500">
                        Nenhum lead nesta etapa.
                      </div>
                    ) : (
                      cards.map((card) => (
                        <LeadCard
                          key={card.id}
                          card={card}
                          canDelete={canDeleteRecords}
                          onOpen={() => openLead(card.id)}
                          onDelete={() => setLeadToDelete(card)}
                        />
                      ))
                    )}
                  </div>
                </div>
              );
            })}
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
