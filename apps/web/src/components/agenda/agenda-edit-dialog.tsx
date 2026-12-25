import { useEffect, useRef, useState, type ReactNode } from 'react';
import type {
  CrmLeadUpdateRequest,
  CrmOptionsResponse,
  CrmPersonSummary,
  CrmProductionFields,
  CrmVenueSummary,
  EventDetail,
  EventStatus,
  EventUpdateRequest,
  PersonListItem,
  Venue,
} from '@portalone/shared';
import {
  Building2,
  CalendarClock,
  Check,
  FileText,
  Loader2,
  MapPin,
  MessageSquarePlus,
  Plus,
  Save,
  Sparkles,
  UserRound,
  Users,
} from 'lucide-react';
import { CrmPersonPicker, CrmVenuePicker } from '@/components/crm/pickers';
import {
  ProductionFieldsFields,
  productionFieldsFromRecord,
} from '@/components/crm/production-fields';
import { UserMultiSelect } from '@/components/crm/user-multi-select';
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
import { DateTimePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { getErrorMessage } from '@/lib/format';
import {
  centsFromCurrencyInput,
  currencyInputFromCents,
  digitsOnly,
} from '@/lib/masks';
import {
  changeEventStatus,
  fetchCrmLeadDocumentBlob,
  fetchEventProjectDocumentBlob,
  getAgendaEvent,
  getAgendaLead,
  updateAgendaEvent,
  updateAgendaLead,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

export type AgendaEditTarget = {
  sourceType: 'EVENT' | 'LEAD';
  sourceId: string;
  rowKey: string;
};

type AgendaSectionId =
  | 'evento'
  | 'comercial'
  | 'cliente'
  | 'parceiros'
  | 'observacoes'
  | 'documentos';

const SECTION_SHORTCUTS: Array<{ id: AgendaSectionId; label: string }> = [
  { id: 'evento', label: 'Evento' },
  { id: 'comercial', label: 'Comercial' },
  { id: 'cliente', label: 'Cliente' },
  { id: 'parceiros', label: 'Assessoria & Local' },
  { id: 'observacoes', label: 'Observações' },
  { id: 'documentos', label: 'Documentos' },
];

const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  PLANEJAMENTO: 'Planejamento',
  CONFIRMADO: 'Confirmado',
  EM_EXECUCAO: 'Em execução',
  FINALIZADO: 'Finalizado',
  CANCELADO: 'Cancelado',
};

type DocumentItem = {
  id: string;
  kind: 'BUDGET' | 'PROJECT';
  versionNumber: number;
  originalFilename: string;
  notes: string | null;
  isApproved: boolean;
  createdAt: string;
};

type AgendaFormState = {
  name: string;
  eventTypeId: string;
  eventComplexityId: string;
  startDateTime: string;
  originalDateKey: string;
  durationHours: string;
  durationMinutes: string;
  eventLineIds: string[];
  status: EventStatus | '';
  cancellationReason: string;
  coordinatorUserId: string;
  leadSourceId: string;
  clientBudgetCents: number | null;
  contractPartyType: string;
  ownerUserId: string;
  collaboratorUserIds: string[];
  notes: string;
  production: CrmProductionFields;
  documents: DocumentItem[];
};

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function toDateTimeLocal(value: string | Date | null): string {
  if (!value) return '';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(
    date.getDate(),
  )}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function dateKeyFromLocal(value: string): string {
  return value.slice(0, 10);
}

function eventClientToSummary(
  client: EventDetail['client'],
): CrmPersonSummary {
  return {
    id: client.id,
    displayName: client.displayName,
    isPf: client.partyType === 'PF',
    isPj: client.partyType === 'PJ',
    cpf: null,
    cnpj: null,
    email: client.email,
    phones: [],
  };
}

function simplePersonToSummary(person: {
  id: string;
  displayName: string;
}): CrmPersonSummary {
  return {
    id: person.id,
    displayName: person.displayName,
    isPf: false,
    isPj: false,
    cpf: null,
    cnpj: null,
    email: null,
    phones: [],
  };
}

function eventVenueToSummary(venue: EventDetail['venue']): CrmVenueSummary {
  return {
    id: venue.id,
    name: venue.name,
    cityName: venue.address.cityName,
    stateUf: venue.address.stateUf,
  };
}

function durationParts(minutes: number | null | undefined): {
  hours: string;
  minutes: string;
} {
  if (!minutes || minutes <= 0) return { hours: '', minutes: '' };
  return {
    hours: String(Math.floor(minutes / 60)),
    minutes: String(minutes % 60),
  };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function SectionCard({
  sectionId,
  domId,
  activeSection,
  icon: Icon,
  title,
  description,
  children,
}: {
  sectionId: AgendaSectionId;
  domId?: string;
  activeSection: AgendaSectionId;
  icon: typeof FileText;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const highlighted = activeSection === sectionId;
  return (
    <section
      id={domId ?? `agenda-edit-section-${sectionId}`}
      data-agenda-edit-section={sectionId}
      data-section-highlighted={highlighted ? 'true' : undefined}
      className={cn(
        'min-w-0 rounded-2xl border border-black/[0.07] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-[border-color,box-shadow] sm:p-5',
        highlighted &&
          'border-amber-300/80 ring-2 ring-amber-400/25 shadow-[0_12px_30px_-18px_rgba(245,158,11,0.52)]',
      )}
    >
      <div className="flex items-start gap-3 border-b border-zinc-100 pb-4">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-amber-50 text-amber-700">
          <Icon className="size-4" />
        </div>
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold tracking-tight text-zinc-900">
            {title}
          </h3>
          {description ? (
            <p className="mt-0.5 text-xs leading-5 text-zinc-500">
              {description}
            </p>
          ) : null}
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function AgendaEditDialog({
  open,
  target,
  options,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  target: AgendaEditTarget | null;
  options: CrmOptionsResponse | null;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [form, setForm] = useState<AgendaFormState | null>(null);
  const [clientSelected, setClientSelected] = useState<
    PersonListItem | CrmPersonSummary | null
  >(null);
  const [agencySelected, setAgencySelected] = useState<
    PersonListItem | CrmPersonSummary | null
  >(null);
  const [venueSelected, setVenueSelected] = useState<
    CrmVenueSummary | Venue | null
  >(null);
  const [originalEventStatus, setOriginalEventStatus] =
    useState<EventStatus | null>(null);
  const [allowedNextStatuses, setAllowedNextStatuses] = useState<
    EventStatus[]
  >([]);
  const [activeSection, setActiveSection] =
    useState<AgendaSectionId>('evento');
  const [downloadBusyId, setDownloadBusyId] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const targetType = target?.sourceType;
  const targetId = target?.sourceId;

  useEffect(() => {
    if (!open || !targetType || !targetId) return;
    let active = true;
    setLoading(true);
    setLoadError(null);
    setSaveError(null);
    setForm(null);
    setClientSelected(null);
    setAgencySelected(null);
    setVenueSelected(null);
    setActiveSection('evento');
    setAllowedNextStatuses([]);

    const promise =
      targetType === 'EVENT'
        ? getAgendaEvent(targetId).then((detail) => ({ kind: 'EVENT' as const, detail }))
        : getAgendaLead(targetId).then((detail) => ({ kind: 'LEAD' as const, detail }));

    void promise
      .then((loaded) => {
        if (!active) return;
        if (loaded.kind === 'EVENT') {
          const detail = loaded.detail;
          const startDateTime = toDateTimeLocal(detail.eventStartAt);
          const duration = durationParts(detail.eventDurationMinutes);
          setOriginalEventStatus(detail.status);
          setAllowedNextStatuses(detail.allowedNextStatuses);
          setClientSelected(eventClientToSummary(detail.client));
          setAgencySelected(
            detail.agency ? simplePersonToSummary(detail.agency) : null,
          );
          setVenueSelected(eventVenueToSummary(detail.venue));
          setForm({
            name: detail.name,
            eventTypeId: detail.eventType.id,
            eventComplexityId: detail.eventComplexity?.id ?? '',
            startDateTime,
            originalDateKey: dateKeyFromLocal(startDateTime),
            durationHours: duration.hours,
            durationMinutes: duration.minutes,
            eventLineIds: detail.eventLines.map((line) => line.id),
            status: detail.status,
            cancellationReason: detail.cancellationReason ?? '',
            coordinatorUserId: detail.coordinator?.id ?? '',
            leadSourceId: detail.leadSource?.id ?? '',
            clientBudgetCents: detail.clientBudgetCents,
            contractPartyType: detail.contractPartyType ?? '',
            ownerUserId: detail.owner.id,
            collaboratorUserIds: detail.collaborators.map(
              (collaborator) => collaborator.id,
            ),
            notes: detail.operationalNotes ?? '',
            production: productionFieldsFromRecord(detail),
            documents: detail.projectDocuments.map((document) => ({
              id: document.id,
              kind: 'PROJECT',
              versionNumber: document.versionNumber,
              originalFilename: document.originalFilename,
              notes: document.notes,
              isApproved: document.isApproved,
              createdAt: document.createdAt,
            })),
          });
        } else {
          const lead = loaded.detail;
          const startDateTime = toDateTimeLocal(lead.expectedEventAt);
          const duration = durationParts(lead.eventDurationMinutes);
          setOriginalEventStatus(null);
          setAllowedNextStatuses([]);
          setClientSelected(lead.client);
          setAgencySelected(lead.agency);
          setVenueSelected(lead.venue);
          setForm({
            name: lead.eventName,
            eventTypeId: lead.eventType?.id ?? '',
            eventComplexityId:
              lead.eventComplexityId ?? lead.eventComplexity?.id ?? '',
            startDateTime,
            originalDateKey: dateKeyFromLocal(startDateTime),
            durationHours: duration.hours,
            durationMinutes: duration.minutes,
            eventLineIds: lead.eventLines.map((line) => line.id),
            status: '',
            cancellationReason: '',
            coordinatorUserId: '',
            leadSourceId: lead.leadSource?.id ?? '',
            clientBudgetCents: lead.clientBudgetCents,
            contractPartyType: lead.contractPartyType ?? '',
            ownerUserId: lead.owner?.id ?? '',
            collaboratorUserIds: lead.collaborators.map(
              (collaborator) => collaborator.id,
            ),
            notes: lead.notes ?? '',
            production: productionFieldsFromRecord(lead),
            documents: [
              ...lead.documents.budgets.map((document) => ({
                id: document.id,
                kind: 'BUDGET' as const,
                versionNumber: document.versionNumber,
                originalFilename: document.originalFilename,
                notes: document.notes,
                isApproved: document.isApproved,
                createdAt: document.createdAt,
              })),
              ...lead.documents.projects.map((document) => ({
                id: document.id,
                kind: 'PROJECT' as const,
                versionNumber: document.versionNumber,
                originalFilename: document.originalFilename,
                notes: document.notes,
                isApproved: document.isApproved,
                createdAt: document.createdAt,
              })),
            ],
          });
        }
      })
      .catch((caughtError) => {
        if (active) setLoadError(getErrorMessage(caughtError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, targetType, targetId]);

  function patchForm(patch: Partial<AgendaFormState>) {
    setForm((current) => (current ? { ...current, ...patch } : current));
  }

  function patchProduction(patch: Partial<CrmProductionFields>) {
    setForm((current) =>
      current
        ? { ...current, production: { ...current.production, ...patch } }
        : current,
    );
  }

  function toggleLine(lineId: string) {
    setForm((current) => {
      if (!current) return current;
      const selected = current.eventLineIds.includes(lineId);
      return {
        ...current,
        eventLineIds: selected
          ? current.eventLineIds.filter((id) => id !== lineId)
          : [...current.eventLineIds, lineId],
      };
    });
  }

  function jumpToSection(sectionId: AgendaSectionId) {
    setActiveSection(sectionId);
    const element = document.getElementById(`agenda-edit-section-${sectionId}`);
    element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleDownloadDocument(document: DocumentItem) {
    if (!target || !targetId) return;
    setDownloadBusyId(document.id);
    setSaveError(null);
    try {
      const blob =
        target.sourceType === 'EVENT'
          ? await fetchEventProjectDocumentBlob(targetId, document.id)
          : await fetchCrmLeadDocumentBlob(targetId, document.id);
      triggerBlobDownload(blob, document.originalFilename);
    } catch (caughtError) {
      setSaveError(getErrorMessage(caughtError));
    } finally {
      setDownloadBusyId(null);
    }
  }

  async function handleSave() {
    if (!form || !target || saving) return;
    setSaveError(null);

    const trimmedName = form.name.trim();
    if (trimmedName.length < 2) {
      setSaveError('Informe o nome do evento.');
      return;
    }
    if (target.sourceType === 'EVENT' && !form.eventTypeId) {
      setSaveError('Selecione o tipo do evento.');
      return;
    }
    if (!form.startDateTime) {
      setSaveError('Informe a data e hora do evento.');
      return;
    }
    const startDate = new Date(form.startDateTime);
    if (Number.isNaN(startDate.getTime())) {
      setSaveError('Informe uma data e hora válidas.');
      return;
    }
    const totalMinutes =
      Number(form.durationHours || 0) * 60 + Number(form.durationMinutes || 0);
    if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) {
      setSaveError('Informe uma duração maior que zero.');
      return;
    }
    if (target.sourceType === 'EVENT') {
      if (!clientSelected?.id) {
        setSaveError('Selecione o cliente do evento.');
        return;
      }
      if (!venueSelected?.id) {
        setSaveError('Selecione o local do evento.');
        return;
      }
    }
    const endDate = new Date(startDate.getTime() + totalMinutes * 60_000);
    const contractPartyType =
      form.contractPartyType === 'PF' || form.contractPartyType === 'PJ'
        ? form.contractPartyType
        : null;
    const productionPayload = {
      video: form.production.video.trim(),
      pisoLightWay: form.production.pisoLightWay.trim(),
      pixelLine: form.production.pixelLine.trim(),
      djPersonId: form.production.djPersonId,
      djName: form.production.djName.trim(),
      vjPersonId: form.production.vjPersonId,
      vjName: form.production.vjName.trim(),
      bandPersonId: form.production.bandPersonId,
      bandName: form.production.bandName.trim(),
    };

    setSaving(true);
    try {
      if (target.sourceType === 'EVENT') {
        const payload: EventUpdateRequest = {
          name: trimmedName,
          eventTypeId: form.eventTypeId,
          eventComplexityId: form.eventComplexityId || null,
          eventStartAt: startDate.toISOString(),
          eventEndAt: endDate.toISOString(),
          eventDurationMinutes: totalMinutes,
          eventLineIds: form.eventLineIds,
          collaboratorUserIds: form.collaboratorUserIds,
          coordinatorUserId: form.coordinatorUserId || null,
          venueId: venueSelected!.id,
          clientPersonId: clientSelected!.id,
          agencyPersonId: agencySelected?.id ?? null,
          leadSourceId: form.leadSourceId || null,
          clientBudgetCents: form.clientBudgetCents,
          contractPartyType,
          operationalNotes: form.notes.trim() || null,
          ...productionPayload,
        };
        if (form.ownerUserId) payload.ownerUserId = form.ownerUserId;
        await updateAgendaEvent(target.sourceId, payload);
        if (
          originalEventStatus &&
          form.status &&
          form.status !== originalEventStatus
        ) {
          await changeEventStatus(target.sourceId, {
            status: form.status,
            reason:
              form.status === 'CANCELADO'
                ? form.cancellationReason.trim() || null
                : null,
          });
        }
      } else {
        const payload: CrmLeadUpdateRequest = {
          eventName: trimmedName,
          eventComplexityId: form.eventComplexityId || null,
          expectedEventAt: startDate.toISOString(),
          eventDurationMinutes: totalMinutes,
          eventLineIds: form.eventLineIds,
          collaboratorUserIds: form.collaboratorUserIds,
          ownerUserId: form.ownerUserId || null,
          leadSourceId: form.leadSourceId || null,
          clientBudgetCents: form.clientBudgetCents,
          contractPartyType,
          clientPersonId: clientSelected?.id ?? null,
          agencyPersonId: agencySelected?.id ?? null,
          venueId: venueSelected?.id ?? null,
          notes: form.notes.trim() || null,
          ...productionPayload,
        };
        if (form.eventTypeId) payload.eventTypeId = form.eventTypeId;
        await updateAgendaLead(target.sourceId, payload);
      }
      onOpenChange(false);
      onSaved?.();
    } catch (caughtError) {
      setSaveError(getErrorMessage(caughtError));
    } finally {
      setSaving(false);
    }
  }

  const isEvent = target?.sourceType === 'EVENT';
  const dateChanged =
    Boolean(form?.startDateTime) &&
    Boolean(form?.originalDateKey) &&
    dateKeyFromLocal(form?.startDateTime ?? '') !== form?.originalDateKey;
  const statusOptions =
    form?.status && !allowedNextStatuses.includes(form.status as EventStatus)
      ? ([form.status as EventStatus, ...allowedNextStatuses] as EventStatus[])
      : form?.status
        ? ([form.status as EventStatus, ...allowedNextStatuses].filter(
            (status, index, list) => list.indexOf(status) === index,
          ) as EventStatus[])
        : allowedNextStatuses;
  const budgetText = currencyInputFromCents(form?.clientBudgetCents ?? null);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (saving && !nextOpen) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        className="h-[92dvh] max-h-[92dvh] w-[calc(100%-0.5rem)] max-w-6xl lg:h-[90dvh] lg:max-h-[90dvh]"
        data-agenda-edit-dialog="true"
      >
        <DialogHeader className="bg-[#faf9f6]">
          <DialogTitle>Editar informações do evento</DialogTitle>
          <DialogDescription className="truncate">
            {isEvent
              ? 'Atualize todos os dados do evento em um único lugar.'
              : 'Atualize os dados do lead em reserva na agenda.'}
          </DialogDescription>
        </DialogHeader>

        <div className="sv-kanban-scroll-hidden flex shrink-0 max-w-full items-center gap-1.5 overflow-x-auto border-b border-zinc-200/80 bg-white px-4 py-2.5 sm:px-6">
          {SECTION_SHORTCUTS.map((section) => {
            const active = activeSection === section.id;
            return (
              <button
                key={section.id}
                type="button"
                data-agenda-edit-shortcut={section.id}
                aria-current={active ? 'true' : undefined}
                onClick={() => jumpToSection(section.id)}
                className={cn(
                  'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors sm:min-h-9',
                  active
                    ? 'border-amber-300/80 bg-amber-50 text-amber-950 shadow-[0_1px_2px_rgba(217,119,6,0.12)]'
                    : 'border-transparent bg-white/70 text-zinc-600 hover:border-zinc-200 hover:bg-white hover:text-zinc-900',
                )}
              >
                {active ? (
                  <span className="size-1.5 shrink-0 rounded-full bg-amber-500" />
                ) : null}
                {section.label}
              </button>
            );
          })}
        </div>

        <DialogBody
          ref={bodyRef}
          className="min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain bg-[#faf9f7] p-3 sm:space-y-5 sm:p-5"
        >
          {loading ? (
            <div className="flex min-h-60 flex-col items-center justify-center gap-3 text-sm text-zinc-500">
              <Loader2 className="size-5 animate-spin text-amber-600" />
              Carregando dados...
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
            >
              {loadError}
            </div>
          ) : form && options ? (
            <>
              <SectionCard
                sectionId="evento"
                activeSection={activeSection}
                icon={CalendarClock}
                title="Dados do Evento"
                description="O que é, quando acontece e qual o formato do evento."
              >
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="agenda-edit-event-name">Nome do evento *</Label>
                    <Input
                      id="agenda-edit-event-name"
                      data-agenda-edit-name="true"
                      value={form.name}
                      onChange={(event) => patchForm({ name: event.target.value })}
                      maxLength={200}
                      disabled={saving}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="min-w-0 space-y-2">
                      <Label htmlFor="agenda-edit-event-type">Tipo do evento</Label>
                      <Select
                        id="agenda-edit-event-type"
                        value={form.eventTypeId}
                        onChange={(event) =>
                          patchForm({ eventTypeId: event.target.value })
                        }
                        disabled={saving}
                      >
                        <option value="">Não informado</option>
                        {options.eventTypes
                          .filter((item) => item.isActive)
                          .map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name}
                            </option>
                          ))}
                      </Select>
                    </div>

                    <div className="min-w-0 space-y-2">
                      <Label htmlFor="agenda-edit-event-complexity">
                        Complexidade do evento
                      </Label>
                      <Select
                        id="agenda-edit-event-complexity"
                        value={form.eventComplexityId}
                        onChange={(event) =>
                          patchForm({ eventComplexityId: event.target.value })
                        }
                        disabled={saving}
                      >
                        <option value="">Não informada</option>
                        {options.eventComplexities
                          .filter((item) => item.isActive)
                          .map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name}
                            </option>
                          ))}
                      </Select>
                    </div>

                    <div className="min-w-0 space-y-2">
                      <Label htmlFor="agenda-edit-event-date">Data e hora</Label>
                      <DateTimePicker
                        id="agenda-edit-event-date"
                        value={form.startDateTime}
                        onChange={(value) => patchForm({ startDateTime: value })}
                        placeholder="Selecione data e hora"
                        disabled={saving}
                      />
                    </div>

                    <div className="min-w-0 space-y-2">
                      <Label>Duração do evento</Label>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="relative min-w-0">
                          <Input
                            id="agenda-edit-duration-hours"
                            data-agenda-edit-duration-hours="true"
                            value={form.durationHours}
                            onChange={(event) =>
                              patchForm({
                                durationHours: digitsOnly(event.target.value).slice(
                                  0,
                                  3,
                                ),
                              })
                            }
                            inputMode="numeric"
                            placeholder="Horas"
                            aria-label="Horas de duração"
                            disabled={saving}
                          />
                          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                            h
                          </span>
                        </div>
                        <div className="relative min-w-0">
                          <Input
                            id="agenda-edit-duration-minutes"
                            data-agenda-edit-duration-minutes="true"
                            value={form.durationMinutes}
                            onChange={(event) =>
                              patchForm({
                                durationMinutes: digitsOnly(
                                  event.target.value,
                                ).slice(0, 2),
                              })
                            }
                            inputMode="numeric"
                            placeholder="Minutos"
                            aria-label="Minutos de duração"
                            disabled={saving}
                          />
                          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                            min
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {isEvent && dateChanged ? (
                    <div
                      data-agenda-date-warning="true"
                      className="rounded-xl border border-orange-300/80 bg-orange-50/90 px-3.5 py-2.5 text-xs leading-5 font-medium text-orange-950"
                    >
                      Ao alterar a data, o evento ficará destacado em laranja na
                      Agenda por 7 dias.
                    </div>
                  ) : null}

                  <div className="space-y-2">
                    <Label>Linhas do evento</Label>
                    <div className="flex flex-wrap gap-2">
                      {options.eventLines
                        .filter((line) => line.isActive)
                        .map((line) => {
                          const selected = form.eventLineIds.includes(line.id);
                          return (
                            <button
                              key={line.id}
                              type="button"
                              data-agenda-edit-line={line.id}
                              aria-pressed={selected}
                              onClick={() => toggleLine(line.id)}
                              disabled={saving}
                              className={cn(
                                'flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors disabled:cursor-not-allowed',
                                selected
                                  ? 'border-amber-300/80 bg-amber-50 text-amber-950 shadow-[0_1px_2px_rgba(217,119,6,0.08)]'
                                  : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:bg-[#faf9f7] hover:text-zinc-900',
                              )}
                            >
                              {selected ? (
                                <Check className="size-3.5" />
                              ) : (
                                <Plus className="size-3.5" />
                              )}
                              {line.name}
                            </button>
                          );
                        })}
                    </div>
                  </div>

                  {isEvent ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="min-w-0 space-y-2">
                        <Label htmlFor="agenda-edit-status">Status do evento</Label>
                        <Select
                          id="agenda-edit-status"
                          data-agenda-edit-status="true"
                          value={form.status}
                          onChange={(event) =>
                            patchForm({
                              status: event.target.value as EventStatus,
                            })
                          }
                          disabled={saving}
                        >
                          {statusOptions.map((status) => (
                            <option key={status} value={status}>
                              {EVENT_STATUS_LABELS[status]}
                            </option>
                          ))}
                        </Select>
                      </div>
                      {form.status === 'CANCELADO' ? (
                        <div className="min-w-0 space-y-2">
                          <Label htmlFor="agenda-edit-cancel-reason">
                            Motivo do cancelamento
                          </Label>
                          <Input
                            id="agenda-edit-cancel-reason"
                            value={form.cancellationReason}
                            onChange={(event) =>
                              patchForm({
                                cancellationReason: event.target.value,
                              })
                            }
                            maxLength={2000}
                            placeholder="Opcional"
                            disabled={saving}
                          />
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </SectionCard>

              <SectionCard
                sectionId="evento"
                domId="agenda-edit-section-tecnica"
                activeSection={activeSection}
                icon={Sparkles}
                title="Técnica & Atrações"
                description="Vídeo, PISO LIGHT WAY, PIXEL LINE, DJ, VJ e Banda."
              >
                <ProductionFieldsFields
                  value={form.production}
                  onChange={patchProduction}
                  disabled={saving}
                  idPrefix="agenda-edit"
                />
              </SectionCard>

              <SectionCard
                sectionId="comercial"
                activeSection={activeSection}
                icon={Users}
                title="Comercial & Equipe"
                description="Origem, valor previsto e responsáveis pelo evento."
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="min-w-0 space-y-2">
                      <Label htmlFor="agenda-edit-source">Origem do lead</Label>
                      <Select
                        id="agenda-edit-source"
                        value={form.leadSourceId}
                        onChange={(event) =>
                          patchForm({ leadSourceId: event.target.value })
                        }
                        disabled={saving}
                      >
                        <option value="">Não informada</option>
                        {options.leadSources
                          .filter((source) => source.isActive)
                          .map((source) => (
                            <option key={source.id} value={source.id}>
                              {source.name}
                            </option>
                          ))}
                      </Select>
                    </div>

                    <div className="min-w-0 space-y-2">
                      <Label htmlFor="agenda-edit-budget">
                        Valor previsto pelo cliente
                      </Label>
                      <div className="relative">
                        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                          R$
                        </span>
                        <Input
                          id="agenda-edit-budget"
                          value={budgetText}
                          onChange={(event) =>
                            patchForm({
                              clientBudgetCents: centsFromCurrencyInput(
                                event.target.value,
                              ),
                            })
                          }
                          inputMode="numeric"
                          placeholder="0,00"
                          className="pl-10"
                          disabled={saving}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="min-w-0 space-y-2">
                      <Label htmlFor="agenda-edit-owner">
                        Produtor responsável
                      </Label>
                      <SearchableSelect
                        id="agenda-edit-owner"
                        value={form.ownerUserId || null}
                        onChange={(value) =>
                          patchForm({ ownerUserId: value ?? '' })
                        }
                        placeholder="Selecione o produtor"
                        searchPlaceholder="Buscar produtor..."
                        allowClear={false}
                        options={options.owners.map((owner) => ({
                          value: owner.id,
                          label: owner.name,
                        }))}
                        disabled={saving}
                      />
                    </div>

                    <div className="min-w-0 space-y-2">
                      <Label htmlFor="agenda-edit-coordinator">Coordenador</Label>
                      <SearchableSelect
                        id="agenda-edit-coordinator"
                        value={form.coordinatorUserId || null}
                        onChange={(value) =>
                          patchForm({ coordinatorUserId: value ?? '' })
                        }
                        placeholder="Sem coordenador"
                        searchPlaceholder="Buscar coordenador..."
                        allowClear
                        options={options.owners.map((owner) => ({
                          value: owner.id,
                          label: owner.name,
                        }))}
                        disabled={saving || !isEvent}
                      />
                    </div>
                  </div>

                  <div className="min-w-0 space-y-2">
                    <Label>Colaboradores (Colab)</Label>
                    <UserMultiSelect
                      users={options.owners}
                      selectedIds={form.collaboratorUserIds}
                      onChange={(collaboratorUserIds) =>
                        patchForm({ collaboratorUserIds })
                      }
                      disabled={saving}
                    />
                    <p className="text-[11px] leading-4 text-zinc-500">
                      Colaboradores também podem visualizar e editar este item
                      na Agenda de Eventos.
                    </p>
                  </div>

                  {clientSelected &&
                  ((clientSelected as CrmPersonSummary).isPf &&
                    (clientSelected as CrmPersonSummary).isPj) ? (
                    <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                      <Label htmlFor="agenda-edit-party-type">
                        Contrato como *
                      </Label>
                      <Select
                        id="agenda-edit-party-type"
                        value={form.contractPartyType}
                        onChange={(event) =>
                          patchForm({ contractPartyType: event.target.value })
                        }
                        disabled={saving}
                      >
                        <option value="">Selecione</option>
                        <option value="PF">Pessoa Física (PF)</option>
                        <option value="PJ">Pessoa Jurídica (PJ)</option>
                      </Select>
                      <p className="text-xs leading-5 text-amber-800">
                        Este cliente possui PF e PJ. Escolha qual documento será
                        usado no contrato.
                      </p>
                    </div>
                  ) : null}
                </div>
              </SectionCard>

              <SectionCard
                sectionId="cliente"
                activeSection={activeSection}
                icon={UserRound}
                title="Cliente"
                description="Pessoa física ou jurídica que contratará o evento."
              >
                <div className="space-y-3">
                  {clientSelected ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">Cliente vinculado</Badge>
                      <span className="text-sm font-semibold text-zinc-900">
                        {clientSelected.displayName}
                      </span>
                    </div>
                  ) : (
                    <p className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                      Cliente ainda não vinculado. Busque um cadastro existente
                      abaixo.
                    </p>
                  )}
                  <CrmPersonPicker
                    selected={clientSelected}
                    onSelect={(person) => setClientSelected(person)}
                    categorySlug="cliente"
                    placeholder="Buscar cliente..."
                    emptyMessage="Nenhum cliente encontrado."
                    disabled={saving}
                  />
                </div>
              </SectionCard>

              <div
                id="agenda-edit-section-parceiros"
                data-agenda-edit-section="parceiros"
                className="space-y-4 sm:space-y-5"
              >
                <SectionCard
                  sectionId="parceiros"
                  activeSection={activeSection}
                  icon={Building2}
                  title="Assessoria"
                  description="Opcional. Assessoria responsável pelo cliente."
                >
                  <CrmPersonPicker
                    selected={agencySelected}
                    onSelect={(person) => setAgencySelected(person)}
                    categorySlug="assessoria"
                    placeholder="Buscar assessoria..."
                    emptyMessage="Nenhuma assessoria encontrada."
                    disabled={saving}
                  />
                </SectionCard>

                <SectionCard
                  sectionId="parceiros"
                  activeSection={activeSection}
                  icon={MapPin}
                  title="Local do evento"
                  description="Espaço onde o evento será realizado."
                >
                  <CrmVenuePicker
                    selected={venueSelected}
                    onSelect={(venue) => setVenueSelected(venue)}
                    disabled={saving}
                  />
                </SectionCard>
              </div>

              <SectionCard
                sectionId="observacoes"
                activeSection={activeSection}
                icon={MessageSquarePlus}
                title="Observações"
                description="Briefing técnico e alinhamentos internos."
              >
                <div className="space-y-2">
                  <Label htmlFor="agenda-edit-notes">
                    Observações operacionais / briefing técnico
                  </Label>
                  <Textarea
                    id="agenda-edit-notes"
                    value={form.notes}
                    onChange={(event) => patchForm({ notes: event.target.value })}
                    rows={4}
                    maxLength={5000}
                    className="min-h-28 resize-y leading-6"
                    placeholder="Observações sobre o evento..."
                    disabled={saving}
                  />
                </div>
              </SectionCard>

              <section
                id="agenda-edit-section-documentos"
                data-agenda-edit-section="documentos"
                className="min-w-0 rounded-2xl border border-black/[0.07] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5"
              >
                <div className="flex items-start gap-3 border-b border-zinc-100 pb-4">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-amber-50 text-amber-700">
                    <FileText className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-bold tracking-tight text-zinc-900">
                      Documentos
                    </h3>
                    <p className="mt-0.5 text-xs leading-5 text-zinc-500">
                      Orçamentos e projetos vinculados ao evento.
                    </p>
                  </div>
                </div>
                <div className="mt-4 space-y-2">
                  {form.documents.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-zinc-200 bg-[#faf9f6] px-3 py-4 text-xs text-zinc-500">
                      Nenhum documento vinculado.
                    </p>
                  ) : (
                    form.documents.map((document) => (
                      <div
                        key={`${document.kind}-${document.id}`}
                        className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-[#faf9f6] p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-zinc-900">
                            {document.originalFilename}
                          </p>
                          <p className="mt-0.5 text-[11px] text-zinc-500">
                            {document.kind === 'BUDGET' ? 'Orçamento' : 'Projeto'}{' '}
                            · v{String(document.versionNumber).padStart(2, '0')}
                            {document.isApproved ? ' · Aprovado' : ''}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-10 shrink-0"
                          disabled={downloadBusyId === document.id}
                          onClick={() => void handleDownloadDocument(document)}
                        >
                          {downloadBusyId === document.id ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <FileText className="size-4" />
                          )}
                          Baixar
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </>
          ) : null}
        </DialogBody>

        <DialogFooter className="bg-[#faf9f6]">
          {saveError ? (
            <p
              role="alert"
              data-agenda-edit-error="true"
              className="mr-auto max-w-full text-xs font-medium text-rose-700"
            >
              {saveError}
            </p>
          ) : null}
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            data-agenda-edit-save="true"
            className="min-h-11"
            disabled={saving || loading || !form}
            onClick={() => void handleSave()}
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {saving ? 'Salvando...' : 'Salvar alterações'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
