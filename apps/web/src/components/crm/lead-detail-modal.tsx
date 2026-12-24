import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  getCrmAutoAdvanceHint,
  type CrmContractReadinessItem,
  type CrmLead,
  type CrmLeadActivity,
  type CrmLeadDocument,
  type CrmOptionsResponse,
  type CrmProductionFields,
  type CrmPersonSummary,
  type CrmVenueSummary,
  type Person,
  type PersonCategory,
  type PersonListItem,
  type Venue,
  type VenueType,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  FileCheck2,
  FileText,
  History,
  Link2,
  Loader2,
  LockKeyhole,
  MapPin,
  MessageSquarePlus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  ThumbsDown,
  Trash2,
  Trophy,
  Upload,
  UserRound,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCanDeleteRecords, usePermission } from '@/auth/use-permission';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { useFormValidation } from '@/hooks/use-form-validation';
import { CrmPersonPicker, CrmVenuePicker } from '@/components/crm/pickers';
import {
  ProductionFieldsFields,
  productionFieldsFromRecord,
} from '@/components/crm/production-fields';
import {
  useTaskCompletionAnimation,
} from '@/components/crm/use-task-completion-animation';
import { UserMultiSelect } from '@/components/crm/user-multi-select';
import { ContractStatusBadge } from '@/components/contracts/contract-status-badge';
import { PersonFormModal } from '@/components/people/person-form-modal';
import { VenueFormModal } from '@/components/venues/venue-form-modal';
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
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  formatCurrencyCents,
  formatDateTime,
  getErrorMessage,
} from '@/lib/format';
import {
  centsFromCurrencyInput,
  currencyInputFromCents,
  dateTimeInputValue,
  digitsOnly,
  isoFromDateTimeInput,
} from '@/lib/masks';
import { collectFormIssues } from '@/lib/form-validation';
import {
  approveCrmLeadDocument,
  completeCrmLeadActivity,
  createCrmLeadActivity,
  deleteCrmLead,
  deleteCrmLeadDocument,
  fetchCrmLeadDocumentBlob,
  fetchSignedContractPdfBlob,
  getCrmLead,
  getPerson,
  loseCrmLead,
  reopenCrmLead,
  updateCrmLead,
  uploadCrmLeadDocument,
  winCrmLead,
} from '@/lib/resources';
import { downloadBlob } from '@/lib/download';

type LeadDetailModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leadId: string | null;
  options: CrmOptionsResponse;
  categories: PersonCategory[];
  venueTypes: VenueType[];
  onChanged: (lead: CrmLead) => void;
  onDeleted?: () => void;
};

type LeadFormState = {
  eventName: string;
  ownerUserId: string;
  leadSourceId: string;
  eventTypeId: string;
  eventComplexityId: string;
  agencyPersonId: string;
  clientPersonId: string;
  clientPendingViaAgency: boolean;
  contractPartyType: string;
  venueId: string;
  expectedEventAt: string;
  durationHours: string;
  durationMinutes: string;
  clientBudgetCents: number | null;
  notes: string;
  eventLineIds: string[];
  production: CrmProductionFields;
};

function buildForm(lead: CrmLead): LeadFormState {
  const totalMinutes = lead.eventDurationMinutes ?? 0;

  return {
    production: productionFieldsFromRecord(lead),
    eventName: lead.eventName,
    ownerUserId: lead.owner?.id ?? '',
    leadSourceId: lead.leadSource?.id ?? '',
    eventTypeId: lead.eventType?.id ?? '',
    eventComplexityId: lead.eventComplexityId ?? lead.eventComplexity?.id ?? '',
    agencyPersonId: lead.agency?.id ?? '',
    clientPersonId: lead.client?.id ?? '',
    clientPendingViaAgency: lead.clientPendingViaAgency,
    contractPartyType: lead.contractPartyType ?? '',
    venueId: lead.venue?.id ?? '',
    expectedEventAt: dateTimeInputValue(lead.expectedEventAt),
    durationHours: totalMinutes > 0 ? String(Math.floor(totalMinutes / 60)) : '',
    durationMinutes: totalMinutes > 0 ? String(totalMinutes % 60) : '',
    clientBudgetCents: lead.clientBudgetCents,
    notes: lead.notes ?? '',
    eventLineIds: lead.eventLines.map((line) => line.id),
  };
}

type LeadSectionId =
  | 'evento'
  | 'comercial'
  | 'cliente'
  | 'parceiros'
  | 'observacoes'
  | 'documentos';

const LEAD_SECTION_SHORTCUTS: Array<{ id: LeadSectionId; label: string }> = [
  { id: 'evento', label: 'Evento' },
  { id: 'comercial', label: 'Comercial' },
  { id: 'cliente', label: 'Cliente' },
  { id: 'parceiros', label: 'Assessoria & Local' },
  { id: 'observacoes', label: 'Observações' },
  { id: 'documentos', label: 'Documentos' },
];

const LEAD_SECTION_CARD_CLASS =
  'min-w-0 rounded-2xl border border-black/[0.07] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-[border-color,box-shadow] duration-300';

const LEAD_SECTION_CARD_HIGHLIGHT_CLASS =
  'border-amber-300/80 ring-2 ring-amber-400/25 shadow-[0_12px_30px_-18px_rgba(245,158,11,0.52)]';

function SectionHeading({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: typeof FileText;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-4">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-amber-50 text-amber-700 shadow-[0_1px_2px_rgba(217,119,6,0.08)]">
          <Icon className="size-4" />
        </div>
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold tracking-tight text-zinc-900">
            {title}
          </h3>
          {description ? (
            <p className="mt-0.5 text-xs leading-5 text-zinc-500">{description}</p>
          ) : null}
        </div>
      </div>
      {action ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>
      ) : null}
    </div>
  );
}

function LeadSectionCard({
  id,
  cardKey,
  icon,
  title,
  description,
  action,
  highlighted = false,
  className,
  children,
}: {
  id?: string;
  cardKey?: string;
  icon: typeof FileText;
  title: string;
  description?: string;
  action?: React.ReactNode;
  highlighted?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      data-lead-card={cardKey}
      data-section-highlighted={highlighted ? 'true' : undefined}
      className={cn(
        LEAD_SECTION_CARD_CLASS,
        highlighted && LEAD_SECTION_CARD_HIGHLIGHT_CLASS,
        className,
      )}
    >
      <SectionHeading
        icon={icon}
        title={title}
        description={description}
        action={action}
      />
      <div className="mt-4">{children}</div>
    </section>
  );
}

