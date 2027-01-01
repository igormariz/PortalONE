import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  MaintenanceOrderCost,
  MaintenanceOrderDetail,
  MaintenanceOrderUpdateRequest,
  MaintenanceOptionsResponse,
  MaintenancePersonSummary,
  MaintenanceType,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { usePermission } from '@/auth/use-permission';
import {
  MaintenanceCostDialog,
} from '@/components/maintenance/maintenance-cost-dialog';
import {
  MAINTENANCE_COST_CATEGORY_LABELS,
  MAINTENANCE_ORIGIN_LABELS,
  MAINTENANCE_STATUS_LABELS,
  MaintenanceItemImage,
  MaintenanceStatusBadge,
  PersonProfileBadges,
  formatDateOnly,
  formatPersonDocument,
} from '@/components/maintenance/maintenance-shared';
import { ActionConfirmDialog } from '@/components/ui/action-confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '@/components/ui/searchable-select';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import {
  formatCurrencyCents,
  formatDateTime,
  getErrorMessage,
} from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  deleteMaintenanceCost,
  discardMaintenanceOrder,
  getMaintenanceOptions,
  getMaintenanceOrder,
  listMaintenanceProviders,
  resolveMaintenanceOrder,
  updateMaintenanceOrder,
} from '@/lib/resources';

function personOption(person: MaintenancePersonSummary): SearchableSelectOption {
  const document = person.cnpj
    ? `CNPJ ${person.cnpj}`
    : person.cpf
      ? `CPF ${person.cpf}`
      : '';
  return {
    value: person.id,
    label: person.displayName,
    searchText: `${document} ${person.email ?? ''}`,
    meta: person,
  };
}

function isoDatePart(value: string | null): string {
  return value ? value.slice(0, 10) : '';
}

