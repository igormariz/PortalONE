import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  CrmOptionsResponse,
  CrmProductionFields,
  EventDetail,
  EventStatus,
  LogisticsEventSummary,
  Venue,
} from '@portalone/shared';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  Save,
  Trash2,
  Truck,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { useCanDeleteRecords } from '@/auth/use-permission';
import { PageHeader } from '@/components/page-header';
import { ProductionFieldsFields } from '@/components/crm/production-fields';
import { CONTRACT_STATUS_LABELS } from '@/components/contracts/contract-status-badge';
import { EventStatusBadges } from '@/components/events/event-status-badges';
import { EventTimelinePanel } from '@/components/events/event-timeline-panel';
import { LogisticsListStatusBadge } from '@/components/logistics/logistics-common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { useValidationAlert } from '@/components/ui/floating-alert';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DateTimePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import {
  changeEventStatus,
  createEventActivity,
  deleteEvent,
  fetchEventProjectDocumentBlob,
  getCrmOptions,
  getEvent,
  getLogisticsEvent,
  listVenues,
  updateEvent,
  updateEventLogisticsWindow,
} from '@/lib/resources';
import {
  formatCurrencyCents,
  formatDateTime,
  getErrorMessage,
} from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';

const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  PLANEJAMENTO: 'Planejamento',
  CONFIRMADO: 'Confirmado',
  EM_EXECUCAO: 'Em execução',
  FINALIZADO: 'Finalizado',
  CANCELADO: 'Cancelado',
};

function statusVariant(status: EventStatus) {
  if (status === 'FINALIZADO') return 'success' as const;
  if (status === 'CANCELADO') return 'destructive' as const;
  if (status === 'EM_EXECUCAO') return 'warning' as const;
  if (status === 'CONFIRMADO') return 'default' as const;
  return 'secondary' as const;
}