function formatCompletionNotes(value: string): string {
  const seen = new Set<string>();

  return value
    .split(/\r?\n/)
    .filter((line) => {
      const normalized = line.trim();

      if (!normalized) {
        return true;
      }

      if (seen.has(normalized)) {
        return false;
      }

      seen.add(normalized);
      return true;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function taskStatusBadge(activity: CrmLeadActivity) {
  if (activity.completedAt) {
    return (
      <Badge variant="success" className="gap-1">
        <CheckCircle2 className="size-3" />
        Concluída
      </Badge>
    );
  }

  if (!activity.dueAt) {
    return <Badge variant="muted">Sem prazo</Badge>;
  }

  const overdue = new Date(activity.dueAt).getTime() < Date.now();

  return (
    <Badge variant={overdue ? 'destructive' : 'warning'} className="gap-1">
      <Clock className="size-3" />
      {overdue ? 'Atrasada' : `Prazo ${formatDateTime(activity.dueAt)}`}
    </Badge>
  );
}

function ActivityCard({
  activity,
  canManage,
  automationHint,
  automationHintTitle = 'Conclusão automática',
  onComplete,
  zoomIn = false,
}: {
  activity: CrmLeadActivity;
  canManage: boolean;
  automationHint: string | null;
  automationHintTitle?: string;
  onComplete: (activity: CrmLeadActivity, notes: string | null) => Promise<void>;
  zoomIn?: boolean;
}) {
  const validation = useFormValidation();
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isStageTask = activity.activityType === 'STAGE_TASK';
  const isNote = activity.activityType === 'NOTE';

  async function handleComplete() {
    setError(null);

    if (activity.requireObservation && !notes.trim()) {
      validation.showIssues(
        [
          {
            fieldId: `activity-notes-${activity.id}`,
            message:
              'Escreva uma observação/feedback antes de concluir esta tarefa.',
          },
        ],
        { title: 'Preencha a observação da tarefa' },
      );
      return;
    }

    setSubmitting(true);

    try {
      await onComplete(activity, notes.trim() || null);
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError);
      setError(validationShown ? null : getErrorMessage(caughtError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <article
      data-activity-card="true"
      data-activity-type={activity.activityType}
      data-activity-id={activity.id}
      className={cn(
        'rounded-2xl border bg-white p-4 shadow-2xs',
        isStageTask ? 'sv-warm-amber-glow' : 'border-zinc-200/85',
        isNote && 'bg-[#faf9f6]',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <div
            className={cn(
              'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border',
              isStageTask
                ? 'border-amber-200 bg-amber-50 text-amber-700'
                : isNote
                  ? 'border-zinc-200 bg-zinc-100 text-zinc-600'
                  : 'border-amber-200/70 bg-amber-50/70 text-amber-700',
            )}
          >
            {isStageTask ? (
              <ClipboardCheck className="size-4" />
            ) : isNote ? (
              <FileText className="size-4" />
            ) : (
              <Clock className="size-4" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold" data-activity-title="true">
              {activity.title}
            </p>
            <p className="mt-0.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              {isStageTask
                ? 'Follow-up da etapa · Sistema'
                : isNote
                  ? 'Anotação / Registro'
                  : 'Follow-up · Usuário'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {isStageTask ? (
            <Badge variant="outline" className="gap-1">
              <LockKeyhole className="size-3" />
              Trava de etapa
            </Badge>
          ) : null}
          <span
            className={cn(
              'inline-flex',
              zoomIn && 'sv-task-completion-zoom-in',
            )}
            style={zoomIn ? { animationDelay: '0ms' } : undefined}
            data-crm-completion-new={zoomIn ? 'status' : undefined}
            data-crm-zoom-delay={zoomIn ? '0ms' : undefined}
          >
            {taskStatusBadge(activity)}
          </span>
        </div>
      </div>

      {activity.description ? (
        <p className="mt-3 text-sm whitespace-pre-line text-muted-foreground">
          {activity.description}
        </p>
      ) : null}

      {activity.completedAt ? (
        <div className="mt-3 space-y-1 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
          <p
            className={cn('font-medium', zoomIn && 'sv-task-completion-zoom-in')}
            style={zoomIn ? { animationDelay: '85ms' } : undefined}
            data-crm-completion-new={zoomIn ? 'meta' : undefined}
            data-crm-zoom-delay={zoomIn ? '85ms' : undefined}
          >
            Concluída em {formatDateTime(activity.completedAt)}
            {activity.completedByName ? ` por ${activity.completedByName}` : ''}
          </p>
          {activity.completionNotes ? (
            <p
              className={cn(
                'whitespace-pre-line',
                zoomIn && 'sv-task-completion-zoom-in',
              )}
              style={zoomIn ? { animationDelay: '170ms' } : undefined}
              data-completion-notes="true"
              data-crm-completion-new={zoomIn ? 'notes' : undefined}
              data-crm-zoom-delay={zoomIn ? '170ms' : undefined}
            >
              {formatCompletionNotes(activity.completionNotes)}
            </p>
          ) : null}
        </div>
      ) : automationHint ? (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
          <ArrowRight className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">{automationHintTitle}</p>
            <p className="mt-0.5">{automationHint}</p>
          </div>
        </div>
      ) : canManage && !isNote ? (
        <div className="mt-3 space-y-2">
          <Label htmlFor={`activity-notes-${activity.id}`}>
            Observação / feedback
            {activity.requireObservation ? (
              <span className="text-destructive"> *</span>
            ) : null}
          </Label>
          <Textarea
            id={`activity-notes-${activity.id}`}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={3}
            maxLength={10000}
            placeholder="Registre o retorno do cliente, objeções, alinhamentos..."
          />
          {error ? <p className="text-xs text-red-600">{error}</p> : null}
          <Button
            type="button"
            size="sm"
            onClick={() => void handleComplete()}
            disabled={submitting}
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Check className="size-4" />
            )}
            {submitting ? 'Concluindo...' : 'Concluir tarefa'}
          </Button>
        </div>
      ) : null}

      <p className="mt-3 text-[11px] text-muted-foreground">
        Criada em {formatDateTime(activity.createdAt)}
        {activity.createdByName ? ` por ${activity.createdByName}` : ''}
      </p>
    </article>
  );
}

type DocumentKind = 'BUDGET' | 'PROJECT';

function DocumentUploadDialog({
  open,
  leadId,
  kind,
  onOpenChange,
  onUploaded,
}: {
  open: boolean;
  leadId: string;
  kind: DocumentKind;
  onOpenChange: (open: boolean) => void;
  onUploaded: (lead: CrmLead) => void;
}) {
  const validation = useFormValidation();
  const [file, setFile] = useState<File | null>(null);
  const [amountCents, setAmountCents] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setFile(null);
    setAmountCents(null);
    setNotes('');
    setError(null);
    setSubmitting(false);
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const isPdf =
      file &&
      (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'));
    const issues = collectFormIssues(formElement, {
      fieldLabels: {
        'crm-doc-file': 'Arquivo PDF',
        'crm-doc-amount': 'Valor do contrato',
      },
      custom: [
        ...(file && !isPdf
          ? [
              {
                fieldId: 'crm-doc-file',
                message: 'Selecione um arquivo PDF válido.',
              },
            ]
          : []),
        ...(kind === 'BUDGET' && (!amountCents || amountCents <= 0)
          ? [
              {
                fieldId: 'crm-doc-amount',
                message: 'Informe o valor do contrato.',
              },
            ]
          : []),
      ],
    });

    if (validation.showIssues(issues, { form: formElement })) {
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const result = await uploadCrmLeadDocument(leadId, {
        kind,
        amountCents,
        notes: notes.trim() || null,
        file: file!,
      });
      onUploaded(result.lead);
      onOpenChange(false);
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError, {
        form: formElement,
      });
      setError(validationShown ? null : getErrorMessage(caughtError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[92dvh] max-h-[92dvh] max-w-md">
        <DialogHeader>
          <DialogTitle>
            {kind === 'BUDGET' ? 'Anexar Orçamento (PDF)' : 'Anexar Projeto (PDF)'}
          </DialogTitle>
          <DialogDescription>
            Envie um PDF de até 20 MB. Cada envio gera uma nova versão.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
          noValidate
        >
          <DialogBody className="space-y-4">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="crm-doc-file">Arquivo PDF *</Label>
              <Input
                id="crm-doc-file"
                type="file"
                accept="application/pdf,.pdf"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                required
              />
            </div>

            {kind === 'BUDGET' ? (
              <div className="space-y-2">
                <Label htmlFor="crm-doc-amount">Valor do contrato (R$) *</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                    R$
                  </span>
                  <Input
                    id="crm-doc-amount"
                    value={currencyInputFromCents(amountCents)}
                    onChange={(event) =>
                      setAmountCents(centsFromCurrencyInput(event.target.value))
                    }
                    inputMode="numeric"
                    placeholder="0,00"
                    className="pl-10"
                    required
                  />
                </div>
              </div>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="crm-doc-notes">Observação</Label>
              <Textarea
                id="crm-doc-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={3}
                maxLength={5000}
                placeholder="Escopo, condições, contrapropostas..."
              />
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              {submitting ? 'Enviando...' : 'Enviar versão'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// The upload dialog is rendered inside LeadDetailModal, which supplies the
// active lead id as a prop.

function DocumentsManager({
  kind,
  documents,
  canManage,
  highlighted = false,
  onUpload,
  onApprove,
  onDelete,
  onView,
}: {
  kind: DocumentKind;
  documents: CrmLeadDocument[];
  canManage: boolean;
  highlighted?: boolean;
  onUpload: () => void;
  onApprove: (document: CrmLeadDocument) => void;
  onDelete: (document: CrmLeadDocument) => void;
  onView: (document: CrmLeadDocument) => void;
}) {
  const title = kind === 'BUDGET' ? 'Orçamentos' : 'Projetos';
  const description =
    kind === 'BUDGET'
      ? 'Versões da proposta comercial. A aprovação atualiza o valor estimado do lead.'
      : 'Versões do projeto de venda. A aprovação destaca a versão vigente.';
  const Icon = kind === 'BUDGET' ? FileCheck2 : FileText;

  return (
    <LeadSectionCard
      icon={Icon}
      title={title}
      description={description}
      highlighted={highlighted}
      cardKey={kind === 'BUDGET' ? 'orcamentos' : 'projetos'}
      action={
        canManage ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={onUpload}
          >
            <Upload className="size-4" />
            {kind === 'BUDGET' ? 'Anexar Orçamento' : 'Anexar Projeto'}
          </Button>
        ) : null
      }
    >
      {documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-200 bg-[#faf9f7] p-6 text-center">
          <p className="text-sm font-medium text-zinc-800">
            Nenhum {kind === 'BUDGET' ? 'orçamento' : 'projeto'} anexado
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Envie o primeiro PDF para liberar as travas de avanço.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {documents.map((document) => (
            <article
              key={document.id}
              className={cn(
                'rounded-xl border p-3.5',
                document.isApproved
                  ? 'border-emerald-300 bg-emerald-50/60'
                  : 'border-zinc-200/80 bg-[#faf9f7]',
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    Versão {String(document.versionNumber).padStart(2, '0')}
                    {document.isApproved ? (
                      <Badge variant="success" className="gap-1">
                        <CheckCircle2 className="size-3" />
                        Aprovado
                      </Badge>
                    ) : null}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {document.originalFilename}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateTime(document.createdAt)}
                    {document.uploadedByName
                      ? ` · ${document.uploadedByName}`
                      : ''}
                  </p>
                  {document.amountCents !== null ? (
                    <p className="mt-1 text-sm font-semibold text-foreground">
                      {formatCurrencyCents(document.amountCents)}
                    </p>
                  ) : null}
                  {document.notes ? (
                    <p className="mt-1 whitespace-pre-line text-xs text-muted-foreground">
                      {document.notes}
                    </p>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onView(document)}
                    aria-label={`Visualizar versão ${document.versionNumber}`}
                  >
                    <Eye className="size-4" />
                  </Button>
                  {canManage && !document.isApproved ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onApprove(document)}
                    >
                      <Check className="size-4" />
                      Aprovar
                    </Button>
                  ) : null}
                  {canManage ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => onDelete(document)}
                      className="text-muted-foreground hover:text-red-600"
                      aria-label={`Excluir versão ${document.versionNumber}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </LeadSectionCard>
  );
}

function ReadinessItem({ item }: { item: CrmContractReadinessItem }) {
  return (
    <li className="flex items-start gap-2 text-sm">
      {item.satisfied ? (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
      ) : (
        <XCircle className="mt-0.5 size-4 shrink-0 text-red-500" />
      )}
      <span className={item.satisfied ? 'text-muted-foreground' : 'font-medium'}>
        {item.label}
      </span>
    </li>
  );
}

export function LeadDetailModal({
  open,
  onOpenChange,
  leadId,
  options,
  categories,
  venueTypes,
  onChanged,
  onDeleted,
}: LeadDetailModalProps) {
  const canManage = usePermission('crm:manage');
  const canDeleteRecords = useCanDeleteRecords();
  const [confirmDeleteLeadOpen, setConfirmDeleteLeadOpen] = useState(false);
  const hasContractsRead = usePermission('contracts:read');
  const hasContractsManage = usePermission('contracts:manage');
  const hasContractsViewAll = usePermission('contracts:view_all');
  const canAccessContracts =
    hasContractsRead || hasContractsManage || hasContractsViewAll;
  const canManageContracts = hasContractsManage;
  const navigate = useNavigate();
  const validation = useFormValidation();
  const [lead, setLead] = useState<CrmLead | null>(null);
  const isLockedForEditing =
    Boolean(lead?.isLockedForEditing) ||
    Boolean(lead?.isLockedWon) ||
    lead?.stage.stageKind === 'WON';
  const canMarkAsWon =
    Boolean(lead?.canMarkAsWon) &&
    !isLockedForEditing &&
    lead?.stage.stageKind === 'CLOSING';
  const canEdit = !isLockedForEditing && (canManage || Boolean(lead?.canEdit));
  const [form, setForm] = useState<LeadFormState | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'data' | 'history'>('data');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmWinOpen, setConfirmWinOpen] = useState(false);
  const [winError, setWinError] = useState<string | null>(null);

  const [agencySelected, setAgencySelected] = useState<
    PersonListItem | CrmPersonSummary | null
  >(null);
  const [clientSelected, setClientSelected] = useState<
    PersonListItem | CrmPersonSummary | null
  >(null);
  const [venueSelected, setVenueSelected] = useState<
    Venue | CrmVenueSummary | null
  >(null);

  const [personModal, setPersonModal] = useState<
    | {
        kind: 'agency' | 'client' | 'client-temp' | 'client-edit';
        person: Person | null;
      }
    | null
  >(null);
  const [collaboratorIds, setCollaboratorIds] = useState<string[]>([]);
  const [linkClientOpen, setLinkClientOpen] = useState(false);
  const [linkClientSelected, setLinkClientSelected] = useState<
    PersonListItem | CrmPersonSummary | null
  >(null);
  const [linkClientBusy, setLinkClientBusy] = useState(false);
  const [linkClientError, setLinkClientError] = useState<string | null>(null);
  const [winBusy, setWinBusy] = useState(false);
  const [personLoading, setPersonLoading] = useState(false);
  const [venueModalOpen, setVenueModalOpen] = useState(false);
  const [uploadKind, setUploadKind] = useState<DocumentKind | null>(null);
  const [deleteDocument, setDeleteDocument] = useState<CrmLeadDocument | null>(
    null,
  );
  const [deletingDocument, setDeletingDocument] = useState(false);
  const [lostOpen, setLostOpen] = useState(false);
  const [lossReasonId, setLossReasonId] = useState('');
  const [lossNotes, setLossNotes] = useState('');
  const [losing, setLosing] = useState(false);
  const [contractPdfBusy, setContractPdfBusy] = useState(false);

  const [activityMode, setActivityMode] = useState<'NOTE' | 'USER_TASK' | null>(
    null,
  );
  const [activityTitle, setActivityTitle] = useState('');
  const [activityDescription, setActivityDescription] = useState('');
  const [activityDueAt, setActivityDueAt] = useState('');
  const [activitySubmitting, setActivitySubmitting] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<LeadSectionId>('evento');
  const historySectionRef = useRef<HTMLElement | null>(null);
  const leftScrollRef = useRef<HTMLDivElement | null>(null);
  const rightScrollRef = useRef<HTMLDivElement | null>(null);
  const openRef = useRef(open);
  const leadIdRef = useRef(leadId);
  openRef.current = open;
  leadIdRef.current = leadId;
  const completionAnimation = useTaskCompletionAnimation({
    resetKey: open ? (leadId ?? '') : '',
    scrollContainerRef: rightScrollRef,
    scrollAnchorRef: historySectionRef,
  });

  function triggerCompletionAnimation(previous: CrmLead, next: CrmLead) {
    const started = completionAnimation.startCompletion(previous, next);

    if (started) {
      setMobileTab('history');
    }
  }

  function applyLead(
    next: CrmLead,
    syncForm: boolean,
    options: { announceStageChange?: boolean } = {},
  ) {
    const previousStageId = lead?.stage.id;
    setLead(next);
    setAgencySelected(next.agency);
    setClientSelected(next.client);
    setVenueSelected(next.venue);
    setCollaboratorIds(next.collaborators.map((collaborator) => collaborator.id));

    if (syncForm) {
      setForm(buildForm(next));
    }

    if (
      options.announceStageChange !== false &&
      previousStageId &&
      previousStageId !== next.stage.id
    ) {
      setNotice(`Lead avançou automaticamente para ${next.stage.name}.`);
    }

    if (
      next.isLockedForEditing ||
      next.isLockedWon ||
      next.stage.stageKind === 'WON'
    ) {
      setConfirmWinOpen(false);
      setWinError(null);
    }

    onChanged(next);
  }

  useEffect(() => {
    if (open) {
      return;
    }

    setPersonModal(null);
    setVenueModalOpen(false);
    setUploadKind(null);
    setDeleteDocument(null);
    setLostOpen(false);
    setLinkClientOpen(false);
    setLinkClientSelected(null);
    setActivityMode(null);
    setConfirmWinOpen(false);
    setWinError(null);
  }, [open]);

  useEffect(() => {
    if (!open || !leadId) {
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    setNotice(null);
    setActionError(null);
    setActivityMode(null);
    setMobileTab('data');
    setActiveSection('evento');
    setConfirmWinOpen(false);
    setWinError(null);

    void getCrmLead(leadId)
      .then((loaded) => {
        if (!active) {
          return;
        }

        setLead(loaded);
        setForm(buildForm(loaded));
        setAgencySelected(loaded.agency);
        setClientSelected(loaded.client);
        setVenueSelected(loaded.venue);
        setCollaboratorIds(loaded.collaborators.map((collaborator) => collaborator.id));
      })
      .catch((caughtError) => {
        if (active) {
          setError(getErrorMessage(caughtError));
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [open, leadId]);

  useRealtimeSubscription({
    domains: ['crm'],
    entityId: open ? leadId : null,
    debounceMs: 200,
    onEvent: () => {
      if (!openRef.current || !leadIdRef.current) return;
      const targetLeadId = leadIdRef.current;
      void getCrmLead(targetLeadId)
        .then((refreshed) => {
          if (!openRef.current || leadIdRef.current !== targetLeadId) return;
          applyLead(refreshed, true, { announceStageChange: false });
        })
        .catch(() => undefined);
    },
  });

  const currentStage = useMemo(
    () => (lead ? options.stages.find((stage) => stage.id === lead.stage.id) : null),
    [lead, options.stages],
  );

  function patchForm(patchValue: Partial<LeadFormState>) {
    setForm((current) => (current ? { ...current, ...patchValue } : current));
  }

  function patchProduction(patchValue: Partial<CrmProductionFields>) {
    setForm((current) =>
      current
        ? {
            ...current,
            production: { ...current.production, ...patchValue },
          }
        : current,
    );
  }

  function openCreatePerson(kind: 'agency' | 'client') {
    setPersonModal({ kind, person: null });
  }

  async function openEditClient() {
    if (!lead?.client) {
      openCreatePerson('client');
      return;
    }

    setPersonLoading(true);
    setError(null);

    try {
      const person = await getPerson(lead.client.id);
      setPersonModal({ kind: 'client-edit', person });
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setPersonLoading(false);
    }
  }

  async function linkExistingClient(personId: string) {
    if (!lead) return;

    const updated = await updateCrmLead(lead.id, {
      clientPersonId: personId,
      clientPendingViaAgency: false,
    });
    triggerCompletionAnimation(lead, updated);
    applyLead(updated, true);
    setNotice(
      updated.stage.id !== lead.stage.id
        ? `Cliente existente vinculado ao lead. Lead avançou automaticamente para ${updated.stage.name}.`
        : 'Cliente existente vinculado ao lead.',
    );
  }

  async function handleLinkClientSelected(
    person: PersonListItem | CrmPersonSummary | null,
  ) {
    setLinkClientSelected(person);
    setLinkClientError(null);

    if (!person) {
      return;
    }

    setLinkClientBusy(true);

    try {
      await linkExistingClient(person.id);
      setLinkClientOpen(false);
      setLinkClientSelected(null);
    } catch (caughtError) {
      setLinkClientError(getErrorMessage(caughtError));
    } finally {
      setLinkClientBusy(false);
    }
  }

  async function handleUseExistingClient(personId: string) {
    try {
      await linkExistingClient(personId);
      setPersonModal(null);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  async function handlePersonSaved(_message: string, person: Person) {
    if (!lead || !personModal) {
      return;
    }

    const kind = personModal.kind;
    setPersonModal(null);

    if (kind === 'agency') {
      try {
        const updated = await updateCrmLead(lead.id, {
          agencyPersonId: person.id,
        });
        triggerCompletionAnimation(lead, updated);
        applyLead(updated, true);
        setNotice('Assessoria vinculada ao lead.');
      } catch (caughtError) {
        setError(getErrorMessage(caughtError));
      }
      return;
    }

    if (kind === 'client' || kind === 'client-temp') {
      try {
        await linkExistingClient(person.id);
      } catch (caughtError) {
        setError(getErrorMessage(caughtError));
      }
      return;
    }

    try {
      const refreshed = await getCrmLead(lead.id);
      triggerCompletionAnimation(lead, refreshed);
      applyLead(refreshed, false);
      setNotice(
        refreshed.stage.id !== lead.stage.id
          ? `Cadastro do cliente atualizado. Lead avançou automaticamente para ${refreshed.stage.name}.`
          : 'Cadastro do cliente atualizado.',
      );
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  async function handleVenueSaved(_message: string, venue: Venue) {
    setVenueModalOpen(false);

    if (!lead) {
      return;
    }

    try {
      const updated = await updateCrmLead(lead.id, { venueId: venue.id });
      triggerCompletionAnimation(lead, updated);
      applyLead(updated, true);
      setNotice(
        updated.stage.id !== lead.stage.id
          ? `Local do evento vinculado. Lead avançou automaticamente para ${updated.stage.name}.`
          : 'Local do evento vinculado.',
      );
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!lead || !form || !canEdit) {
      return;
    }

    const formElement = event.currentTarget;
    const issues = collectFormIssues(formElement, {
      fieldLabels: {
        'crm-lead-event-name': 'Nome do evento',
        'crm-client-budget': 'Orçamento previsto pelo cliente',
        'crm-lead-expected-at': 'Data prevista do evento',
      },
    });

    if (validation.showIssues(issues, { form: formElement })) {
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const hours = Number(form.durationHours || 0);
      const minutes = Number(form.durationMinutes || 0);
      const totalMinutes = hours * 60 + minutes;

      const updated = await updateCrmLead(lead.id, {
        eventName: form.eventName.trim(),
        ownerUserId: form.ownerUserId || null,
        leadSourceId: form.leadSourceId || null,
        eventTypeId: form.eventTypeId || undefined,
        eventComplexityId: form.eventComplexityId || null,
        agencyPersonId: form.agencyPersonId || null,
        clientPersonId: form.clientPersonId || null,
        clientPendingViaAgency: form.clientPendingViaAgency,
        clientBudgetCents: form.clientBudgetCents,
        contractPartyType:
          form.contractPartyType === 'PF' || form.contractPartyType === 'PJ'
            ? form.contractPartyType
            : null,
        venueId: form.venueId || null,
        expectedEventAt: isoFromDateTimeInput(form.expectedEventAt),
        eventDurationMinutes: totalMinutes > 0 ? totalMinutes : null,
        notes: form.notes.trim() || null,
        video: form.production.video.trim(),
        pisoLightWay: form.production.pisoLightWay.trim(),
        pixelLine: form.production.pixelLine.trim(),
        djPersonId: form.production.djPersonId,
        djName: form.production.djName,
        vjPersonId: form.production.vjPersonId,
        vjName: form.production.vjName,
        bandPersonId: form.production.bandPersonId,
        bandName: form.production.bandName,
        collaboratorUserIds: collaboratorIds,
        eventLineIds: form.eventLineIds,
      });

      triggerCompletionAnimation(lead, updated);
      applyLead(updated, true);
      setNotice(
        updated.stage.id !== lead.stage.id
          ? `Dados salvos. Lead avançou automaticamente para ${updated.stage.name}.`
          : 'Dados do lead salvos.',
      );
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError, {
        form: formElement,
        fieldLabels: {
          eventName: 'Nome do evento',
          eventTypeId: 'Tipo do evento',
          eventComplexityId: 'Complexidade do evento',
          ownerUserId: 'Produtor responsável',
          clientPersonId: 'Cliente',
          agencyPersonId: 'Assessoria',
          expectedEventAt: 'Data prevista do evento',
          eventDurationMinutes: 'Duração do evento',
        },
      });
      setError(validationShown ? null : getErrorMessage(caughtError));
    } finally {
      setSaving(false);
    }
  }

  async function handleLose() {
    if (!lead || !canEdit) {
      return;
    }

    if (!lossReasonId) {
      validation.showIssues(
        [
          {
            fieldId: 'crm-loss-reason',
            message: 'Selecione o motivo da perda.',
          },
        ],
        { title: 'Informe o motivo da perda' },
      );
      return;
    }

    setLosing(true);
    setActionError(null);

    try {
      const updated = await loseCrmLead(lead.id, {
        lossReasonId: lossReasonId || null,
        lossNotes: lossNotes.trim() || null,
      });
      applyLead(updated, true);
      setLostOpen(false);
      setLossReasonId('');
      setLossNotes('');
      setNotice('Lead marcado como perdido.');
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError);
      setActionError(
        validationShown ? null : getErrorMessage(caughtError),
      );
    } finally {
      setLosing(false);
    }
  }

  async function handleReopen() {
    if (!lead || !canEdit) {
      return;
    }

    setActionBusy(true);
    setActionError(null);

    try {
      const updated = await reopenCrmLead(lead.id);
      triggerCompletionAnimation(lead, updated);
      applyLead(updated, true);
      setNotice(
        updated.stage.id !== lead.stage.id
          ? `Lead reaberto e avançou automaticamente para ${updated.stage.name}.`
          : 'Lead reaberto.',
      );
    } catch (caughtError) {
      setActionError(getErrorMessage(caughtError));
    } finally {
      setActionBusy(false);
    }
  }

  async function handleActivitySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!lead || !activityMode || !canEdit) {
      return;
    }

    const formElement = event.currentTarget;
    const issues = collectFormIssues(formElement, {
      fieldLabels: {
        'crm-activity-title': 'Título',
        'crm-activity-due': 'Prazo',
      },
    });

    if (activityMode === 'USER_TASK' && !activityDueAt) {
      issues.push({
        fieldId: 'crm-activity-due',
        message: 'Informe o prazo do follow-up.',
      });
    }

    if (validation.showIssues(issues, { form: formElement })) {
      return;
    }

    setActivitySubmitting(true);
    setActivityError(null);

    try {
      const updated = await createCrmLeadActivity(lead.id, {
        activityType: activityMode,
        title: activityTitle.trim(),
        description: activityDescription.trim() || null,
        dueAt:
          activityMode === 'USER_TASK'
            ? isoFromDateTimeInput(activityDueAt)
            : null,
      });
      applyLead(updated, false);
      setActivityMode(null);
      setActivityTitle('');
      setActivityDescription('');
      setActivityDueAt('');
      setNotice(
        activityMode === 'USER_TASK'
          ? 'Follow-up criado.'
          : 'Anotação registrada.',
      );
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError, {
        form: formElement,
        fieldLabels: {
          title: 'Título',
          dueAt: 'Prazo',
        },
      });
      setActivityError(validationShown ? null : getErrorMessage(caughtError));
    } finally {
      setActivitySubmitting(false);
    }
  }

  async function handleCompleteActivity(
    activity: CrmLeadActivity,
    notes: string | null,
  ) {
    if (!lead || !canEdit) {
      return;
    }

    const updated = await completeCrmLeadActivity(lead.id, activity.id, notes);
    const stageChanged = updated.stage.id !== lead.stage.id;
    triggerCompletionAnimation(lead, updated);
    applyLead(updated, false);
    setNotice(
      stageChanged
        ? `Tarefa concluída. Lead avançou automaticamente para ${updated.stage.name}.`
        : 'Tarefa concluída.',
    );
  }

  async function handleApproveDocument(document: CrmLeadDocument) {
    if (!lead || !canEdit) {
      return;
    }

    try {
      const updated = await approveCrmLeadDocument(lead.id, document.id);
      const stageChanged = updated.stage.id !== lead.stage.id;
      triggerCompletionAnimation(lead, updated);
      applyLead(updated, false);
      setNotice(
        stageChanged
          ? `${document.kind === 'BUDGET' ? 'Orçamento' : 'Projeto'} versão ${String(
              document.versionNumber,
            ).padStart(2, '0')} aprovado. Lead avançou automaticamente para ${updated.stage.name}.`
          : `${document.kind === 'BUDGET' ? 'Orçamento' : 'Projeto'} versão ${String(
              document.versionNumber,
            ).padStart(2, '0')} aprovado.`,
      );
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  async function handleConfirmDeleteDocument() {
    if (!lead || !deleteDocument || !canEdit) {
      return;
    }

    setDeletingDocument(true);
    setError(null);

    try {
      const updated = await deleteCrmLeadDocument(lead.id, deleteDocument.id);
      applyLead(updated, false);
      setDeleteDocument(null);
      setNotice('Documento excluído.');
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setDeletingDocument(false);
    }
  }

  async function handleViewDocument(document: CrmLeadDocument) {
    if (!lead) {
      return;
    }

    const popup = window.open('', '_blank');

    try {
      const blob = await fetchCrmLeadDocumentBlob(lead.id, document.id);
      const url = URL.createObjectURL(blob);

      if (popup) {
        popup.location.href = url;
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }

      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (caughtError) {
      popup?.close();
      setError(getErrorMessage(caughtError));
    }
  }

  async function handlePartyType(partyType: 'PF' | 'PJ') {
    if (!lead || !canEdit) {
      return;
    }

    try {
      const updated = await updateCrmLead(lead.id, {
        contractPartyType: partyType,
      });
      triggerCompletionAnimation(lead, updated);
      applyLead(updated, true);
      setNotice(
        updated.stage.id !== lead.stage.id
          ? `Contrato definido como ${partyType}. Lead avançou automaticamente para ${updated.stage.name}.`
          : `Contrato definido como ${partyType}.`,
      );
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  function openWinConfirmation() {
    if (!lead || !canEdit) {
      return;
    }

    if (!lead.canMarkAsWon || !lead.contractReadiness.isReady) {
      validation.showIssues(
        lead.contractReadiness.items
          .filter((item) => !item.satisfied)
          .map((item) => ({ message: item.label })),
        { title: 'Checklist pendente para enviar ao Ganho' },
      );
      return;
    }

    setWinError(null);
    setActionError(null);
    setConfirmWinOpen(true);
  }

  async function handleConfirmWinLead() {
    if (!lead || winBusy || !canEdit) {
      return;
    }

    setWinBusy(true);
    setWinError(null);
    setActionError(null);
    setError(null);

    try {
      const updated = await winCrmLead(lead.id);
      triggerCompletionAnimation(lead, updated);
      applyLead(updated, true, { announceStageChange: false });
      setConfirmWinOpen(false);
      setNotice(
        'Lead enviado para Ganho e fechado para edição. Evento criado com sucesso.',
      );
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError);
      const message = getErrorMessage(caughtError);
      if (!validationShown) {
        setWinError(message);
        setActionError(message);
      }
    } finally {
      setWinBusy(false);
    }
  }

  async function handleDownloadSignedPdf() {
    if (!lead?.activeContract) return;
    if (!lead.activeContract.canView) {
      setError('Você não possui acesso ao contrato deste lead.');
      return;
    }

    setContractPdfBusy(true);
    setError(null);

    try {
      const blob = await fetchSignedContractPdfBlob(lead.activeContract.id);
      downloadBlob(blob, `${lead.activeContract.contractNumber}-assinado.pdf`);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setContractPdfBusy(false);
    }
  }

  function toggleEventLine(lineId: string) {
    if (!form) {
      return;
    }

    patchForm({
      eventLineIds: form.eventLineIds.includes(lineId)
        ? form.eventLineIds.filter((id) => id !== lineId)
        : [...form.eventLineIds, lineId],
    });
  }

  function jumpToSection(section: LeadSectionId) {
    setActiveSection(section);
    const sectionId = `lead-section-${section}`;
    const container = leftScrollRef.current;
    const target =
      container?.querySelector<HTMLElement>(`#${sectionId}`) ??
      document.getElementById(sectionId);

    if (!container || !target) {
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const topOffset = 16;
    const nextScrollTop = Math.max(
      0,
      container.scrollTop + (targetRect.top - containerRect.top) - topOffset,
    );

    container.scrollTo({ top: nextScrollTop, behavior: 'smooth' });
  }

  const suggestedAgencyCategoryId = categories.find(
    (category) => category.slug === 'assessoria',
  )?.id;
  const suggestedClientCategoryId = categories.find(
    (category) => category.slug === 'cliente',
  )?.id;

  const clientNeedsData =
    lead?.contractReadiness.items.some(
      (item) => item.category === 'CLIENT' && !item.satisfied,
    ) ?? false;

  const hasTempClient = Boolean(
    lead &&
      !lead.client &&
      (lead.tempClientName || lead.tempClientPhone || lead.tempClientEmail),
  );

  const clientStatusBadge = lead?.client ? (
    <Badge variant="success" className="gap-1">
      <CheckCircle2 className="size-3" />
      Cadastrado
    </Badge>
  ) : hasTempClient ? (
    <Badge variant="warning" className="gap-1">
      <Clock className="size-3" />
      Cadastro temporário
    </Badge>
  ) : lead?.clientPendingViaAgency ? (
    <Badge variant="outline" className="gap-1">
      <Link2 className="size-3" />
      Via assessoria
    </Badge>
  ) : (
    <Badge variant="muted">Não vinculado</Badge>
  );

  const activeComplexityIds = new Set(
    options.eventComplexities
      .filter((complexity) => complexity.isActive)
      .map((complexity) => complexity.id),
  );
  const savedEventComplexity = lead?.eventComplexity ?? null;
  const savedComplexityIsInactive = Boolean(
    savedEventComplexity && !activeComplexityIds.has(savedEventComplexity.id),
  );

  const orderedActivities = useMemo(() => {
    if (!lead) {
      return [];
    }

    const sorted = [...lead.activities].sort((a, b) => b.seq - a.seq);
    const currentStageTask = sorted.find(
      (activity) =>
        activity.activityType === 'STAGE_TASK' &&
        activity.stageId === lead.stage.id &&
        !activity.completedAt,
    );

    if (!currentStageTask) {
      return sorted;
    }

    return [
      currentStageTask,
      ...sorted.filter((activity) => activity.id !== currentStageTask.id),
    ];
  }, [lead]);

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="h-[92dvh] max-h-[92dvh] w-[calc(100%-0.5rem)] max-w-6xl lg:h-[90dvh] lg:max-h-[90dvh]"
          data-crm-lead-detail-dialog="true"
          showCloseButton
        >
          <DialogHeader className="shrink-0 px-4 py-3 pr-12 sm:px-6 sm:pr-12">
            <div className="flex flex-wrap items-center gap-2 pr-6">
              <DialogTitle className="max-w-full min-w-0 truncate text-base sm:text-lg">
                {lead?.eventName ?? 'Lead'}
              </DialogTitle>
              {lead ? (
                <>
                  <Badge
                    variant="outline"
                    className="shrink-0 font-mono text-[11px] tracking-tight"
                  >
                    {lead.leadCode}
                  </Badge>
                  <span
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium"
                    style={{
                      borderColor: `${lead.stage.color}55`,
                      backgroundColor: `${lead.stage.color}12`,
                      color: lead.stage.color,
                    }}
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: lead.stage.color }}
                    />
                    {lead.stage.name}
                  </span>
                  {lead.lostAt ? (
                    <Badge variant="destructive" className="gap-1">
                      <ThumbsDown className="size-3" />
                      Perdido
                    </Badge>
                  ) : null}
                  {lead.stage.stageKind === 'WON' ? (
                    <Badge variant="success" className="gap-1">
                      <CheckCircle2 className="size-3" />
                      Ganho
                    </Badge>
                  ) : null}
                  <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
                    {!lead.lostAt && canEdit ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                        onClick={() => setLostOpen(true)}
                      >
                        <ThumbsDown className="size-4" />
                        Lead Perdido
                      </Button>
                    ) : null}
                    {canDeleteRecords ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        data-delete-record-button="true"
                        onClick={() => setConfirmDeleteLeadOpen(true)}
                        className="gap-1.5 text-red-600 hover:bg-red-50 hover:text-red-700"
                        aria-label={`Excluir lead ${lead.eventName}`}
                      >
                        <Trash2 className="size-3.5" />
                        Excluir lead
                      </Button>
                    ) : null}
                  </div>
                </>
              ) : null}
            </div>
            <DialogDescription>
              {lead
                ? `Responsável: ${lead.owner?.name ?? 'Sem produtor'} · ${
                    lead.client?.displayName ??
                    lead.tempClientName ??
                    (lead.clientPendingViaAgency
                      ? 'Cliente via assessoria (pendente)'
                      : 'Cliente não vinculado')
                  }`
                : 'Carregando dados do lead...'}
            </DialogDescription>
          </DialogHeader>

          {lead ? (
            <div className="flex shrink-0 gap-1.5 border-b border-zinc-200/80 bg-[#efede7]/70 px-4 py-2 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileTab('data')}
                className={cn(
                  'flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-all',
                  mobileTab === 'data'
                    ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-900/10'
                    : 'text-zinc-600 hover:text-zinc-900',
                )}
              >
                <FileText className="size-4 text-amber-600" />
                Dados
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('history')}
                className={cn(
                  'flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-all',
                  mobileTab === 'history'
                    ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-900/10'
                    : 'text-zinc-600 hover:text-zinc-900',
                )}
              >
                <History className="size-4 text-amber-600" />
                Histórico / Tarefas (
                {lead.activities.filter((activity) => !activity.completedAt).length})
              </button>
            </div>
          ) : null}

          {lead && isLockedForEditing ? (
            <div
              data-crm-locked-banner="true"
              className="flex shrink-0 flex-col gap-3 border-b border-emerald-200/80 bg-emerald-50/90 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-2xl border border-emerald-300/80 bg-white text-emerald-700 shadow-xs">
                  <LockKeyhole className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-emerald-950">
                    Lead fechado para edição
                  </p>
                  <p className="mt-0.5 text-xs leading-5 break-words text-emerald-800">
                    Este lead foi enviado para Ganho e está fechado para edição.
                    Qualquer alteração futura deve ser feita diretamente na tela
                    do evento criado.
                  </p>
                  {lead.linkedEvent ? (
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-emerald-900">
                      <CalendarCheck className="size-3.5 shrink-0" />
                      Evento
                      <span className="font-mono font-semibold">
                        {lead.linkedEvent.eventCode}
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        {lead.linkedEvent.status}
                      </Badge>
                    </p>
                  ) : null}
                </div>
              </div>
              {lead.linkedEvent ? (
                <Button
                  type="button"
                  size="sm"
                  data-crm-open-created-event="true"
                  className="min-h-11 w-full shrink-0 rounded-xl bg-emerald-600 px-4 font-semibold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-700 sm:w-auto"
                  onClick={() =>
                    navigate(`/eventos/${lead.linkedEvent?.id ?? ''}`)
                  }
                >
                  <ArrowRight className="size-4" />
                  Abrir evento criado
                </Button>
              ) : null}
            </div>
          ) : null}

          {lead && canMarkAsWon ? (
            <div
              data-crm-can-mark-won-card="true"
              className="shrink-0 border-b border-emerald-200/80 bg-emerald-50/90 px-4 py-3 sm:px-6"
            >
              <div className="flex min-w-0 flex-col gap-3 rounded-2xl border-2 border-emerald-400/80 bg-emerald-50/90 p-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-emerald-300/80 bg-white text-emerald-700 shadow-xs">
                    <Trophy className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-emerald-950">
                      Checklist do contrato concluído
                      <Badge variant="success" className="shrink-0">
                        Pronto para Ganho
                      </Badge>
                    </p>
                    <p className="mt-0.5 text-xs leading-5 break-words text-emerald-800">
                      O lead está pronto para virar evento. Ao enviar para Ganho,
                      o lead será fechado para edição e o evento será criado
                      automaticamente.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  data-crm-send-to-won-button="true"
                  className="min-h-[44px] w-full shrink-0 bg-emerald-600 px-5 font-semibold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-700 sm:w-auto"
                  onClick={openWinConfirmation}
                >
                  <Trophy className="size-4" />
                  Enviar para ganho
                </Button>
              </div>
            </div>
          ) : null}

          {loading ? (
            <div className="flex min-h-64 flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Carregando lead...
            </div>
          ) : error && !lead ? (
            <div className="flex min-h-64 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              <AlertTriangle className="size-8 text-red-500" />
              <p className="text-sm text-red-700">{error}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (leadId) {
                    setLoading(true);
                    setError(null);
                    void getCrmLead(leadId)
                      .then((loaded) => {
                        setLead(loaded);
                        setForm(buildForm(loaded));
                        setAgencySelected(loaded.agency);
                        setClientSelected(loaded.client);
                        setVenueSelected(loaded.venue);
                        setCollaboratorIds(
                          loaded.collaborators.map((collaborator) => collaborator.id),
                        );
                      })
                      .catch((caughtError) => setError(getErrorMessage(caughtError)))
                      .finally(() => setLoading(false));
                  }
                }}
              >
                <RefreshCw className="size-4" />
                Tentar novamente
              </Button>
            </div>
          ) : lead && form ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-clip lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:grid-rows-[minmax(0,1fr)]">
              {/* Left column */}
              <div
                className={cn(
                  'min-h-0 min-w-0 flex-1 flex-col overflow-clip bg-[#faf9f7]',
                  mobileTab === 'data' ? 'flex' : 'hidden lg:flex',
                )}
              >
                <nav
                  aria-label="Navegação rápida do lead"
                  className="shrink-0 border-b border-black/[0.06] bg-white/85 px-4 py-2.5 backdrop-blur sm:px-6"
                >
                  <div className="sv-kanban-scroll-hidden flex max-w-full items-center gap-1.5 overflow-x-auto">
                    {LEAD_SECTION_SHORTCUTS.map((section) => {
                      const active = activeSection === section.id;

                      return (
                        <button
                          key={section.id}
                          type="button"
                          data-lead-section-shortcut={section.id}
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
                </nav>

                <div
                  ref={leftScrollRef}
                  data-lead-left-scroll="true"
                  className="min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain bg-[#faf9f7] px-3 pt-4 pb-28 sm:space-y-5 sm:px-6 sm:pt-5 sm:pb-32"
                >
                  {error ? (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
                    >
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  ) : null}
                  {notice ? (
                    <div
                      role="status"
                      className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-xs text-emerald-800 shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
                    >
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                      <span>{notice}</span>
                    </div>
                  ) : null}
                  {actionError ? (
                    <p
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
                    >
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                      <span>{actionError}</span>
                    </p>
                  ) : null}

                  {lead.stage.stageKind === 'TRIAGE' && !lead.owner ? (
                    <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
                      <p className="flex items-center gap-2 font-medium">
                        <Link2 className="size-4" />
                        Lead em Triagem sem produtor
                      </p>
                      <p className="mt-1 text-xs">
                        Selecione um produtor responsável abaixo para avançar automaticamente
                        para a Etapa 1 (Raio-X do Evento).
                      </p>
                    </div>
                  ) : null}

                  {lead.stage.stageKind === 'WON' ? (
                    <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
                      <p className="flex items-center gap-2 font-medium">
                        <CheckCircle2 className="size-4" />
                        Lead Ganho
                      </p>
                      <p className="mt-1 text-xs">
                        {lead.wonAt
                          ? `Ganho em ${formatDateTime(lead.wonAt)}.`
                          : 'Lead concluído pelo comercial.'}
                      </p>
                      {lead.linkedEvent ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-white/60 p-3">
                          <CalendarCheck className="size-4 text-emerald-700" />
                          <span className="font-mono text-xs font-semibold">
                            {lead.linkedEvent.eventCode}
                          </span>
                          <Badge variant="outline">{lead.linkedEvent.status}</Badge>
                        </div>
                      ) : null}

                      {!lead.activeContract ? (
                        <p className="mt-2 text-xs">
                          Enviado para o setor Adm/Financeiro para elaboração do contrato.
                        </p>
                      ) : (
                        <div className="mt-3 space-y-2 rounded-lg border border-emerald-200 bg-white/60 p-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold">
                              {lead.activeContract.contractNumber}
                            </span>
                            <ContractStatusBadge status={lead.activeContract.status} />
                          </div>
                          {!lead.activeContract.canView ? (
                            <p className="text-xs text-emerald-800">
                              Status resumido do contrato. Você não possui acesso ao arquivo.
                            </p>
                          ) : null}
                        </div>
                      )}

                      {!lead.activeContract && canManageContracts ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="mt-2 border-emerald-300 bg-white/70 text-emerald-800"
                          onClick={() => navigate('/adm-financeiro?tab=contratos')}
                        >
                          <FileText className="size-4" />
                          Ir para Adm/Financeiro
                        </Button>
                      ) : null}

                      {lead.activeContract?.canView && canAccessContracts ? (
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="border-emerald-300 bg-white/70 text-emerald-800"
                            onClick={() =>
                              navigate('/adm-financeiro?tab=contratos')
                            }
                          >
                            <FileText className="size-4" />
                            Ver em Adm/Financeiro
                          </Button>
                          {lead.activeContract.hasSignedPdf ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="border-emerald-300 bg-white/70 text-emerald-800"
                              onClick={() => void handleDownloadSignedPdf()}
                              disabled={contractPdfBusy}
                            >
                              <Download className="size-4" />
                              Baixar PDF Assinado
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {lead.lostAt ? (
                    <div className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-red-800">
                          Lead marcado como perdido
                        </p>
                        <p className="mt-1 text-xs text-red-700">
                          {lead.lossReason?.name ?? 'Motivo não informado'}
                          {lead.lostAt ? ` · ${formatDateTime(lead.lostAt)}` : ''}
                        </p>
                        {lead.lossNotes ? (
                          <p className="mt-1 text-xs whitespace-pre-line text-red-700">
                            {lead.lossNotes}
                          </p>
                        ) : null}
                      </div>
                      {canEdit ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void handleReopen()}
                          disabled={actionBusy}
                        >
                          <RotateCcw className="size-4" />
                          Reabrir lead
                        </Button>
                      ) : null}
                    </div>
                  ) : null}

                  <form
                    id="lead-data-form"
                    onSubmit={handleSave}
                    className="space-y-4 sm:space-y-5"
                    noValidate
                  >
                    <fieldset
                      disabled={!canEdit}
                      className="m-0 min-w-0 space-y-4 border-0 p-0 sm:space-y-5"
                    >
                      <LeadSectionCard
                        id="lead-section-evento"
                        cardKey="evento"
                        icon={CalendarClock}
                        title="Dados do Evento"
                        description="O que é, quando acontece e qual o formato do evento."
                        highlighted={activeSection === 'evento'}
                      >
                        <div className="space-y-4">
                          <div className="space-y-2">
                            <Label htmlFor="crm-lead-event-name">Nome do evento *</Label>
                            <Input
                              id="crm-lead-event-name"
                              value={form.eventName}
                              onChange={(event) =>
                                patchForm({ eventName: event.target.value })
                              }
                              required
                            />
                          </div>

                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="min-w-0 space-y-2">
                              <Label htmlFor="crm-lead-event-type">Tipo do evento</Label>
                              <Select
                                id="crm-lead-event-type"
                                value={form.eventTypeId}
                                onChange={(event) =>
                                  patchForm({ eventTypeId: event.target.value })
                                }
                              >
                                <option value="">Não informado</option>
                                {options.eventTypes
                                  .filter((eventType) => eventType.isActive)
                                  .map((eventType) => (
                                    <option key={eventType.id} value={eventType.id}>
                                      {eventType.name}
                                    </option>
                                  ))}
                              </Select>
                            </div>

                            <div className="min-w-0 space-y-2">
                              <Label htmlFor="crm-lead-event-complexity">
                                Complexidade do evento
                              </Label>
                              <Select
                                id="crm-lead-event-complexity"
                                value={form.eventComplexityId}
                                onChange={(event) =>
                                  patchForm({
                                    eventComplexityId: event.target.value,
                                  })
                                }
                              >
                                <option value="">Não informada</option>
                                {options.eventComplexities
                                  .filter((complexity) => complexity.isActive)
                                  .map((complexity) => (
                                    <option
                                      key={complexity.id}
                                      value={complexity.id}
                                    >
                                      {complexity.name}
                                    </option>
                                  ))}
                                {savedComplexityIsInactive &&
                                savedEventComplexity &&
                                form.eventComplexityId ===
                                  savedEventComplexity.id ? (
                                  <option value={savedEventComplexity.id}>
                                    {savedEventComplexity.name} (inativa)
                                  </option>
                                ) : null}
                              </Select>
                            </div>

                            <div className="min-w-0 space-y-2">
                              <Label htmlFor="crm-lead-date">Data e hora prevista</Label>
                              <DateTimePicker
                                id="crm-lead-date"
                                value={form.expectedEventAt}
                                onChange={(value) =>
                                  patchForm({ expectedEventAt: value })
                                }
                                placeholder="Selecione data e hora"
                              />
                            </div>

                            <div className="min-w-0 space-y-2">
                              <Label>Duração do evento</Label>
                              <div className="grid grid-cols-2 gap-3">
                                <div className="relative min-w-0">
                                  <Input
                                    id="crm-lead-duration-hours"
                                    value={form.durationHours}
                                    onChange={(event) =>
                                      patchForm({
                                        durationHours: digitsOnly(
                                          event.target.value,
                                        ).slice(0, 3),
                                      })
                                    }
                                    inputMode="numeric"
                                    placeholder="Horas"
                                    aria-label="Horas de duração"
                                  />
                                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                                    h
                                  </span>
                                </div>
                                <div className="relative min-w-0">
                                  <Input
                                    id="crm-lead-duration-minutes"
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
                                  />
                                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                                    min
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>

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
                                      onClick={() => toggleEventLine(line.id)}
                                      aria-pressed={selected}
                                      className={cn(
                                        'flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors',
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
                        </div>
                      </LeadSectionCard>

                      <LeadSectionCard
                        id="lead-section-tecnica"
                        cardKey="tecnica"
                        icon={Sparkles}
                        title="Técnica & Atrações"
                        description="Vídeo, PISO LIGHT WAY, PIXEL LINE, DJ, VJ e Banda do evento."
                        highlighted={activeSection === 'evento'}
                      >
                        <ProductionFieldsFields
                          value={form.production}
                          onChange={patchProduction}
                          disabled={!canEdit}
                          idPrefix="crm-lead"
                        />
                      </LeadSectionCard>

                      <LeadSectionCard
                        id="lead-section-comercial"
                        cardKey="comercial"
                        icon={Users}
                        title="Comercial & Equipe"
                        description="Origem, valor percebido e responsáveis pelo lead."
                        highlighted={activeSection === 'comercial'}
                      >
                        <div className="space-y-4">
                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="min-w-0 space-y-2">
                              <Label>Origem do lead</Label>
                              <Select
                                value={form.leadSourceId}
                                onChange={(event) =>
                                  patchForm({ leadSourceId: event.target.value })
                                }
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
                              <Label htmlFor="crm-client-budget">
                                Valor previsto pelo cliente
                              </Label>
                              <div className="relative">
                                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                                  R$
                                </span>
                                <Input
                                  id="crm-client-budget"
                                  value={currencyInputFromCents(
                                    form.clientBudgetCents,
                                  )}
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
                                />
                              </div>
                              <p className="text-[11px] leading-4 text-zinc-500">
                                Percepção de valor informada pelo cliente. Não
                                substitui o orçamento oficial aprovado.
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="min-w-0 space-y-2">
                              <Label htmlFor="crm-lead-owner">Produtor responsável</Label>
                              <SearchableSelect
                                id="crm-lead-owner"
                                value={form.ownerUserId || null}
                                onChange={(value) =>
                                  patchForm({ ownerUserId: value ?? '' })
                                }
                                placeholder="Sem produtor (Triagem)"
                                searchPlaceholder="Buscar produtor..."
                                allowClear
                                options={options.owners.map((owner) => ({
                                  value: owner.id,
                                  label: owner.name,
                                }))}
                                disabled={!canEdit}
                              />
                            </div>

                            <div className="min-w-0 space-y-2">
                              <Label>Colaboradores (Colab)</Label>
                              <UserMultiSelect
                                users={options.owners}
                                selectedIds={collaboratorIds}
                                onChange={setCollaboratorIds}
                                disabled={!lead.canEdit}
                              />
                              <p className="text-[11px] leading-4 text-zinc-500">
                                Colaboradores podem editar este lead, tarefas,
                                documentos e contratos.
                              </p>
                            </div>
                          </div>
                        </div>
                      </LeadSectionCard>

                      <LeadSectionCard
                        id="lead-section-cliente"
                        cardKey="cliente"
                        icon={UserRound}
                        title="Cliente"
                        description="Pessoa física ou jurídica que contratará o evento."
                        action={clientStatusBadge}
                        highlighted={activeSection === 'cliente'}
                      >
                        <div className="space-y-4">
                          {!lead.client &&
                          (lead.tempClientName ||
                            lead.tempClientPhone ||
                            lead.tempClientEmail) ? (
                            <div className="space-y-3 rounded-2xl border border-amber-300/80 bg-amber-50/80 p-4">
                              <div className="flex items-start gap-3">
                                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-100/80 text-amber-800">
                                  <AlertTriangle className="size-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-amber-950">
                                    Cliente com cadastro temporário
                                  </p>
                                  <p className="mt-1 text-xs leading-5 text-amber-800">
                                    Esses dados foram informados na criação do lead.
                                    Complete o cadastro definitivo para liberar o
                                    contrato.
                                  </p>
                                </div>
                              </div>

                              <dl className="grid gap-2 rounded-xl border border-amber-200/70 bg-white/65 p-3 text-xs text-amber-900 sm:grid-cols-2">
                                <div className="min-w-0 sm:col-span-2">
                                  <dt className="text-[10px] font-semibold tracking-wide text-amber-700 uppercase">
                                    Nome informado
                                  </dt>
                                  <dd className="mt-0.5 font-medium break-words">
                                    {lead.tempClientName ?? 'Nome não informado'}
                                  </dd>
                                </div>
                                <div className="min-w-0">
                                  <dt className="text-[10px] font-semibold tracking-wide text-amber-700 uppercase">
                                    Telefone
                                  </dt>
                                  <dd className="mt-0.5 break-words">
                                    {lead.tempClientPhone ?? '—'}
                                  </dd>
                                </div>
                                <div className="min-w-0">
                                  <dt className="text-[10px] font-semibold tracking-wide text-amber-700 uppercase">
                                    E-mail
                                  </dt>
                                  <dd className="mt-0.5 break-words">
                                    {lead.tempClientEmail ?? '—'}
                                  </dd>
                                </div>
                              </dl>

                              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                                <Button
                                  type="button"
                                  size="sm"
                                  className="min-h-11"
                                  onClick={() =>
                                    setPersonModal({ kind: 'client-temp', person: null })
                                  }
                                  disabled={!lead.canEdit}
                                >
                                  <Plus className="size-4" />
                                  Completar e criar cadastro do cliente
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="min-h-11"
                                  onClick={() => {
                                    setLinkClientSelected(null);
                                    setLinkClientError(null);
                                    setLinkClientBusy(false);
                                    setLinkClientOpen(true);
                                  }}
                                  disabled={!lead.canEdit}
                                >
                                  <Link2 className="size-4" />
                                  Vincular cliente já cadastrado
                                </Button>
                              </div>
                            </div>
                          ) : null}

                          {!hasTempClient ? (
                            <>
                              <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-[#faf9f7] p-3">
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-zinc-800">
                                    Lead veio por assessoria (sem dados do cliente)
                                  </p>
                                  <p className="mt-0.5 text-xs leading-5 text-zinc-500">
                                    Marque quando a assessoria ainda não enviou o
                                    cadastro do cliente.
                                  </p>
                                </div>
                                <Switch
                                  checked={form.clientPendingViaAgency}
                                  onCheckedChange={(checked) =>
                                    patchForm({ clientPendingViaAgency: checked })
                                  }
                                  disabled={!canEdit}
                                  aria-label="Cliente pendente via assessoria"
                                />
                              </div>

                              <CrmPersonPicker
                                selected={clientSelected}
                                onSelect={(person) => {
                                  setClientSelected(person);
                                  patchForm({
                                    clientPersonId: person?.id ?? '',
                                    contractPartyType: '',
                                  });
                                }}
                                categorySlug="cliente"
                                placeholder="Buscar cliente..."
                                emptyMessage="Nenhum cliente encontrado."
                                createLabel="Novo Cliente"
                                onCreateNew={() => openCreatePerson('client')}
                                disabled={!canEdit}
                              />

                              {lead.client ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => void openEditClient()}
                                  disabled={personLoading}
                                >
                                  {personLoading ? (
                                    <Loader2 className="size-4 animate-spin" />
                                  ) : (
                                    <Pencil className="size-4" />
                                  )}
                                  Editar cadastro do cliente
                                </Button>
                              ) : null}
                            </>
                          ) : null}

                          {lead.client?.isPf && lead.client?.isPj ? (
                            <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                              <Label>Contrato como *</Label>
                              <div className="grid grid-cols-2 gap-2">
                                {(['PF', 'PJ'] as const).map((partyType) => (
                                  <button
                                    key={partyType}
                                    type="button"
                                    onClick={() => void handlePartyType(partyType)}
                                    disabled={!canEdit}
                                    className={cn(
                                      'min-h-11 rounded-lg border px-3 text-sm font-medium transition-colors',
                                      form.contractPartyType === partyType
                                        ? 'border-primary bg-primary text-primary-foreground'
                                        : 'border-border bg-background hover:bg-muted',
                                    )}
                                  >
                                    {partyType === 'PF'
                                      ? 'Pessoa Física (PF)'
                                      : 'Pessoa Jurídica (PJ)'}
                                  </button>
                                ))}
                              </div>
                              <p className="text-xs leading-5 text-amber-800">
                                Este cliente possui PF e PJ. Escolha qual documento
                                será usado no contrato.
                              </p>
                            </div>
                          ) : null}
                        </div>
                      </LeadSectionCard>

                      <div
                        id="lead-section-parceiros"
                        data-section-highlighted={
                          activeSection === 'parceiros' ? 'true' : undefined
                        }
                        className="space-y-4 sm:space-y-5"
                      >
                        <LeadSectionCard
                          cardKey="assessoria"
                          icon={Building2}
                          title="Assessoria"
                          description="Opcional. Vincule a assessoria responsável pelo cliente."
                          highlighted={activeSection === 'parceiros'}
                          action={
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="shrink-0"
                              onClick={() => openCreatePerson('agency')}
                              disabled={!canEdit}
                            >
                              <Plus className="size-4" />
                              Nova Assessoria
                            </Button>
                          }
                        >
                          <CrmPersonPicker
                            selected={agencySelected}
                            onSelect={(person) => {
                              setAgencySelected(person);
                              patchForm({ agencyPersonId: person?.id ?? '' });
                            }}
                            categorySlug="assessoria"
                            placeholder="Buscar assessoria..."
                            emptyMessage="Nenhuma assessoria encontrada."
                            disabled={!canEdit}
                          />
                        </LeadSectionCard>

                        <LeadSectionCard
                          cardKey="local"
                          icon={MapPin}
                          title="Local do evento"
                          description="Espaço onde o evento será realizado."
                          highlighted={activeSection === 'parceiros'}
                          action={
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="shrink-0"
                              onClick={() => setVenueModalOpen(true)}
                              disabled={!canEdit}
                            >
                              <Plus className="size-4" />
                              Novo Local
                            </Button>
                          }
                        >
                          <CrmVenuePicker
                            selected={venueSelected}
                            onSelect={(venue) => {
                              setVenueSelected(venue);
                              patchForm({ venueId: venue?.id ?? '' });
                            }}
                            disabled={!canEdit}
                          />
                        </LeadSectionCard>
                      </div>

                      <LeadSectionCard
                        id="lead-section-observacoes"
                        cardKey="observacoes"
                        icon={MessageSquarePlus}
                        title="Observações importantes"
                        description="Visão comercial, preferências e alinhamentos internos."
                        highlighted={activeSection === 'observacoes'}
                      >
                        <Textarea
                          id="crm-lead-notes"
                          aria-label="Observações importantes"
                          value={form.notes}
                          onChange={(event) => patchForm({ notes: event.target.value })}
                          rows={4}
                          maxLength={5000}
                          className="min-h-28 resize-y leading-6"
                          placeholder="Observações sobre o lead..."
                        />
                      </LeadSectionCard>
                    </fieldset>
                  </form>

                  <section
                    id="lead-section-documentos"
                    data-section-highlighted={
                      activeSection === 'documentos' ? 'true' : undefined
                    }
                    className="space-y-4 sm:space-y-5"
                  >
                    <DocumentsManager
                      kind="BUDGET"
                      documents={lead.documents.budgets}
                      canManage={canEdit}
                      highlighted={activeSection === 'documentos'}
                      onUpload={() => {
                        setUploadKind('BUDGET');
                      }}
                      onApprove={(document) => void handleApproveDocument(document)}
                      onDelete={setDeleteDocument}
                      onView={(document) => void handleViewDocument(document)}
                    />

                    <DocumentsManager
                      kind="PROJECT"
                      documents={lead.documents.projects}
                      canManage={canEdit}
                      highlighted={activeSection === 'documentos'}
                      onUpload={() => {
                        setUploadKind('PROJECT');
                      }}
                      onApprove={(document) => void handleApproveDocument(document)}
                      onDelete={setDeleteDocument}
                      onView={(document) => void handleViewDocument(document)}
                    />
                  </section>
                </div>
              </div>

              {/* Right column */}
              <div
                ref={rightScrollRef}
                data-lead-right-scroll="true"
                className={cn(
                  'min-h-0 min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain border-t border-border/70 px-4 py-4 sm:px-6 lg:border-t-0 lg:border-l',
                  mobileTab !== 'history' && 'hidden lg:block',
                )}
              >
                {lead.stage.stageKind !== 'WON' ? (
                <section
                  className={cn(
                    'rounded-xl border p-4',
                    lead.stage.stageKind === 'CLOSING'
                      ? 'border-emerald-300 bg-emerald-50/50'
                      : 'border-border/70 bg-card',
                  )}
                >
                  <details
                    open={
                      lead.stage.stageKind === 'CLOSING' ||
                      lead.contractReadiness.isReady ||
                      Boolean(lead.activeContract)
                    }
                  >
                    <summary className="flex cursor-pointer list-none items-start justify-between gap-2">
                      <div className="flex items-start gap-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                          <ClipboardCheck className="size-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold">
                            {lead.stage.stageKind === 'CLOSING'
                              ? 'Dados obrigatórios para fechamento / contrato'
                              : 'Dados para contrato'}
                          </h3>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {lead.stage.stageKind === 'CLOSING'
                              ? lead.contractReadiness.isReady
                                ? 'Checklist completo. Use o botão Enviar para ganho no topo do modal para concluir o lead.'
                                : `${lead.contractReadiness.items.filter((item) => !item.satisfied).length} pendência(s) antes de enviar o lead ao Ganho.`
                              : lead.contractReadiness.isReady
                                ? 'Tudo pronto para o fechamento comercial.'
                                : `${lead.contractReadiness.items.filter((item) => !item.satisfied).length} pendência(s) para o contrato.`}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant={lead.contractReadiness.isReady ? 'success' : 'warning'}
                      >
                        {lead.contractReadiness.isReady ? 'Pronto' : 'Pendente'}
                      </Badge>
                    </summary>

                    <ul className="mt-4 space-y-2">
                      {lead.contractReadiness.items.map((item) => (
                        <ReadinessItem key={item.key} item={item} />
                      ))}
                    </ul>

                    {lead.contractReadiness.requiresPartyChoice ? (
                      <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
                        Escolha acima se o contrato será emitido como PF ou PJ.
                      </p>
                    ) : null}

                    {clientNeedsData ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-3"
                        onClick={() => {
                          if (!lead.client && lead.tempClientName) {
                            setPersonModal({ kind: 'client-temp', person: null });
                          } else {
                            void openEditClient();
                          }
                        }}
                      >
                        <Pencil className="size-4" />
                        {lead.client
                          ? 'Completar dados do cliente'
                          : lead.tempClientName
                            ? 'Completar cadastro do cliente'
                            : 'Cadastrar cliente'}
                      </Button>
                    ) : null}

                    {lead.stage.stageKind === 'CLOSING' && currentStage?.autoTaskInstructions ? (
                      <div className="mt-4 space-y-3 rounded-lg border border-emerald-300 bg-white/70 p-3">
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs leading-5 text-emerald-900">
                          <p className="font-semibold">
                            Instrução da Etapa 5 — {currentStage.name}
                          </p>
                          <p className="mt-1 whitespace-pre-line">
                            {currentStage.autoTaskInstructions}
                          </p>
                        </div>
                      </div>
                    ) : null}

                  </details>
                </section>
                ) : null}

                <div className="flex flex-wrap items-center gap-2">
                  {canEdit ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant={activityMode === 'NOTE' ? 'default' : 'outline'}
                        onClick={() => {
                          setActivityMode(activityMode === 'NOTE' ? null : 'NOTE');
                          setActivityError(null);
                        }}
                      >
                        <MessageSquarePlus className="size-4" />
                        Criar Registro
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={activityMode === 'USER_TASK' ? 'default' : 'outline'}
                        onClick={() => {
                          setActivityMode(
                            activityMode === 'USER_TASK' ? null : 'USER_TASK',
                          );
                          setActivityError(null);
                        }}
                      >
                        <Clock className="size-4" />
                        Criar Follow-up
                      </Button>
                    </>
                  ) : null}
                </div>

                {activityMode && canEdit ? (
                  <form
                    onSubmit={handleActivitySubmit}
                    className="space-y-3 rounded-xl border border-border/70 bg-card p-4"
                    noValidate
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold">
                        {activityMode === 'NOTE' ? 'Nova anotação' : 'Novo follow-up'}
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setActivityMode(null)}
                        aria-label="Fechar formulário"
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="crm-activity-title">Título *</Label>
                      <Input
                        id="crm-activity-title"
                        value={activityTitle}
                        onChange={(event) => setActivityTitle(event.target.value)}
                        required
                        minLength={2}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="crm-activity-description">Descrição</Label>
                      <Textarea
                        id="crm-activity-description"
                        value={activityDescription}
                        onChange={(event) =>
                          setActivityDescription(event.target.value)
                        }
                        rows={3}
                        maxLength={5000}
                      />
                    </div>
                    {activityMode === 'USER_TASK' ? (
                      <div className="space-y-2">
                        <Label htmlFor="crm-activity-due">Prazo *</Label>
                        <DateTimePicker
                          id="crm-activity-due"
                          value={activityDueAt}
                          onChange={setActivityDueAt}
                          placeholder="Selecione data e hora"
                          required
                          allowClear={false}
                        />
                      </div>
                    ) : null}
                    {activityError ? (
                      <p className="text-xs text-red-600">{activityError}</p>
                    ) : null}
                    <Button type="submit" size="sm" disabled={activitySubmitting}>
                      {activitySubmitting ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Plus className="size-4" />
                      )}
                      {activitySubmitting ? 'Salvando...' : 'Salvar'}
                    </Button>
                  </form>
                ) : null}

                <section
                  ref={historySectionRef}
                  data-crm-history-section="true"
                  className="space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                      <History className="size-4 text-muted-foreground" />
                      Histórico e tarefas
                    </h3>
                    <Badge variant="muted">
                      {lead.activities.length} registro(s)
                    </Badge>
                  </div>

                  {lead.activities.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                      Nenhuma atividade registrada ainda.
                    </div>
                  ) : (
                    <div
                      className="flex flex-col"
                      data-crm-completion-phase={completionAnimation.state.phase}
                      data-completed-activity-id={
                        completionAnimation.state.completedActivityId ?? undefined
                      }
                    >
                      {orderedActivities.map((activity, index) => {
                        const activityStage = activity.stageId
                          ? options.stages.find((stage) => stage.id === activity.stageId)
                          : undefined;
                        const pendingChecklistLabels =
                          lead.contractReadiness.items
                            .filter((item) => !item.satisfied)
                            .map((item) => item.label);
                        const automationHint =
                          activity.activityType === 'STAGE_TASK' &&
                          activityStage?.stageKind === 'CLOSING'
                            ? pendingChecklistLabels.length > 0
                              ? `Checklist pendente: ${pendingChecklistLabels.join('; ')}. Preencha os dados obrigatórios do contrato para liberar o envio para Ganho.`
                              : 'Checklist completo. Use o botão Enviar para ganho no topo do modal para concluir o lead e gerar o evento.'
                            : activity.activityType === 'STAGE_TASK' &&
                                activityStage &&
                                activityStage.autoAdvanceTrigger !== 'MANUAL_COMPLETE'
                              ? (getCrmAutoAdvanceHint(activityStage.autoAdvanceTrigger) ??
                                'Esta tarefa é concluída automaticamente pela ação da etapa.')
                              : null;
                        const isNextStageWrapper =
                          completionAnimation.state.nextStageActivityId === activity.id;
                        const isLast = index === orderedActivities.length - 1;

                        return (
                          <div
                            key={activity.id}
                            ref={
                              isNextStageWrapper
                                ? completionAnimation.nextWrapperRef
                                : undefined
                            }
                            data-next-stage-wrapper={
                              isNextStageWrapper ? 'true' : undefined
                            }
                            data-completed-activity-wrapper={
                              completionAnimation.state.completedActivityId ===
                              activity.id
                                ? 'true'
                                : undefined
                            }
                            style={completionAnimation.getActivityWrapperStyle(
                              activity.id,
                              isLast,
                            )}
                          >
                            <div
                              ref={
                                isNextStageWrapper
                                  ? completionAnimation.nextCardRef
                                  : undefined
                              }
                              data-next-stage-card={
                                isNextStageWrapper ? 'true' : undefined
                              }
                              className={cn(
                                'rounded-2xl',
                                completionAnimation.isEnteringNextActivity(
                                  activity.id,
                                ) && 'sv-next-stage-highlight',
                              )}
                              style={completionAnimation.getActivityCardStyle(
                                activity.id,
                              )}
                            >
                              <ActivityCard
                                activity={activity}
                                canManage={canEdit}
                                automationHint={automationHint}
                                automationHintTitle={
                                  activityStage?.stageKind === 'CLOSING'
                                    ? 'Ação de fechamento'
                                    : 'Conclusão automática'
                                }
                                onComplete={handleCompleteActivity}
                                zoomIn={completionAnimation.isZoomingActivity(
                                  activity.id,
                                )}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </div>
          ) : null}

          <DialogFooter className="shrink-0 border-t bg-background">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => onOpenChange(false)}
            >
              Fechar
            </Button>
            {lead && form && canEdit ? (
              <Button
                type="submit"
                form="lead-data-form"
                className="min-h-11"
                disabled={saving}
              >
                {saving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                {saving ? 'Salvando...' : 'Salvar dados do lead'}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmWinOpen && Boolean(lead)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && winBusy) return;
          if (!nextOpen) {
            setConfirmWinOpen(false);
            setWinError(null);
          }
        }}
      >
        <DialogContent
          className="max-w-lg"
          data-crm-win-confirm-dialog="true"
          showCloseButton={!winBusy}
        >
          <DialogHeader>
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-emerald-200/80 bg-emerald-50 text-emerald-700 shadow-xs">
                <Trophy className="size-5" />
              </div>
              <div className="min-w-0">
                <DialogTitle>Enviar lead para Ganho?</DialogTitle>
                <DialogDescription>
                  Confirme para concluir o lead e criar o evento correspondente.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <DialogBody className="space-y-4">
            <p
              data-crm-win-confirm-question="true"
              className="text-sm leading-6 text-zinc-700"
            >
              Você deseja mesmo enviar o lead{' '}
              <strong className="font-semibold text-zinc-950">
                {lead?.eventName ?? ''}
              </strong>{' '}
              para <strong className="font-semibold text-zinc-950">Ganho</strong>?
            </p>

            <div
              data-crm-win-confirm-warning="true"
              className="flex items-start gap-2.5 rounded-2xl border border-amber-300/90 bg-amber-50/85 p-3.5 text-xs leading-5 text-amber-950 shadow-2xs"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <p>
                Atenção: a partir deste momento, este lead ficará{' '}
                <strong className="font-semibold">fechado para edição</strong> e
                um novo <strong className="font-semibold">Evento</strong> será
                criado automaticamente. Qualquer alteração futura precisará ser
                feita diretamente na tela do evento criado.
              </p>
            </div>

            {winError ? (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
              >
                {winError}
              </p>
            ) : null}
          </DialogBody>

          <DialogFooter className="sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="outline"
              data-crm-win-confirm-cancel="true"
              className="min-h-11 w-full sm:w-auto"
              onClick={() => {
                setConfirmWinOpen(false);
                setWinError(null);
              }}
              disabled={winBusy}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              data-crm-win-confirm-submit="true"
              className="min-h-11 w-full bg-emerald-600 px-5 font-semibold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-700 sm:w-auto"
              onClick={() => void handleConfirmWinLead()}
              disabled={winBusy}
            >
              {winBusy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trophy className="size-4" />
              )}
              Confirmar e enviar para Ganho
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {uploadKind && lead ? (
        <DocumentUploadDialog
          open={Boolean(uploadKind)}
          leadId={lead.id}
          kind={uploadKind}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) {
              setUploadKind(null);
            }
          }}
          onUploaded={(updated) => {
            const stageChanged = Boolean(lead && updated.stage.id !== lead.stage.id);
            if (lead) {
              triggerCompletionAnimation(lead, updated);
            }
            applyLead(updated, false);
            setNotice(
              stageChanged
                ? `Documento anexado. Lead avançou automaticamente para ${updated.stage.name}.`
                : 'Nova versão anexada.',
            );
          }}
        />
      ) : null}

      <Dialog
        open={Boolean(deleteDocument)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setDeleteDocument(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir documento</DialogTitle>
            <DialogDescription>
              Excluir a versão{' '}
              <strong className="text-foreground">
                {deleteDocument
                  ? String(deleteDocument.versionNumber).padStart(2, '0')
                  : ''}
              </strong>
              ? O arquivo será removido do servidor.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="py-2" />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteDocument(null)}
              disabled={deletingDocument}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleConfirmDeleteDocument()}
              disabled={deletingDocument}
            >
              {deletingDocument ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trash2 className="size-4" />
              )}
              Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={lostOpen} onOpenChange={setLostOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Marcar Lead como Perdido</DialogTitle>
            <DialogDescription>
              O lead irá para a etapa de perda e poderá ser reaberto depois.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="crm-loss-reason">Motivo da perda</Label>
              <Select
                id="crm-loss-reason"
                value={lossReasonId}
                onChange={(event) => setLossReasonId(event.target.value)}
              >
                <option value="">Não informado</option>
                {options.lossReasons
                  .filter((reason) => reason.isActive)
                  .map((reason) => (
                    <option key={reason.id} value={reason.id}>
                      {reason.name}
                    </option>
                  ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Observação</Label>
              <Textarea
                value={lossNotes}
                onChange={(event) => setLossNotes(event.target.value)}
                rows={3}
                maxLength={5000}
                placeholder="Detalhe o motivo da perda..."
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setLostOpen(false)}
              disabled={losing}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleLose()}
              disabled={losing}
            >
              {losing ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ThumbsDown className="size-4" />
              )}
              Marcar como Perdido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {personModal ? (
        <PersonFormModal
          open={Boolean(personModal)}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) {
              setPersonModal(null);
            }
          }}
          person={personModal.person}
          categories={categories}
          initialName={
            personModal.kind === 'client-temp'
              ? (lead?.tempClientName ?? '')
              : undefined
          }
          initialPhone={
            personModal.kind === 'client-temp'
              ? (lead?.tempClientPhone ?? '')
              : undefined
          }
          initialEmail={
            personModal.kind === 'client-temp'
              ? (lead?.tempClientEmail ?? '')
              : undefined
          }
          suggestedCategoryId={
            personModal.kind === 'agency'
              ? suggestedAgencyCategoryId
              : suggestedClientCategoryId
          }
          onSaved={(message, person) => void handlePersonSaved(message, person)}
          onUseExistingPerson={
            personModal.kind === 'client' || personModal.kind === 'client-temp'
              ? handleUseExistingClient
              : undefined
          }
        />
      ) : null}

      <Dialog open={linkClientOpen} onOpenChange={setLinkClientOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Vincular cliente já cadastrado</DialogTitle>
            <DialogDescription>
              Busque o cliente definitivo para substituir os dados temporários do lead.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <CrmPersonPicker
              selected={linkClientSelected}
              onSelect={(person) => void handleLinkClientSelected(person)}
              categorySlug="cliente"
              placeholder="Buscar cliente por nome, CPF/CNPJ ou e-mail..."
              createLabel="Cadastrar novo cliente"
              onCreateNew={() => {
                setLinkClientOpen(false);
                setPersonModal({ kind: 'client-temp', person: null });
              }}
              disabled={linkClientBusy}
            />
            {linkClientBusy ? (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" />
                Vinculando cliente ao lead...
              </p>
            ) : null}
            {linkClientError ? (
              <p className="text-xs text-red-600">{linkClientError}</p>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setLinkClientOpen(false)}
              disabled={linkClientBusy}
            >
              Cancelar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <VenueFormModal
        open={venueModalOpen}
        onOpenChange={setVenueModalOpen}
        venue={null}
        venueTypes={venueTypes}
        onSaved={(message, venue) => void handleVenueSaved(message, venue)}
      />

      <ConfirmDeleteDialog
        open={confirmDeleteLeadOpen}
        onOpenChange={setConfirmDeleteLeadOpen}
        entityLabel="lead"
        itemName={lead?.eventName ?? ''}
        itemCode={lead?.leadCode}
        itemDetails={lead?.client?.displayName ?? lead?.tempClientName}
        onConfirm={async () => {
          if (!lead) return;
          await deleteCrmLead(lead.id);
          onDeleted?.();
          onOpenChange(false);
        }}
      />
    </>
  );
}