export function MaintenanceDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const canManage = usePermission('maintenance:manage');
  const [order, setOrder] = useState<MaintenanceOrderDetail | null>(null);
  const [options, setOptions] = useState<MaintenanceOptionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formType, setFormType] = useState<MaintenanceType>('INTERNAL');
  const [formProvider, setFormProvider] = useState<MaintenancePersonSummary | null>(null);
  const [formCostCenterId, setFormCostCenterId] = useState('');
  const [formTechnician, setFormTechnician] = useState('');
  const [formSentAt, setFormSentAt] = useState('');
  const [formExpected, setFormExpected] = useState('');
  const [formReturnedAt, setFormReturnedAt] = useState('');
  const [formDiagnosis, setFormDiagnosis] = useState('');
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [costDialogOpen, setCostDialogOpen] = useState(false);
  const [editingCost, setEditingCost] = useState<MaintenanceOrderCost | null>(null);
  const [costToDelete, setCostToDelete] = useState<MaintenanceOrderCost | null>(null);

  const [closeMode, setCloseMode] = useState<'resolve' | 'discard' | null>(null);
  const [closeNotes, setCloseNotes] = useState('');
  const [closeSubmitting, setCloseSubmitting] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const loadOrder = useCallback(
    async (silent = false) => {
      if (!orderId) return;
      if (!silent) setLoading(true);
      try {
        const detail = await getMaintenanceOrder(orderId);
        setOrder(detail);
        if (!silent) setError(null);
      } catch (caught) {
        if (!silent) setError(getErrorMessage(caught));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [orderId],
  );

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    void getMaintenanceOptions()
      .then(setOptions)
      .catch(() => null);
  }, []);

  useRealtimeSubscription({
    domains: [
      'maintenance',
      'warehouse',
      'logistics_events',
      'events',
      'equipment_lists',
      'warehouse_inventory',
    ],
    debounceMs: 150,
    onEvent: () => {
      void loadOrder(true);
    },
  });

  useEffect(() => {
    if (!order) return;
    setFormType(order.maintenanceType);
    setFormProvider(order.externalProvider);
    setFormCostCenterId(order.costCenter?.id ?? '');
    setFormTechnician(order.assignedTechnicianName ?? '');
    setFormSentAt(isoDatePart(order.sentToExternalAt));
    setFormExpected(order.expectedReturnDate ?? '');
    setFormReturnedAt(isoDatePart(order.returnedFromExternalAt));
    setFormDiagnosis(order.diagnosisNotes ?? '');
  }, [order?.id, order?.updatedAt]);

  const providerOption = useMemo(
    () => (formProvider ? personOption(formProvider) : null),
    [formProvider],
  );

  const isClosed =
    order?.status === 'RESOLVED' || order?.status === 'DISCARDED';
  const canEdit = Boolean(order && !isClosed && canManage);

  function handleOrderUpdated(updated: MaintenanceOrderDetail, message?: string) {
    setOrder(updated);
    if (message) {
      setNotice(message);
      setError(null);
    }
  }

  async function handleStart() {
    if (!order || starting) return;
    setStarting(true);
    setError(null);
    try {
      const updated = await updateMaintenanceOrder(order.id, {
        status: 'IN_PROGRESS',
      });
      handleOrderUpdated(updated, 'Atendimento iniciado.');
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setStarting(false);
    }
  }

  async function handleSaveForm() {
    if (!order) return;
    if (formType === 'EXTERNAL' && !formProvider) {
      setFormError('Selecione a pessoa PF ou PJ responsável pela assistência externa.');
      return;
    }
    setSavingForm(true);
    setFormError(null);
    try {
      const payload: MaintenanceOrderUpdateRequest = {
        maintenanceType: formType,
        externalProviderPersonId:
          formType === 'EXTERNAL' ? formProvider?.id ?? null : null,
        costCenterUnitId: formCostCenterId || null,
        assignedTechnicianName:
          formType === 'INTERNAL' ? formTechnician.trim() || null : null,
        sentToExternalAt:
          formType === 'EXTERNAL' ? formSentAt || null : null,
        expectedReturnDate:
          formType === 'EXTERNAL' ? formExpected || null : null,
        returnedFromExternalAt:
          formType === 'EXTERNAL' ? formReturnedAt || null : null,
        diagnosisNotes: formDiagnosis.trim() || null,
      };
      const updated = await updateMaintenanceOrder(order.id, payload);
      handleOrderUpdated(updated, 'Dados do atendimento atualizados.');
    } catch (caught) {
      setFormError(getErrorMessage(caught));
    } finally {
      setSavingForm(false);
    }
  }

  async function handleConfirmClose() {
    if (!order || !closeMode) return;
    if (closeMode === 'discard' && closeNotes.trim().length < 2) {
      setCloseError('Informe o motivo da baixa para descartar o item.');
      return;
    }
    setCloseSubmitting(true);
    setCloseError(null);
    try {
      const updated =
        closeMode === 'resolve'
          ? await resolveMaintenanceOrder(order.id, {
              resolutionNotes: closeNotes.trim() || null,
            })
          : await discardMaintenanceOrder(order.id, {
              resolutionNotes: closeNotes.trim(),
            });
      handleOrderUpdated(
        updated,
        closeMode === 'resolve'
          ? 'Manutenção concluída. O item voltou a ficar disponível para Logística e Armazém.'
          : 'Item baixado/descartado. Ele não voltará a ficar disponível na Logística.',
      );
      setCloseMode(null);
      setCloseNotes('');
    } catch (caught) {
      setCloseError(getErrorMessage(caught));
    } finally {
      setCloseSubmitting(false);
    }
  }

  if (loading && !order) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-zinc-500">
        <Loader2 className="size-4 animate-spin text-amber-600" />
        Carregando ordem de serviço...
      </div>
    );
  }

  if (error && !order) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-3 rounded-3xl border border-rose-200 bg-rose-50 p-6 text-center">
        <p className="text-sm text-rose-800">{error}</p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => navigate('/manutencao')}>
            <ArrowLeft className="size-4" />
            Voltar para Manutenção
          </Button>
          <Button type="button" onClick={() => void loadOrder()}>
            <RefreshCw className="size-4" />
            Tentar novamente
          </Button>
        </div>
      </div>
    );
  }

  if (!order) return null;

  const originDescription =
    order.origin === 'RETURN_CHECK' && order.sourceEvent
      ? `Retorno · ${order.sourceEvent.eventCode} — ${order.sourceEvent.name}`
      : MAINTENANCE_ORIGIN_LABELS[order.origin];

  return (
    <div className="min-w-0 space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/manutencao"
          className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-amber-700"
        >
          <ArrowLeft className="size-4" />
          Voltar para Manutenção
        </Link>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void loadOrder()}
          className="rounded-full"
        >
          <RefreshCw className="size-4" />
          Atualizar
        </Button>
      </div>

      {notice ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-sm text-emerald-900">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded-md px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
          >
            Fechar
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      ) : null}

      <section className="sv-surface min-w-0 rounded-3xl p-4 sm:p-5">
        <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <MaintenanceItemImage
              path={order.photoPath}
              alt={order.itemName}
              kind={order.targetType}
              className="size-16"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-mono text-2xl font-bold tracking-tight text-zinc-950">
                  {order.orderCode}
                </h1>
                <MaintenanceStatusBadge status={order.status} />
              </div>
              <p className="text-base font-semibold text-zinc-900">
                <span className="font-mono">{order.itemCode}</span> · {order.itemName}
                {order.targetType === 'MODEL_QUANTITY' ? (
                  <span
                    data-maintenance-detail-quantity={order.quantity}
                    className="ml-2 inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 align-middle text-[11px] font-bold text-sky-900"
                  >
                    {order.quantity} un.
                  </span>
                ) : null}
              </p>
              <p className="text-xs text-zinc-500">
                {order.targetType === 'CASE'
                  ? 'Case'
                  : order.targetType === 'MODEL_QUANTITY'
                    ? 'Equipamento por quantidade'
                    : 'Equipamento'}
                {order.categoryName ? ` · ${order.categoryName}` : ''} ·{' '}
                {order.unit?.name ?? 'Sem unidade'}
              </p>
              <p className="text-xs text-zinc-500">
                Origem: {originDescription}
              </p>
              <p className="text-xs text-zinc-500">
                Aberta em {formatDateTime(order.reportedAt)} por{' '}
                {order.reportedByName}
              </p>
            </div>
          </div>

          {canManage && !isClosed ? (
            <div className="flex min-w-0 flex-wrap gap-2">
              {order.status === 'OPEN' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => void handleStart()}
                  disabled={starting}
                >
                  {starting ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Wrench className="size-4" />
                  )}
                  Iniciar manutenção
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                className="rounded-full"
                onClick={() => {
                  setCloseMode('resolve');
                  setCloseNotes('');
                  setCloseError(null);
                }}
              >
                <CheckCircle2 className="size-4" />
                Concluir manutenção
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full border-rose-200 text-rose-700 hover:bg-rose-50"
                onClick={() => {
                  setCloseMode('discard');
                  setCloseNotes('');
                  setCloseError(null);
                }}
              >
                <XCircle className="size-4" />
                Baixar / Descartar
              </Button>
            </div>
          ) : null}
        </div>

        {isClosed ? (
          <div className="mt-4 rounded-2xl border border-zinc-200/80 bg-zinc-50 p-3.5 text-sm text-zinc-700">
            <p className="font-semibold">
              Ordem encerrada como{' '}
              {MAINTENANCE_STATUS_LABELS[order.status]}
              {order.resolvedByName
                ? ` por ${order.resolvedByName}`
                : ''}{' '}
              em {formatDateTime(order.resolvedAt)}.
            </p>
            {order.resolutionNotes ? (
              <p className="mt-1 text-xs text-zinc-600">
                Observação final: {order.resolutionNotes}
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="sv-surface min-w-0 space-y-4 rounded-3xl p-4 sm:p-5">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-zinc-950">
            Dados do atendimento
          </h2>
          <p className="text-xs text-zinc-500">
            Defina se a manutenção será feita pela equipe interna ou por uma
            assistência externa cadastrada em Pessoas.
          </p>
        </div>

        {formError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {formError}
          </div>
        ) : null}

        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <div className="min-w-0 space-y-1.5 sm:col-span-2">
            <Label htmlFor="detail-maintenance-type">Tipo de atendimento</Label>
            <Select
              id="detail-maintenance-type"
              value={formType}
              onChange={(event) =>
                setFormType(event.target.value as MaintenanceType)
              }
              disabled={!canEdit}
            >
              <option value="INTERNAL">Manutenção interna</option>
              <option value="EXTERNAL">Assistência externa</option>
            </Select>
          </div>

          {formType === 'EXTERNAL' ? (
            <>
              <div className="min-w-0 space-y-1.5 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="detail-provider">
                    Assistência externa (Pessoa PF ou PJ){' '}
                    <span className="text-destructive">*</span>
                  </Label>
                  <Link
                    to="/pessoas"
                    className="text-xs font-medium text-amber-700 underline"
                  >
                    Cadastrar em Pessoas
                  </Link>
                </div>
                <SearchableSelect
                  id="detail-provider"
                  value={formProvider?.id ?? null}
                  selectedOption={providerOption}
                  onChange={(_value, option) => {
                    setFormProvider(
                      (option?.meta as MaintenancePersonSummary | undefined) ?? null,
                    );
                  }}
                  disabled={!canEdit}
                  placeholder="Buscar pessoa por nome, CPF ou CNPJ..."
                  searchPlaceholder="Digite nome, CPF, CNPJ ou e-mail..."
                  loadOptions={async (query) => {
                    const people = await listMaintenanceProviders({
                      q: query || undefined,
                      limit: 30,
                    });
                    return {
                      options: people.map(personOption),
                      hasMore: people.length >= 30,
                    };
                  }}
                  renderOption={(option) => {
                    const person = option.meta as MaintenancePersonSummary;
                    return (
                      <span className="flex min-w-0 items-center justify-between gap-2">
                        <span className="min-w-0 truncate">{person.displayName}</span>
                        <Badge variant="outline" className="shrink-0">
                          {person.isPf ? 'PF' : ''}
                          {person.isPf && person.isPj ? '/' : ''}
                          {person.isPj ? 'PJ' : ''}
                        </Badge>
                      </span>
                    );
                  }}
                  emptyMessage="Nenhuma pessoa encontrada. Cadastre a assistência em Pessoas."
                  aria-label="Selecionar assistência externa"
                />
                {formProvider ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
                    <PersonProfileBadges person={formProvider} />
                    {formatPersonDocument(formProvider) ? (
                      <span>{formatPersonDocument(formProvider)}</span>
                    ) : null}
                    {formProvider.email ? <span>{formProvider.email}</span> : null}
                    {formProvider.phone ? <span>{formProvider.phone}</span> : null}
                  </div>
                ) : null}
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="detail-sent-at">Data de envio</Label>
                <DatePicker
                  id="detail-sent-at"
                  value={formSentAt}
                  onChange={setFormSentAt}
                  placeholder="Selecione a data"
                  allowClear
                  disabled={!canEdit}
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="detail-expected">Previsão de retorno</Label>
                <DatePicker
                  id="detail-expected"
                  value={formExpected}
                  onChange={setFormExpected}
                  placeholder="Selecione a data"
                  allowClear
                  disabled={!canEdit}
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="detail-returned-at">Data de retorno</Label>
                <DatePicker
                  id="detail-returned-at"
                  value={formReturnedAt}
                  onChange={setFormReturnedAt}
                  placeholder="Selecione a data"
                  allowClear
                  disabled={!canEdit}
                />
              </div>
            </>
          ) : (
            <div className="min-w-0 space-y-1.5 sm:col-span-2">
              <Label htmlFor="detail-technician">Responsável técnico</Label>
              <Input
                id="detail-technician"
                value={formTechnician}
                onChange={(event) => setFormTechnician(event.target.value)}
                disabled={!canEdit}
                maxLength={160}
                placeholder="Nome do técnico responsável"
              />
            </div>
          )}

          <div className="min-w-0 space-y-1.5 sm:col-span-2">
            <Label htmlFor="detail-cost-center">Central de custos</Label>
            <Select
              id="detail-cost-center"
              value={formCostCenterId}
              onChange={(event) => setFormCostCenterId(event.target.value)}
              disabled={!canEdit}
            >
              <option value="">Nenhuma central de custos definida</option>
              {(options?.costCenters ?? []).map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.name}
                  {unit.costCenterCode ? ` — ${unit.costCenterCode}` : ''}
                </option>
              ))}
            </Select>
          </div>

          <div className="min-w-0 space-y-1.5 sm:col-span-2">
            <Label htmlFor="detail-diagnosis">Diagnóstico / Serviço executado</Label>
            <Textarea
              id="detail-diagnosis"
              rows={3}
              value={formDiagnosis}
              onChange={(event) => setFormDiagnosis(event.target.value)}
              disabled={!canEdit}
              maxLength={4000}
              placeholder="Descreva o diagnóstico técnico e o serviço realizado..."
            />
          </div>
        </div>

        {canEdit ? (
          <div className="flex justify-end">
            <Button
              type="button"
              onClick={() => void handleSaveForm()}
              disabled={savingForm}
            >
              {savingForm ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {savingForm ? 'Salvando...' : 'Salvar atendimento'}
            </Button>
          </div>
        ) : null}
      </section>

      <section className="sv-surface min-w-0 space-y-4 rounded-3xl p-4 sm:p-5">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-zinc-950">
              Controle de custos da O.S.
            </h2>
            <p className="text-xs text-zinc-500">
              Peças, mão de obra, frete, diagnóstico e outros gastos vinculados
              à ordem de serviço.
            </p>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 px-4 py-2">
              <p className="text-[10px] font-semibold tracking-wide text-amber-800 uppercase">
                Custo total da O.S.
              </p>
              <p
                className="text-xl font-bold text-zinc-950"
                data-maintenance-total-cost="true"
              >
                {formatCurrencyCents(order.totalCostCents)}
              </p>
            </div>
            {canEdit ? (
              <Button
                type="button"
                size="sm"
                className="rounded-full"
                onClick={() => {
                  setEditingCost(null);
                  setCostDialogOpen(true);
                }}
                data-maintenance-add-cost="true"
              >
                <Plus className="size-4" />
                Adicionar custo
              </Button>
            ) : null}
          </div>
        </div>

        {order.costs.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-200 p-4 text-sm text-muted-foreground">
            Nenhum custo lançado nesta ordem de serviço.
          </p>
        ) : (
          <>
            <div className="hidden min-w-0 lg:block">
              <div className="sv-table-surface min-w-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-4">Data</TableHead>
                      <TableHead>Categoria</TableHead>
                      <TableHead className="min-w-48">Descrição</TableHead>
                      <TableHead>Fornecedor PF/PJ</TableHead>
                      <TableHead>Central de custos</TableHead>
                      <TableHead>Nota/Recibo</TableHead>
                      <TableHead className="text-right">Valor</TableHead>
                      <TableHead className="pr-4 text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {order.costs.map((cost) => (
                      <TableRow key={cost.id} data-maintenance-cost-row={cost.id}>
                        <TableCell className="pl-4 text-xs text-zinc-600">
                          {formatDateOnly(cost.costDate)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {MAINTENANCE_COST_CATEGORY_LABELS[cost.category]}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-72 text-sm text-zinc-900">
                          {cost.description}
                        </TableCell>
                        <TableCell>
                          {cost.supplier ? (
                            <span className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-700">
                              <span className="max-w-40 truncate">
                                {cost.supplier.displayName}
                              </span>
                              <PersonProfileBadges person={cost.supplier} />
                            </span>
                          ) : (
                            <span className="text-xs text-zinc-400">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-zinc-600">
                          {cost.costCenter?.name ?? '—'}
                        </TableCell>
                        <TableCell className="text-xs text-zinc-600">
                          {cost.invoiceNumber ?? '—'}
                        </TableCell>
                        <TableCell className="text-right text-sm font-semibold text-zinc-950">
                          {formatCurrencyCents(cost.amountCents)}
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          {canEdit ? (
                            <div className="flex justify-end gap-1">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setEditingCost(cost);
                                  setCostDialogOpen(true);
                                }}
                              >
                                <Pencil className="size-4" />
                                Editar
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-rose-700 hover:bg-rose-50"
                                onClick={() => setCostToDelete(cost)}
                              >
                                <Trash2 className="size-4" />
                                Excluir
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-zinc-400">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>

            <div className="grid min-w-0 gap-2 lg:hidden">
              {order.costs.map((cost) => (
                <article
                  key={cost.id}
                  className="min-w-0 rounded-2xl border border-zinc-200/80 bg-white p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-950">
                        {cost.description}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {formatDateOnly(cost.costDate)} ·{' '}
                        {MAINTENANCE_COST_CATEGORY_LABELS[cost.category]}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-bold text-zinc-950">
                      {formatCurrencyCents(cost.amountCents)}
                    </p>
                  </div>
                  <div className="mt-2 space-y-0.5 text-xs text-zinc-600">
                    {cost.supplier ? (
                      <p>
                        Fornecedor: {cost.supplier.displayName}{' '}
                        <PersonProfileBadges person={cost.supplier} />
                      </p>
                    ) : null}
                    {cost.costCenter ? (
                      <p>Central de custos: {cost.costCenter.name}</p>
                    ) : null}
                    {cost.invoiceNumber ? (
                      <p>Nota/Recibo: {cost.invoiceNumber}</p>
                    ) : null}
                  </div>
                  {canEdit ? (
                    <div className="mt-2 flex flex-wrap gap-1.5 border-t border-zinc-200/70 pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingCost(cost);
                          setCostDialogOpen(true);
                        }}
                      >
                        <Pencil className="size-4" />
                        Editar
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-rose-700 hover:bg-rose-50"
                        onClick={() => setCostToDelete(cost)}
                      >
                        <Trash2 className="size-4" />
                        Excluir
                      </Button>
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="sv-surface min-w-0 space-y-4 rounded-3xl p-4 sm:p-5">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-zinc-950">
            Histórico da O.S.
          </h2>
          <p className="text-xs text-zinc-500">
            Abertura, alterações, custos e encerramento com autor e data/hora.
          </p>
        </div>
        {order.logs.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma movimentação registrada.
          </p>
        ) : (
          <ol className="relative min-w-0 space-y-3 border-l border-zinc-200 pl-4">
            {order.logs.map((log) => (
              <li key={log.id} className="min-w-0">
                <span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full border-2 border-white bg-amber-500" />
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-zinc-900">
                    {log.summary}
                  </p>
                  <p className="flex items-center gap-1 text-[11px] text-zinc-500">
                    <Clock3 className="size-3" />
                    {formatDateTime(log.createdAt)}
                  </p>
                </div>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {log.actorName}
                  {log.details ? ` · ${log.details}` : ''}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <MaintenanceCostDialog
        open={costDialogOpen}
        onOpenChange={(open) => {
          setCostDialogOpen(open);
          if (!open) setEditingCost(null);
        }}
        order={order}
        cost={editingCost}
        options={options}
        onSaved={(updated) => {
          handleOrderUpdated(
            updated,
            editingCost
              ? 'Custo atualizado e total recalculado.'
              : 'Custo adicionado e total recalculado.',
          );
        }}
      />

      <ActionConfirmDialog
        open={Boolean(costToDelete)}
        onOpenChange={(open) => {
          if (!open) setCostToDelete(null);
        }}
        title="Excluir custo da O.S."
        description={
          costToDelete
            ? `O custo “${costToDelete.description}” (${formatCurrencyCents(costToDelete.amountCents)}) será removido e o total da O.S. recalculado.`
            : ''
        }
        confirmLabel="Excluir custo"
        tone="destructive"
        onConfirm={async () => {
          if (!costToDelete || !order) return;
          try {
            const updated = await deleteMaintenanceCost(order.id, costToDelete.id);
            handleOrderUpdated(updated, 'Custo excluído e total recalculado.');
            setCostToDelete(null);
          } catch (caught) {
            setError(getErrorMessage(caught));
          }
        }}
      />

      <Dialog
        open={Boolean(closeMode)}
        onOpenChange={(open) => {
          if (!closeSubmitting && !open) {
            setCloseMode(null);
            setCloseError(null);
          }
        }}
      >
        <DialogContent className="max-w-lg" data-maintenance-close-dialog={closeMode ?? ''}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {closeMode === 'resolve' ? (
                <CheckCircle2 className="size-5 text-emerald-600" />
              ) : (
                <AlertTriangle className="size-5 text-rose-600" />
              )}
              {closeMode === 'resolve'
                ? 'Concluir manutenção'
                : 'Baixar / Descartar item'}
            </DialogTitle>
            <DialogDescription>
              {closeMode === 'resolve'
                ? order.targetType === 'MODEL_QUANTITY'
                  ? `Ao concluir ${order.orderCode}, ${order.quantity} un. de ${order.itemName} voltam imediatamente para Disponível na Logística e no Armazém.`
                  : `Ao concluir ${order.orderCode}, ${order.itemCode} volta imediatamente para Disponível na Logística e no Armazém.`
                : order.targetType === 'MODEL_QUANTITY'
                  ? `Ao baixar ${order.orderCode}, ${order.quantity} un. de ${order.itemName} saem de circulação definitivamente e não voltam a ficar disponíveis na Logística.`
                  : `Ao baixar ${order.orderCode}, ${order.itemCode} sai de circulação definitivamente e não volta a ficar disponível na Logística.`}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {closeError ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                {closeError}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="maintenance-close-notes">
                {closeMode === 'resolve'
                  ? 'Observação final (opcional)'
                  : 'Motivo da baixa *'}
              </Label>
              <Textarea
                id="maintenance-close-notes"
                rows={3}
                value={closeNotes}
                onChange={(event) => setCloseNotes(event.target.value)}
                maxLength={3000}
                placeholder={
                  closeMode === 'resolve'
                    ? 'Ex.: Equipamento testado e aprovado após troca da fonte.'
                    : 'Descreva o motivo do descarte/baixa do item.'
                }
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCloseMode(null)}
              disabled={closeSubmitting}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant={closeMode === 'discard' ? 'destructive' : 'default'}
              onClick={() => void handleConfirmClose()}
              disabled={closeSubmitting}
            >
              {closeSubmitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : closeMode === 'resolve' ? (
                <CheckCircle2 className="size-4" />
              ) : (
                <XCircle className="size-4" />
              )}
              {closeSubmitting
                ? 'Salvando...'
                : closeMode === 'resolve'
                  ? 'Confirmar conclusão'
                  : 'Confirmar baixa'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