function toDateTimeLocal(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDateTimeLocal(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const { hasPermission } = useAuth();
  const canDeleteRecords = useCanDeleteRecords();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const canViewAll =
    hasPermission('crm:view_all') || hasPermission('settings:manage');
  const canReadCrm = ['crm:read', 'crm:manage', 'crm:view_all'].some(
    (permission) => hasPermission(permission),
  );
  const canReadLogistics = ['logistics:read', 'logistics:manage'].some(
    (permission) => hasPermission(permission),
  );

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [logisticsSummary, setLogisticsSummary] =
    useState<LogisticsEventSummary | null>(null);
  const [logisticsSummaryError, setLogisticsSummaryError] = useState<
    string | null
  >(null);
  const [options, setOptions] = useState<CrmOptionsResponse | null>(null);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [logisticsSaving, setLogisticsSaving] = useState(false);
  const [statusTarget, setStatusTarget] = useState<EventStatus | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [statusBusy, setStatusBusy] = useState(false);
  const [note, setNote] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);
  const [downloadBusy, setDownloadBusy] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    eventStartAt: '',
    eventEndAt: '',
    venueId: '',
    isTravel: false,
    eventTypeId: '',
    eventLineIds: [] as string[],
    ownerUserId: '',
    collaboratorUserIds: [] as string[],
    operationalNotes: '',
    production: {
      video: '',
      pisoLightWay: '',
      pixelLine: '',
      djPersonId: null,
      djName: '',
      djPersonType: null,
      vjPersonId: null,
      vjName: '',
      vjPersonType: null,
      bandPersonId: null,
      bandName: '',
      bandPersonType: null,
    } as CrmProductionFields,
  });
  const [logisticsForm, setLogisticsForm] = useState({
    departure: '',
    return: '',
  });

  const load = async (silent = false) => {
    if (!id) return;
    if (!silent) {
      setLoading(true);
      setError(null);
    }

    try {
      const detail = await getEvent(id);
      setEvent(detail);
      if (!silent) {
        setForm({
          name: detail.name,
          eventStartAt: toDateTimeLocal(detail.eventStartAt),
          eventEndAt: toDateTimeLocal(detail.eventEndAt),
          venueId: detail.venue.id,
          isTravel: detail.isTravel,
          eventTypeId: detail.eventType.id,
          eventLineIds: detail.eventLines.map((line) => line.id),
          ownerUserId: detail.owner.id,
          collaboratorUserIds: detail.collaborators.map((collaborator) => collaborator.id),
          operationalNotes: detail.operationalNotes ?? '',
          production: {
            video: detail.video ?? '',
            pisoLightWay: detail.pisoLightWay ?? '',
            pixelLine: detail.pixelLine ?? '',
            djPersonId: detail.djPersonId ?? null,
            djName: detail.djName ?? '',
            djPersonType: detail.djPersonType ?? null,
            vjPersonId: detail.vjPersonId ?? null,
            vjName: detail.vjName ?? '',
            vjPersonType: detail.vjPersonType ?? null,
            bandPersonId: detail.bandPersonId ?? null,
            bandName: detail.bandName ?? '',
            bandPersonType: detail.bandPersonType ?? null,
          },
        });
        setLogisticsForm({
          departure: toDateTimeLocal(detail.logisticsDepartureAt),
          return: toDateTimeLocal(detail.logisticsReturnAt),
        });
      }
    } catch (caughtError) {
      if (!silent) setError(getErrorMessage(caughtError));
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [id]);

  useRealtimeSubscription({
    domains: [
      'events',
      'equipment_lists',
      'logistics_team',
      'logistics_events',
      'contracts',
    ],
    onEvent: () => {
      void load(true);
    },
  });

  useEffect(() => {
    if (!id || !canReadLogistics) return;
    let active = true;
    setLogisticsSummaryError(null);
    void getLogisticsEvent(id)
      .then((response) => {
        if (active) setLogisticsSummary(response.event);
      })
      .catch((caught) => {
        if (active) setLogisticsSummaryError(getErrorMessage(caught));
      });
    return () => {
      active = false;
    };
  }, [id, canReadLogistics, event?.status]);

  useEffect(() => {
    if (!canReadCrm) return;
    void getCrmOptions().then(setOptions).catch(() => undefined);
  }, [canReadCrm]);

  useEffect(() => {
    void listVenues({ page: 1, pageSize: 100, q: undefined, isActive: true })
      .then((response) => setVenues(response.items))
      .catch(() => undefined);
  }, []);

  const isTerminal = event?.status === 'FINALIZADO' || event?.status === 'CANCELADO';
  const canEdit = Boolean(event?.canEdit) && !isTerminal;

  const ownerOptions = options?.owners ?? [];
  const eventTypes = options?.eventTypes ?? [];
  const eventLines = options?.eventLines ?? [];
  const collaboratorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const owner of ownerOptions) map.set(owner.id, owner.name);
    for (const collaborator of event?.collaborators ?? []) {
      map.set(collaborator.id, collaborator.name);
    }
    return map;
  }, [ownerOptions, event]);

  async function handleSaveDetails(formElement: HTMLFormElement) {
    if (!event || !canEdit) return;
    const issues = collectFormIssues(formElement, {
      fieldLabels: {
        name: 'Nome do evento',
        eventStartAt: 'Início do evento',
        eventEndAt: 'Término do evento',
        venueId: 'Local',
        eventTypeId: 'Tipo do evento',
      },
    });
    const start = fromDateTimeLocal(form.eventStartAt);
    const end = fromDateTimeLocal(form.eventEndAt);

    if (!start) {
      issues.push({
        fieldId: 'event-start',
        message: 'Informe o início do evento.',
      });
    }
    if (!end) {
      issues.push({
        fieldId: 'event-end',
        message: 'Informe o término do evento.',
      });
    }
    if (start && end && new Date(end) <= new Date(start)) {
      issues.push({
        fieldId: 'event-end',
        message: 'O término do evento deve ser posterior ao início.',
      });
    }

    if (validation.showIssues(issues, { form: formElement, title: 'Revise os dados do evento' })) {
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const updated = await updateEvent(event.id, {
        name: form.name.trim(),
        eventStartAt: start!,
        eventEndAt: end!,
        venueId: form.venueId,
        isTravel: form.isTravel,
        eventTypeId: form.eventTypeId,
        eventLineIds: form.eventLineIds,
        collaboratorUserIds: form.collaboratorUserIds,
        operationalNotes: form.operationalNotes.trim() || null,
        video: form.production.video.trim(),
        pisoLightWay: form.production.pisoLightWay.trim(),
        pixelLine: form.production.pixelLine.trim(),
        djPersonId: form.production.djPersonId,
        djName: form.production.djName,
        vjPersonId: form.production.vjPersonId,
        vjName: form.production.vjName,
        bandPersonId: form.production.bandPersonId,
        bandName: form.production.bandName,
        ...(canViewAll ? { ownerUserId: form.ownerUserId } : {}),
      });
      setEvent(updated);
      setForm((current) => ({
        ...current,
        production: {
          video: updated.video ?? '',
          pisoLightWay: updated.pisoLightWay ?? '',
          pixelLine: updated.pixelLine ?? '',
          djPersonId: updated.djPersonId ?? null,
          djName: updated.djName ?? '',
          djPersonType: updated.djPersonType ?? null,
          vjPersonId: updated.vjPersonId ?? null,
          vjName: updated.vjName ?? '',
          vjPersonType: updated.vjPersonType ?? null,
          bandPersonId: updated.bandPersonId ?? null,
          bandName: updated.bandName ?? '',
          bandPersonType: updated.bandPersonType ?? null,
        },
      }));
      setNotice('Dados operacionais do evento atualizados.');
    } catch (caughtError) {
      const shown = validation.showApiValidationError(caughtError, {
        form: formElement,
        title: 'Não foi possível salvar o evento',
      });
      if (!shown) setError(getErrorMessage(caughtError));
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveLogistics(formElement: HTMLFormElement) {
    if (!event || !canEdit) return;
    const issues = collectFormIssues(formElement);
    const departure = fromDateTimeLocal(logisticsForm.departure);
    const returnAt = fromDateTimeLocal(logisticsForm.return);

    if ((departure === null) !== (returnAt === null)) {
      issues.push({
        fieldId: 'event-logistics-departure',
        message: 'Informe saída e retorno juntos, ou limpe os dois campos.',
      });
    } else if (departure && returnAt && new Date(returnAt) <= new Date(departure)) {
      issues.push({
        fieldId: 'event-logistics-return',
        message: 'O retorno ao armazém deve ser posterior à saída.',
      });
    }

    if (validation.showIssues(issues, { form: formElement, title: 'Janela logística inválida' })) {
      return;
    }

    setLogisticsSaving(true);
    setError(null);
    setNotice(null);

    try {
      const updated = await updateEventLogisticsWindow(event.id, {
        logisticsDepartureAt: departure,
        logisticsReturnAt: returnAt,
      });
      setEvent(updated);
      setNotice(
        departure && returnAt
          ? 'Janela logística atualizada.'
          : 'Janela logística limpa.',
      );
    } catch (caughtError) {
      const shown = validation.showApiValidationError(caughtError, {
        form: formElement,
        title: 'Não foi possível salvar a janela logística',
      });
      if (!shown) {
        const message = getErrorMessage(caughtError);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível salvar a janela logística',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setLogisticsSaving(false);
    }
  }

  async function handleStatusChange() {
    if (!event || !statusTarget) return;
    if (statusTarget === 'CANCELADO' && !statusReason.trim()) {
      validation.showIssues(
        [{ fieldId: 'event-status-reason', message: 'Informe o motivo do cancelamento.' }],
        { title: 'Motivo obrigatório' },
      );
      return;
    }

    setStatusBusy(true);
    setError(null);

    try {
      const updated = await changeEventStatus(event.id, {
        status: statusTarget,
        reason: statusReason.trim() || null,
      });
      setEvent(updated);
      setStatusTarget(null);
      setStatusReason('');
      setNotice(`Status alterado para ${EVENT_STATUS_LABELS[statusTarget]}.`);
    } catch (caughtError) {
      const shown = validation.showApiValidationError(caughtError, {
        title: 'Não foi possível alterar o status',
      });
      if (!shown) setError(getErrorMessage(caughtError));
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleAddNote(formElement: HTMLFormElement) {
    if (!event || !canEdit) return;
    const issues = collectFormIssues(formElement, {
      fieldLabels: { note: 'Anotação operacional' },
    });
    if (note.trim().length < 2) {
      issues.push({ fieldId: 'event-note', message: 'Escreva a anotação operacional.' });
    }
    if (validation.showIssues(issues, { form: formElement, title: 'Anotação inválida' })) {
      return;
    }

    setNoteBusy(true);
    setError(null);

    try {
      const updated = await createEventActivity(event.id, { body: note.trim() });
      setEvent(updated);
      setNote('');
      setNotice('Anotação operacional adicionada à timeline.');
    } catch (caughtError) {
      const shown = validation.showApiValidationError(caughtError);
      if (!shown) setError(getErrorMessage(caughtError));
    } finally {
      setNoteBusy(false);
    }
  }

  async function handleDownloadProject(documentId: string, filename: string) {
    if (!event) return;
    setDownloadBusy(documentId);
    setError(null);

    try {
      const blob = await fetchEventProjectDocumentBlob(event.id, documentId);
      downloadBlob(blob, filename);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setDownloadBusy(null);
    }
  }

  function toggleLine(lineId: string) {
    setForm((current) => ({
      ...current,
      eventLineIds: current.eventLineIds.includes(lineId)
        ? current.eventLineIds.filter((id) => id !== lineId)
        : [...current.eventLineIds, lineId],
    }));
  }

  function addCollaborator(userId: string) {
    if (!userId) return;
    setForm((current) => ({
      ...current,
      collaboratorUserIds: current.collaboratorUserIds.includes(userId)
        ? current.collaboratorUserIds
        : [...current.collaboratorUserIds, userId],
    }));
  }

  if (loading && !event) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Carregando evento...
      </div>
    );
  }

  if (!event) {
    return (
      <Card className="items-center justify-center py-12 text-center">
        <p className="text-sm font-medium">Evento não encontrado</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={() => navigate('/eventos')}>
          <ArrowLeft className="size-4" />
          Voltar para Eventos
        </Button>
      </Card>
    );
  }

  const contract = event.contractSummary;
  const leadCanOpen = ['crm:read', 'crm:manage', 'crm:view_all'].some((permission) =>
    hasPermission(permission),
  );

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        eyebrow="OPERAÇÃO DE EVENTOS"
        title={event.name}
        description={`${event.eventCode} · ${event.eventType.name} · ${event.leadSummary.leadCode}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => navigate('/eventos')}>
              <ArrowLeft className="size-4" />
              Voltar
            </Button>
            {leadCanOpen ? (
              <Button asChild variant="outline">
                <Link to={`/crm?leadId=${event.leadId}`}>
                  <ExternalLink className="size-4" />
                  Abrir lead
                </Link>
              </Button>
            ) : null}
            {canDeleteRecords ? (
              <Button
                type="button"
                variant="outline"
                data-delete-record-button="true"
                onClick={() => setConfirmDeleteOpen(true)}
                className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
              >
                <Trash2 className="size-4" />
                Excluir evento
              </Button>
            ) : null}
          </div>
        }
      />

      {error ? (
        <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="size-4" />
            Recarregar
          </Button>
        </div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}
      {isTerminal ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Este evento está {EVENT_STATUS_LABELS[event.status]} e não pode mais ser editado.
        </div>
      ) : null}

      <Card className="sv-spotlight-cone gap-0 rounded-3xl p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-950">
              {event.eventCode}
            </span>
            <Badge variant={statusVariant(event.status)}>
              {EVENT_STATUS_LABELS[event.status]}
            </Badge>
            <EventStatusBadges summary={event.statusSummary} compact />
            {event.isTravel ? <Badge variant="warning">Viagem</Badge> : null}
            {contract ? (
              <Badge
                variant={
                  contract.status === 'ASSINADO' ||
                  contract.status === 'AGUARDANDO_APROVACAO' ||
                  contract.status === 'APROVADO_AGUARDANDO_ASSINATURA'
                    ? 'success'
                    : 'warning'
                }
              >
                Contrato {contract.contractNumber}
              </Badge>
            ) : (
              <Badge variant="warning">Aguardando contrato</Badge>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {event.allowedNextStatuses
              .filter((nextStatus) => nextStatus !== 'CONFIRMADO')
              .map((nextStatus) => (
              <Button
                key={nextStatus}
                type="button"
                size="sm"
                variant={nextStatus === 'CANCELADO' ? 'destructive' : 'default'}
                onClick={() => {
                  setStatusTarget(nextStatus);
                  setStatusReason('');
                }}
                disabled={!canEdit}
              >
                {nextStatus === 'CANCELADO'
                  ? 'Cancelar evento'
                  : nextStatus === 'FINALIZADO'
                    ? 'Finalizar evento'
                    : nextStatus === 'EM_EXECUCAO'
                      ? 'Iniciar execução'
                      : `Mover para ${EVENT_STATUS_LABELS[nextStatus]}`}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="gap-0 p-4 xl:col-span-2">
          <div className="flex items-center gap-2">
            <Truck className="size-4 text-amber-600" />
            <h2 className="text-base font-semibold">Janela logística</h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Saída e retorno do armazém definidos pela Logística. A reserva física de
            equipamentos usa esta janela para bloquear sobreposições entre eventos.
          </p>

          <form
            className="mt-4 space-y-3"
            noValidate
            onSubmit={(formEvent: FormEvent<HTMLFormElement>) => {
              formEvent.preventDefault();
              void handleSaveLogistics(formEvent.currentTarget);
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="event-logistics-departure">Saída do armazém</Label>
                <DateTimePicker
                  id="event-logistics-departure"
                  value={logisticsForm.departure}
                  onChange={(value) =>
                    setLogisticsForm((current) => ({
                      ...current,
                      departure: value,
                    }))
                  }
                  placeholder="Selecione a saída"
                  disabled={!canEdit}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="event-logistics-return">Retorno ao armazém</Label>
                <DateTimePicker
                  id="event-logistics-return"
                  value={logisticsForm.return}
                  onChange={(value) =>
                    setLogisticsForm((current) => ({
                      ...current,
                      return: value,
                    }))
                  }
                  placeholder="Selecione o retorno"
                  disabled={!canEdit}
                />
              </div>
            </div>

            {event.logisticsDepartureAt && event.logisticsReturnAt ? (
              <p className="text-xs text-muted-foreground">
                Janela atual: {formatDateTime(event.logisticsDepartureAt)} →{' '}
                {formatDateTime(event.logisticsReturnAt)}
                {event.logisticsWindowUpdatedBy
                  ? ` · Atualizada por ${event.logisticsWindowUpdatedBy.name}`
                  : ''}
                {event.logisticsWindowUpdatedAt
                  ? ` em ${formatDateTime(event.logisticsWindowUpdatedAt)}`
                  : ''}
              </p>
            ) : (
              <Badge variant="warning">Aguardando definição pela Logística</Badge>
            )}

            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" disabled={!canEdit || logisticsSaving}>
                {logisticsSaving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Salvar janela logística
              </Button>
            </div>
          </form>
        </Card>

        <Card className="gap-0 p-4">
          <h2 className="text-base font-semibold">Contrato e projeto de venda</h2>
          <div className="mt-3 space-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">Lead {event.leadSummary.leadCode}</Badge>
              {event.leadSummary.approvedBudgetValueCents !== null ? (
                <Badge variant="secondary">
                  {formatCurrencyCents(event.leadSummary.approvedBudgetValueCents)}
                </Badge>
              ) : null}
            </div>
            {contract ? (
              <div className="space-y-1">
                <p className="font-mono text-xs">{contract.contractNumber}</p>
                <p className="text-xs text-muted-foreground">
                  Status: {CONTRACT_STATUS_LABELS[contract.status]}
                  {contract.signedAt
                    ? ` · assinado em ${formatDateTime(contract.signedAt)}`
                    : contract.approvedForSignatureAt
                      ? ` · aprovado para assinatura em ${formatDateTime(
                          contract.approvedForSignatureAt,
                        )}`
                      : ''}
                </p>
                {contract.canView ? (
                  <Button asChild variant="outline" size="sm">
                    <Link to={`/contratos/${contract.id}`}>
                      <FileText className="size-4" />
                      Abrir contrato
                    </Link>
                  </Button>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Aguardando contrato no Adm/Financeiro.
              </p>
            )}

            <div className="border-t border-border/60 pt-2">
              <p className="text-xs font-medium">Projeto de venda (CRM)</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Arquivos de projeto comercial anexados na etapa de venda (CRM). O
                projeto técnico operacional será gerenciado em fluxo próprio.
              </p>
              {event.projectDocuments.length === 0 ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Nenhum projeto de venda anexado no CRM.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {event.projectDocuments.map((document) => (
                    <div
                      key={document.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border/60 p-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium">
                          {document.originalFilename}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          v{String(document.versionNumber).padStart(2, '0')} ·{' '}
                          {formatDateTime(document.createdAt)}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Baixar projeto de venda ${document.originalFilename}`}
                        onClick={() =>
                          void handleDownloadProject(
                            document.id,
                            document.originalFilename,
                          )
                        }
                        disabled={downloadBusy === document.id}
                      >
                        {downloadBusy === document.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Download className="size-4" />
                        )}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>

      <Card className="gap-0 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Dados operacionais</h2>
          {event.eventComplexity ? (
            <Badge
              variant="outline"
              data-event-complexity="true"
              className="gap-1 border-amber-200/80 bg-amber-50/60 text-amber-950"
            >
              Complexidade do evento:
              <span className="font-semibold">{event.eventComplexity.name}</span>
            </Badge>
          ) : null}
        </div>
        <form
          className="mt-4 space-y-4"
          noValidate
          onSubmit={(formEvent: FormEvent<HTMLFormElement>) => {
            formEvent.preventDefault();
            void handleSaveDetails(formEvent.currentTarget);
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="event-name">Nome do evento *</Label>
              <Input
                id="event-name"
                required
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                disabled={!canEdit}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="event-start">Início do evento *</Label>
              <DateTimePicker
                id="event-start"
                value={form.eventStartAt}
                onChange={(value) =>
                  setForm((current) => ({ ...current, eventStartAt: value }))
                }
                placeholder="Selecione o início"
                required
                allowClear={false}
                disabled={!canEdit}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="event-end">Término do evento *</Label>
              <DateTimePicker
                id="event-end"
                value={form.eventEndAt}
                onChange={(value) =>
                  setForm((current) => ({ ...current, eventEndAt: value }))
                }
                placeholder="Selecione o término"
                required
                allowClear={false}
                disabled={!canEdit}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="event-venue">Local *</Label>
              <SearchableSelect
                id="event-venue"
                value={form.venueId || null}
                onChange={(value) => {
                  const nextVenueId = value ?? '';
                  const selectedVenue = venues.find(
                    (venue) => venue.id === nextVenueId,
                  );
                  setForm((current) => ({
                    ...current,
                    venueId: nextVenueId,
                    ...(selectedVenue
                      ? { isTravel: selectedVenue.isTravel }
                      : {}),
                  }));
                }}
                placeholder="Selecione o local"
                searchPlaceholder="Buscar local..."
                options={venues.map((venue) => ({
                  value: venue.id,
                  label: venue.name,
                }))}
                disabled={!canEdit}
              />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200/70 bg-amber-50/40 p-3 sm:col-span-2">
              <div>
                <Label
                  htmlFor="event-is-travel"
                  className="text-sm font-medium"
                >
                  Evento é viagem
                </Label>
                <p className="text-xs text-muted-foreground">
                  Quando marcado, o evento é tratado como viagem. O valor é
                  pré-preenchido pelo local ao trocar o endereço.
                </p>
              </div>
              <Switch
                id="event-is-travel"
                checked={form.isTravel}
                onCheckedChange={(checked) =>
                  setForm((current) => ({ ...current, isTravel: checked }))
                }
                disabled={!canEdit}
                aria-label="Evento é viagem"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="event-type">Tipo de evento *</Label>
              <Select
                id="event-type"
                value={form.eventTypeId}
                onChange={(event) =>
                  setForm((current) => ({ ...current, eventTypeId: event.target.value }))
                }
                disabled={!canEdit}
              >
                <option value="">Selecione o tipo</option>
                {eventTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </Select>
            </div>
            {canViewAll ? (
              <div className="space-y-1.5">
                <Label htmlFor="event-owner">Produtor responsável</Label>
                <SearchableSelect
                  id="event-owner"
                  value={form.ownerUserId || null}
                  onChange={(value) =>
                    setForm((current) => ({ ...current, ownerUserId: value ?? '' }))
                  }
                  placeholder="Selecione o produtor"
                  searchPlaceholder="Buscar produtor..."
                  options={ownerOptions.map((owner) => ({
                    value: owner.id,
                    label: owner.name,
                  }))}
                  disabled={!canEdit}
                />
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label>Linhas do evento</Label>
            <div className="flex flex-wrap gap-2">
              {eventLines.map((line) => {
                const selected = form.eventLineIds.includes(line.id);
                return (
                  <button
                    key={line.id}
                    type="button"
                    onClick={() => toggleLine(line.id)}
                    disabled={!canEdit}
                    className={
                      selected
                        ? 'min-h-9 rounded-full border border-primary bg-primary/10 px-3 text-xs font-medium text-primary'
                        : 'min-h-9 rounded-full border border-border px-3 text-xs text-muted-foreground hover:bg-muted disabled:opacity-50'
                    }
                  >
                    {line.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Colaboradores (Colab)</Label>
            <div className="flex flex-wrap gap-2">
              {form.collaboratorUserIds.map((userId) => (
                <Badge key={userId} variant="outline" className="gap-1">
                  {collaboratorMap.get(userId) ?? 'Colaborador'}
                  {canEdit ? (
                    <button
                      type="button"
                      className="ml-1 text-muted-foreground hover:text-red-600"
                      onClick={() =>
                        setForm((current) => ({
                          ...current,
                          collaboratorUserIds: current.collaboratorUserIds.filter(
                            (item) => item !== userId,
                          ),
                        }))
                      }
                      aria-label="Remover colaborador"
                    >
                      ×
                    </button>
                  ) : null}
                </Badge>
              ))}
            </div>
            {canEdit ? (
              <SearchableSelect
                value={null}
                onChange={(value) => {
                  if (value) addCollaborator(value);
                }}
                placeholder="Adicionar colaborador..."
                searchPlaceholder="Buscar colaborador..."
                options={ownerOptions
                  .filter(
                    (owner) =>
                      owner.id !== form.ownerUserId &&
                      !form.collaboratorUserIds.includes(owner.id),
                  )
                  .map((owner) => ({
                    value: owner.id,
                    label: owner.name,
                  }))}
                aria-label="Adicionar colaborador"
              />
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="event-notes">Observações operacionais / briefing técnico</Label>
            <Textarea
              id="event-notes"
              rows={4}
              maxLength={5000}
              value={form.operationalNotes}
              onChange={(event) =>
                setForm((current) => ({ ...current, operationalNotes: event.target.value }))
              }
              disabled={!canEdit}
            />
          </div>

          <div
            data-event-production-section="true"
            className="min-w-0 space-y-3 rounded-2xl border border-amber-200/70 bg-[#faf9f6]/80 p-4"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-zinc-900">
                Técnica &amp; Atrações
              </p>
              <p className="mt-0.5 text-xs leading-5 text-zinc-500">
                Vídeo, PISO LIGHT WAY, PIXEL LINE, DJ, VJ e Banda deste evento.
              </p>
            </div>
            <ProductionFieldsFields
              value={form.production}
              onChange={(productionPatch) =>
                setForm((current) => ({
                  ...current,
                  production: { ...current.production, ...productionPatch },
                }))
              }
              disabled={!canEdit}
              idPrefix="event"
              personLayout="responsive"
            />
          </div>

          {canEdit ? (
            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                Salvar alterações
              </Button>
            </div>
          ) : null}
        </form>
      </Card>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="gap-0 p-4 xl:col-span-2">
          <h2 className="text-base font-semibold">Timeline do evento</h2>
          <form
            className="mt-3 space-y-2"
            noValidate
            onSubmit={(formEvent: FormEvent<HTMLFormElement>) => {
              formEvent.preventDefault();
              void handleAddNote(formEvent.currentTarget);
            }}
          >
            <Label htmlFor="event-note">Nova anotação operacional</Label>
            <Textarea
              id="event-note"
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              disabled={!canEdit}
              placeholder="Recados entre produção e logística..."
            />
            {canEdit ? (
              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={noteBusy}>
                  {noteBusy ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                  Adicionar anotação
                </Button>
              </div>
            ) : null}
          </form>

          <div className="mt-4 space-y-2">
            {event.activities.map((activity) => (
              <div key={activity.id} className="rounded-lg border border-border/60 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">{activity.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {activity.kind} · {formatDateTime(activity.createdAt)}
                      {activity.createdBy ? ` · ${activity.createdBy.name}` : ''}
                    </p>
                  </div>
                  <Badge variant="muted">#{activity.seq}</Badge>
                </div>
                {activity.body ? (
                  <p className="mt-2 whitespace-pre-line text-xs text-muted-foreground">
                    {activity.body}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </Card>

        <Card className="sv-spotlight-cone gap-0 self-start rounded-3xl p-5">
          <div className="flex flex-col gap-3">
            <div>
              <p className="sv-eyebrow">INTEGRAÇÃO ARMAZÉM &amp; LOGÍSTICA</p>
              <h2 className="mt-1 text-base font-bold text-zinc-900">
                Equipamentos &amp; Logística
              </h2>
              <p className="mt-1 text-xs leading-5 text-zinc-600">
                Resumo vivo das demandas, reservas, expedição e retorno deste evento.
              </p>
            </div>
            {canReadLogistics ? (
              <Button asChild variant="outline" size="sm" className="shrink-0">
                <Link to={`/logistica/eventos/${event.id}`}>
                  <Truck className="size-4" />
                  Abrir na Logística
                </Link>
              </Button>
            ) : null}
          </div>

          {canReadLogistics ? (
            logisticsSummaryError ? (
              <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {logisticsSummaryError}
              </p>
            ) : logisticsSummary ? (
              <>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {[
                    {
                      label: 'Demandados',
                      value: logisticsSummary.counts.demandedUnits,
                    },
                    {
                      label: 'Alocados',
                      value: logisticsSummary.counts.allocatedUnits,
                    },
                    {
                      label: 'Em campo',
                      value: logisticsSummary.counts.checkedOutUnits,
                    },
                    {
                      label: 'Devolvidos',
                      value: logisticsSummary.counts.returnedUnits,
                    },
                    {
                      label: 'Avariados',
                      value: logisticsSummary.counts.damagedUnits,
                    },
                  ].map((item, index) => (
                    <div
                      key={item.label}
                      className={
                        index === 4
                          ? 'col-span-2 rounded-lg border border-border/70 bg-muted/10 p-2.5'
                          : 'rounded-lg border border-border/70 bg-muted/10 p-2.5'
                      }
                    >
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {item.label}
                      </p>
                      <p className="mt-1 text-lg font-semibold leading-none">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="mt-4">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span>
                      Alocados {logisticsSummary.counts.allocatedUnits}/
                      {logisticsSummary.counts.demandedUnits}
                    </span>
                    <span>
                      {logisticsSummary.counts.demandedUnits > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (logisticsSummary.counts.allocatedUnits /
                                logisticsSummary.counts.demandedUnits) *
                                100,
                            ),
                          )
                        : 0}
                      %
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{
                        width: `${
                          logisticsSummary.counts.demandedUnits > 0
                            ? Math.min(
                                100,
                                Math.round(
                                  (logisticsSummary.counts.allocatedUnits /
                                    logisticsSummary.counts.demandedUnits) *
                                    100,
                                ),
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <LogisticsListStatusBadge
                    status={logisticsSummary.logisticsListStatus}
                  />
                  {logisticsSummary.logisticsListSentAt &&
                  logisticsSummary.logisticsListUpdatedAt &&
                  new Date(logisticsSummary.logisticsListUpdatedAt).getTime() >
                    new Date(logisticsSummary.logisticsListSentAt).getTime() ? (
                    <Badge variant="warning">Revisada após envio</Badge>
                  ) : null}
                </div>
                <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Truck className="size-3" />
                  {logisticsSummary.logisticsDepartureAt &&
                  logisticsSummary.logisticsReturnAt
                    ? `Armazém: ${formatDateTime(
                        logisticsSummary.logisticsDepartureAt,
                      )} → ${formatDateTime(logisticsSummary.logisticsReturnAt)}`
                    : 'Janela logística pendente'}
                </p>
              </>
            ) : (
              <p className="mt-4 text-xs text-muted-foreground">
                Carregando resumo da logística...
              </p>
            )
          ) : (
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              Seu perfil não possui acesso ao módulo de Logística. A janela
              logística continua disponível acima para a produção do evento.
            </p>
          )}
        </Card>

      </div>

      <EventTimelinePanel
        eventId={event.id}
        refreshKey={`${event.updatedAt}-${event.status}-${event.fieldStatus ?? ''}-${event.activities.length}`}
      />

      <Dialog
        open={Boolean(statusTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setStatusTarget(null);
            setStatusReason('');
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {statusTarget === 'CANCELADO'
                ? 'Cancelar evento'
                : statusTarget === 'FINALIZADO'
                  ? 'Finalizar evento'
                  : statusTarget === 'EM_EXECUCAO'
                    ? 'Iniciar execução'
                    : 'Alterar status do evento'}
            </DialogTitle>
            <DialogDescription>
              {statusTarget
                ? `O status será alterado de ${EVENT_STATUS_LABELS[event.status]} para ${
                    EVENT_STATUS_LABELS[statusTarget]
                  }.`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {statusTarget === 'CANCELADO' ? (
              <div className="space-y-1.5">
                <Label htmlFor="event-status-reason">Motivo do cancelamento *</Label>
                <Textarea
                  id="event-status-reason"
                  rows={3}
                  value={statusReason}
                  onChange={(event) => setStatusReason(event.target.value)}
                  maxLength={2000}
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {statusTarget === 'FINALIZADO'
                  ? 'Confirme a finalização deste evento.'
                  : 'Confirme o início da execução deste evento.'}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setStatusTarget(null)}
              disabled={statusBusy}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant={statusTarget === 'CANCELADO' ? 'destructive' : 'default'}
              onClick={() => void handleStatusChange()}
              disabled={statusBusy}
            >
              {statusBusy ? <Loader2 className="size-4 animate-spin" /> : null}
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDeleteDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        entityLabel="evento"
        itemName={event.name}
        itemCode={event.eventCode}
        itemDetails={event.client.displayName}
        warningText="Esta ação é permanente. Demandas e alocações não retiradas serão removidas com segurança (eventos com equipamentos em campo são bloqueados) e a exclusão ficará registrada na Auditoria."
        onConfirm={async () => {
          await deleteEvent(event.id);
          navigate('/eventos', { replace: true });
        }}
      />
    </div>
  );
}
