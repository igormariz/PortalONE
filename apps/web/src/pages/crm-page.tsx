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
  CalendarClock,
  ClipboardList,
  FileSignature,
  Kanban,
  Loader2,
  Plus,
  RefreshCw,
  Settings2,
  UserRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { usePermission } from '@/auth/use-permission';
import {
  CONTRACT_STATUS_LABELS,
  contractStatusVariant,
} from '@/components/contracts/contract-status-badge';
import { LeadDetailModal } from '@/components/crm/lead-detail-modal';
import { NewLeadDialog } from '@/components/crm/new-lead-dialog';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import {
  formatCurrencyCents,
  formatDateShort,
  getErrorMessage,
  initials,
} from '@/lib/format';
import {
  getCrmOptions,
  listCrmBoard,
  listPersonCategories,
  listVenueTypes,
  moveCrmLeadStage,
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

function LeadCard({
  card,
  canManage,
  onOpen,
  onDragStart,
}: {
  card: CrmBoardCard;
  canManage: boolean;
  onOpen: () => void;
  onDragStart: (card: CrmBoardCard) => void;
}) {
  return (
    <article
      draggable={canManage}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', card.id);
        event.dataTransfer.effectAllowed = 'move';
        onDragStart(card);
      }}
      className={cn(
        'rounded-xl border border-border/70 bg-card p-4 shadow-xs transition-shadow',
        canManage && 'cursor-grab active:cursor-grabbing hover:shadow-md',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <Badge
              variant="outline"
              className="shrink-0 font-mono text-[10px] tracking-tight"
            >
              {card.leadCode}
            </Badge>
            <p className="line-clamp-2 min-w-0 text-sm font-semibold">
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
          <Badge variant="success">Contrato Assinado</Badge>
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
      </div>

      <div className="mt-3">
        <TaskBadge card={card} />
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
        <span className="truncate text-[11px] text-muted-foreground">
          {card.owner?.name ?? 'Sem produtor'}
        </span>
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
    <div className="shrink-0 rounded-t-xl border-b border-border/70 bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="size-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: stage.color }}
          />
          <p className="truncate text-sm font-semibold">{stage.name}</p>
          <Badge variant="muted">{cards.length}</Badge>
        </div>
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">
        {total > 0 ? formatCurrencyCents(total) : 'Sem valor'}
      </p>
    </div>
  );
}

export function CrmPage() {
  const { user } = useAuth();
  const canManage = usePermission('crm:manage');
  const canManageSettings = usePermission('settings:manage');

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
  const [dragOverStageId, setDragOverStageId] = useState<string | null>(null);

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

  function openLead(leadId: string) {
    setDetailLeadId(leadId);
    setDetailOpen(true);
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

  async function handleDrop(stageId: string, event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOverStageId(null);
    const leadId = event.dataTransfer.getData('text/plain');

    if (!leadId) {
      return;
    }

    const card = board?.cards.find((item) => item.id === leadId);

    if (!card || card.stageId === stageId) {
      return;
    }

    setActionError(null);

    try {
      const updated = await moveCrmLeadStage(leadId, stageId);
      setNotice(`Lead movido para ${updated.stage.name}.`);
      await loadBoard();
    } catch (caughtError) {
      setActionError(getErrorMessage(caughtError));
    }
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
    <div className="space-y-5">
      <PageHeader
        title="CRM / Pipeline"
        description="Kanban comercial com avanço automático, Colab, checklist de contrato e assinatura."
        actions={
          <div className="flex flex-wrap gap-2">
            {canManageSettings ? (
              <Button asChild variant="outline">
                <Link to="/configuracoes?tab=crm">
                  <Settings2 className="size-4" />
                  Configurar Kanban
                </Link>
              </Button>
            ) : null}
            {canManage ? (
              <Button onClick={() => setNewLeadOpen(true)}>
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

      <Card className="gap-0 p-3">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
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
            <option value="ALL">Todos os leads</option>
            <option value="MINE">Meus leads</option>
            <option value="COLLAB">Leads que sou Colab</option>
          </Select>
          <Select
            value={ownerFilter}
            onChange={(event) => setOwnerFilter(event.target.value)}
            aria-label="Filtrar por produtor"
          >
            <option value="">Todos os produtores</option>
            {(board?.owners ?? options?.owners ?? []).map((owner) => (
              <option key={owner.id} value={owner.id}>
                {owner.name}
              </option>
            ))}
          </Select>
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 px-3">
            <span className="text-sm text-muted-foreground">Mostrar Perdidos</span>
            <Switch
              checked={includeLost}
              onCheckedChange={setIncludeLost}
              aria-label="Mostrar leads perdidos"
            />
          </div>
        </div>
      </Card>

      {loading && !board ? (
        <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Carregando pipeline...
        </div>
      ) : !board || board.stages.length === 0 ? (
        <Card className="items-center justify-center py-12 text-center">
          <Kanban className="size-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">Nenhuma etapa ativa no Kanban</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Configure as etapas do funil para começar a usar o CRM.
          </p>
        </Card>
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
                      'flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-3 text-sm font-medium',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-card text-muted-foreground',
                    )}
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: selected ? '#fff' : stage.color }}
                    />
                    {stage.name}
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[10px]',
                        selected ? 'bg-white/20' : 'bg-muted',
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
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">{mobileStage.name}</p>
                  <span className="text-xs text-muted-foreground">
                    {formatCurrencyCents(
                      mobileCards.reduce(
                        (sum, card) => sum + (card.latestBudgetAmountCents ?? 0),
                        0,
                      ),
                    )}
                  </span>
                </div>

                {mobileCards.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                    Nenhum lead nesta etapa.
                  </div>
                ) : (
                  mobileCards.map((card) => (
                    <LeadCard
                      key={card.id}
                      card={card}
                      canManage={card.canEdit}
                      onOpen={() => openLead(card.id)}
                      onDragStart={() => undefined}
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
                  onDragOver={(event) => {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'move';
                    setDragOverStageId(stage.id);
                  }}
                  onDragLeave={() =>
                    setDragOverStageId((current) =>
                      current === stage.id ? null : current,
                    )
                  }
                  onDrop={(event) => void handleDrop(stage.id, event)}
                  className={cn(
                    'flex max-h-[calc(100dvh-17rem)] w-[320px] min-w-[320px] flex-col overflow-hidden rounded-xl border bg-muted/20',
                    dragOverStageId === stage.id
                      ? 'border-primary bg-primary/5'
                      : 'border-border/70',
                  )}
                >
                  <StageColumnHeader stage={stage} cards={cards} />
                  <div className="min-h-32 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3">
                    {cards.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                        Arraste um lead para cá.
                      </div>
                    ) : (
                      cards.map((card) => (
                        <LeadCard
                          key={card.id}
                          card={card}
                          canManage={card.canEdit}
                          onOpen={() => openLead(card.id)}
                          onDragStart={() => setDragOverStageId(null)}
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
            onCreated={handleCreated}
          />
          <LeadDetailModal
            open={detailOpen}
            onOpenChange={setDetailOpen}
            leadId={detailLeadId}
            options={options}
            categories={categories}
            venueTypes={venueTypes}
            onChanged={handleChanged}
          />
        </>
      ) : null}
    </div>
  );
}
