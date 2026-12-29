import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  codeSearchMatches,
  normalizeCodeSearch,
  type MyEventInvoice,
  type MyEventInvoiceSummary,
  type MyEventsResponse,
  type MyEventRow,
  type UserScheduleBlock,
} from '@portalone/shared';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  ChevronRight,
  FileText,
  Loader2,
  Lock,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { NfeChecksList } from '@/components/events/nfe-checks-list';
import { NfeResubmitDialog } from '@/components/events/nfe-resubmit-dialog';
import { MyEventEarningsDialog } from '@/components/events/my-event-earnings-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatCurrencyCents, getErrorMessage } from '@/lib/format';
import {
  createMyScheduleBlock,
  deleteMyScheduleBlock,
  fetchMyEventInvoicePdfBlob,
  getMyEvents,
  listMyScheduleBlocks,
  submitMyEventInvoice,
} from '@/lib/resources';
import { useRealtimeSubscription } from '@/lib/realtime';
import { cn } from '@/lib/utils';

const MONTH_OPTIONS = [
  { value: 1, label: 'Janeiro' },
  { value: 2, label: 'Fevereiro' },
  { value: 3, label: 'Março' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Maio' },
  { value: 6, label: 'Junho' },
  { value: 7, label: 'Julho' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Setembro' },
  { value: 10, label: 'Outubro' },
  { value: 11, label: 'Novembro' },
  { value: 12, label: 'Dezembro' },
] as const;

const NFE_MAX_FILE_BYTES = 10 * 1024 * 1024;

function formatDateBrFromIsoDate(value: string): string {
  const [year, month, day] = value.split('-');
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

function formatBrlCents(value: number): string {
  return formatCurrencyCents(value).replace(/\u00a0/g, ' ');
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
}

function isEventAbsenceOnly(item: MyEventRow): boolean {
  return (
    item.allStagesAbsent ||
    (item.hasAbsence && item.totalEarnedCents === 0)
  );
}

const SELECTION_CHECKBOX_CLASS =
  'size-5 rounded-md border-amber-400/90 bg-white shadow-xs data-[state=checked]:border-amber-500 data-[state=checked]:bg-amber-500 data-[state=checked]:text-zinc-950';

function openPdfBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const opened = window.open(url, '_blank', 'noopener,noreferrer');
  if (!opened) {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function invoiceBadgeLabel(invoice: {
  status: MyEventInvoiceSummary['status'];
  autoCheckStatus: MyEventInvoiceSummary['autoCheckStatus'];
}): string {
  if (invoice.status === 'IN_REVIEW') {
    if (invoice.autoCheckStatus === 'DIVERGENT') {
      return 'NF-e em revisão · Divergência';
    }
    if (invoice.autoCheckStatus === 'UNREADABLE') {
      return 'NF-e em revisão · Sem texto legível';
    }
    return 'NF-e em revisão';
  }
  if (invoice.status === 'APPROVED') return 'NF-e aprovada';
  return 'NF-e recusada';
}

function InvoiceStatusBadge({
  invoice,
}: {
  invoice: MyEventInvoiceSummary | MyEventInvoice;
}) {
  const tone =
    invoice.status === 'APPROVED'
      ? 'border-emerald-300/90 bg-emerald-50 text-emerald-800'
      : invoice.status === 'REJECTED'
        ? 'border-rose-300/90 bg-rose-50 text-rose-800'
        : 'border-sky-300/90 bg-sky-50 text-sky-900';
  return (
    <span
      data-invoice-status-badge={invoice.status}
      title={invoice.status === 'REJECTED' ? invoice.reviewNotes : undefined}
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] leading-3 font-bold',
        tone,
      )}
    >
      {invoiceBadgeLabel(invoice)}
    </span>
  );
}

function autoStatusHeadline(invoice: {
  status: MyEventInvoiceSummary['status'];
  autoCheckStatus: MyEventInvoiceSummary['autoCheckStatus'];
  reviewNotes?: string;
}): string {
  if (invoice.status === 'REJECTED') {
    const reason = invoice.reviewNotes?.trim();
    return reason
      ? `NF-e recusada pelo Adm/Financeiro: ${reason}`
      : 'NF-e recusada pelo Adm/Financeiro.';
  }
  if (invoice.status === 'APPROVED') {
    return 'NF-e aprovada pelo Adm/Financeiro.';
  }
  if (invoice.autoCheckStatus === 'MATCHED') {
    return 'Conferida automaticamente — aguardando aprovação do Financeiro';
  }
  if (invoice.autoCheckStatus === 'UNREADABLE') {
    return 'PDF sem texto legível — enviado para conferência manual do Adm/Financeiro';
  }
  return 'Divergência encontrada — aguardando análise do Adm/Financeiro';
}

function rejectedReason(item: MyEventRow): string | null {
  if (
    item.invoice?.status === 'REJECTED' &&
    item.invoice.reviewNotes.trim()
  ) {
    return item.invoice.reviewNotes.trim();
  }
  return null;
}

function pickActiveInvoice(
  invoices: MyEventInvoice[],
): MyEventInvoice | null {
  if (invoices.length === 0) return null;
  const inReview = invoices.filter(
    (invoice) => invoice.status === 'IN_REVIEW',
  );
  const reviewWithIssue = inReview.find(
    (invoice) =>
      invoice.autoCheckStatus === 'DIVERGENT' ||
      invoice.autoCheckStatus === 'UNREADABLE',
  );
  if (reviewWithIssue) return reviewWithIssue;
  if (inReview[0]) return inReview[0];
  return invoices[0] ?? null;
}

export function MyEventsPage() {
  const [currentYear] = useState(() => new Date().getFullYear());
  const [currentMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState<number | null>(currentMonth);
  const [search, setSearch] = useState('');
  const [result, setResult] = useState<MyEventsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activeInvoiceId, setActiveInvoiceId] = useState<string | null>(null);
  const [pendingInvoice, setPendingInvoice] = useState<MyEventInvoice | null>(
    null,
  );
  const [invoiceFileBusyId, setInvoiceFileBusyId] = useState<string | null>(
    null,
  );
  const [invoiceFileError, setInvoiceFileError] = useState<string | null>(null);
  const [resubmitTarget, setResubmitTarget] = useState<MyEventInvoice | null>(
    null,
  );
  const [scheduleBlocks, setScheduleBlocks] = useState<UserScheduleBlock[]>([]);
  const [blocksLoading, setBlocksLoading] = useState(true);
  const [blockListError, setBlockListError] = useState<string | null>(null);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [blockStart, setBlockStart] = useState('');
  const [blockEnd, setBlockEnd] = useState('');
  const [blockNotes, setBlockNotes] = useState('');
  const [blockError, setBlockError] = useState<string | null>(null);
  const [blockSaving, setBlockSaving] = useState(false);
  const [blockRemovingId, setBlockRemovingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const requestSequence = useRef(0);
  const manualDeselectedIdsRef = useRef<Set<string>>(new Set());

  const load = useCallback(
    async (options: { silent?: boolean } = {}) => {
      const sequence = ++requestSequence.current;
      if (!options.silent) {
        setLoading(true);
      }
      setError(null);

      try {
        const response = await getMyEvents({
          year,
          month: month ?? undefined,
        });
        if (sequence !== requestSequence.current) return;
        setResult(response);
        setPendingInvoice((current) => {
          if (!current) return current;
          return response.invoices.some(
            (invoice) => invoice.id === current.id,
          )
            ? null
            : current;
        });
      } catch (caughtError) {
        if (sequence !== requestSequence.current) return;
        setError(getErrorMessage(caughtError));
      } finally {
        if (sequence === requestSequence.current) {
          setLoading(false);
        }
      }
    },
    [year, month],
  );

  const loadBlocks = useCallback(async () => {
    setBlockListError(null);
    try {
      setScheduleBlocks(await listMyScheduleBlocks());
    } catch (caughtError) {
      setBlockListError(getErrorMessage(caughtError));
    } finally {
      setBlocksLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadBlocks();
  }, [loadBlocks]);

  useRealtimeSubscription({
    domains: ['my_events'],
    onEvent: () => {
      void load({ silent: true });
      void loadBlocks();
    },
  });

  const items = useMemo(() => result?.items ?? [], [result]);

  const filteredItems = useMemo(() => {
    const term = search.trim();
    if (!term) return items;
    const normalized = term.toLocaleLowerCase('pt-BR');
    const parsed = normalizeCodeSearch(term);
    const rows = items.filter(
      (item) =>
        codeSearchMatches(item.eventCode, term, 'event') ||
        item.eventName.toLocaleLowerCase('pt-BR').includes(normalized),
    );
    return [...rows].sort((left, right) => {
      const leftExact =
        parsed.eventCode !== null && left.eventCode === parsed.eventCode ? 0 : 1;
      const rightExact =
        parsed.eventCode !== null && right.eventCode === parsed.eventCode
          ? 0
          : 1;
      return leftExact - rightExact;
    });
  }, [items, search]);

  const activeInvoice = useMemo(() => {
    if (pendingInvoice) {
      const serverInvoice = result?.invoices.find(
        (invoice) => invoice.id === pendingInvoice.id,
      );
      return serverInvoice ?? pendingInvoice;
    }
    if (!result) return null;
    if (activeInvoiceId) {
      const explicit = result.invoices.find(
        (invoice) => invoice.id === activeInvoiceId,
      );
      if (explicit) return explicit;
    }
    return pickActiveInvoice(result.invoices);
  }, [pendingInvoice, result, activeInvoiceId]);

  // Pré-seleciona todos os eventos não enviados (passados, hoje, futuros e
  // recusados), respeitando apenas desmarcações manuais do período atual.
  useEffect(() => {
    if (!result) return;
    const nextIds = result.items
      .filter(
        (item) =>
          !item.isLockedByInvoice &&
          !isEventAbsenceOnly(item) &&
          !manualDeselectedIdsRef.current.has(item.eventId),
      )
      .map((item) => item.eventId);
    setSelectedIds((current) => {
      if (
        nextIds.length === current.length &&
        nextIds.every((id, index) => id === current[index])
      ) {
        return current;
      }
      return nextIds;
    });
  }, [result]);

  const yearOptions = useMemo(() => {
    const years = new Set<number>(result?.availableYears ?? []);
    years.add(currentYear);
    years.add(year);
    return [...years].sort((left, right) => right - left);
  }, [result?.availableYears, currentYear, year]);

  const summary = result?.summary ?? { eventsCount: 0, totalEarnedCents: 0 };
  const isInitialLoading = loading && result === null;
  const selectedEvent =
    items.find((item) => item.eventId === selectedEventId) ?? null;

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const availableItems = useMemo(
    () =>
      items.filter(
        (item) => !item.isLockedByInvoice && !isEventAbsenceOnly(item),
      ),
    [items],
  );
  const selectedEvents = useMemo(
    () =>
      items.filter(
        (item) =>
          selectedIdSet.has(item.eventId) &&
          !item.isLockedByInvoice &&
          !isEventAbsenceOnly(item),
      ),
    [items, selectedIdSet],
  );
  const selectedAvailableCount = availableItems.filter((item) =>
    selectedIdSet.has(item.eventId),
  ).length;
  const allAvailableSelected =
    availableItems.length > 0 &&
    selectedAvailableCount === availableItems.length;
  const someAvailableSelected =
    selectedAvailableCount > 0 && !allAvailableSelected;
  const expectedTotalCents = selectedEvents.reduce(
    (total, item) => total + item.totalEarnedCents,
    0,
  );

  function openEventDetails(eventId: string) {
    setSelectedEventId(eventId);
  }

  function closeEventDetails() {
    setSelectedEventId(null);
  }

  function toggleSelected(eventId: string, checked: boolean) {
    const item = items.find((candidate) => candidate.eventId === eventId);
    if (!item || item.isLockedByInvoice || isEventAbsenceOnly(item)) return;
    if (checked) {
      manualDeselectedIdsRef.current.delete(eventId);
      setSelectedIds((current) => [...new Set([...current, eventId])]);
      return;
    }
    manualDeselectedIdsRef.current.add(eventId);
    setSelectedIds((current) => current.filter((id) => id !== eventId));
  }

  function handleSelectAll(checked: boolean) {
    const availableIds = availableItems.map((item) => item.eventId);
    if (checked) {
      for (const id of availableIds) {
        manualDeselectedIdsRef.current.delete(id);
      }
      setSelectedIds(availableIds);
      return;
    }
    for (const id of availableIds) {
      manualDeselectedIdsRef.current.add(id);
    }
    setSelectedIds([]);
  }

  function handleClearSelection() {
    for (const item of availableItems) {
      manualDeselectedIdsRef.current.add(item.eventId);
    }
    setSelectedIds([]);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setFileError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const isPdfName = file.name.toLowerCase().endsWith('.pdf');
    const isPdfMime =
      file.type === 'application/pdf' || file.type === '';
    if (!isPdfName || !isPdfMime) {
      setSelectedFile(null);
      setFileError('Selecione apenas arquivo PDF (.pdf).');
      event.target.value = '';
      return;
    }
    if (file.size > NFE_MAX_FILE_BYTES) {
      setSelectedFile(null);
      setFileError('O PDF deve ter no máximo 10 MB.');
      event.target.value = '';
      return;
    }
    setSelectedFile(file);
  }

  async function handleSubmitInvoice() {
    if (!selectedFile || selectedEvents.length === 0 || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const response = await submitMyEventInvoice({
        eventIds: selectedEvents.map((item) => item.eventId),
        referenceYear: year,
        referenceMonth: month,
        file: selectedFile,
      });
      setActiveInvoiceId(response.invoice.id);
      setPendingInvoice(response.invoice);
      setInvoiceFileError(null);
      setSelectedFile(null);
      setFileError(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await load({ silent: true });
    } catch (caughtError) {
      setSubmitError(getErrorMessage(caughtError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOpenMyInvoicePdf(invoice: MyEventInvoice) {
    if (invoiceFileBusyId) return;
    setInvoiceFileError(null);
    setInvoiceFileBusyId(invoice.id);
    try {
      const blob = await fetchMyEventInvoicePdfBlob(invoice.id);
      openPdfBlob(blob, invoice.fileName);
    } catch (caughtError) {
      setInvoiceFileError(getErrorMessage(caughtError));
    } finally {
      setInvoiceFileBusyId(null);
    }
  }

  function handleResubmitted(invoice: MyEventInvoice) {
    setActiveInvoiceId(invoice.id);
    setPendingInvoice(invoice);
    setResubmitTarget(null);
    setInvoiceFileError(null);
    void load({ silent: true });
  }

  function openBlockDialog() {
    setBlockStart('');
    setBlockEnd('');
    setBlockNotes('');
    setBlockError(null);
    setBlockDialogOpen(true);
  }

  async function handleCreateScheduleBlock() {
    setBlockError(null);
    if (!blockStart || !blockEnd) {
      setBlockError('Informe a data inicial e a data final do bloqueio.');
      return;
    }
    if (blockEnd < blockStart) {
      setBlockError(
        'A data final deve ser igual ou posterior à data inicial.',
      );
      return;
    }
    setBlockSaving(true);
    try {
      await createMyScheduleBlock({
        startDate: blockStart,
        endDate: blockEnd,
        notes: blockNotes.trim(),
      });
      setBlockDialogOpen(false);
      setBlockStart('');
      setBlockEnd('');
      setBlockNotes('');
      await loadBlocks();
    } catch (caughtError) {
      setBlockError(getErrorMessage(caughtError));
    } finally {
      setBlockSaving(false);
    }
  }

  async function handleRemoveScheduleBlock(blockId: string) {
    if (blockRemovingId) return;
    setBlockRemovingId(blockId);
    setBlockListError(null);
    try {
      await deleteMyScheduleBlock(blockId);
      await loadBlocks();
    } catch (caughtError) {
      setBlockListError(getErrorMessage(caughtError));
    } finally {
      setBlockRemovingId(null);
    }
  }

  function handleYearChange(nextYear: number) {
    manualDeselectedIdsRef.current.clear();
    setSelectedIds([]);
    setActiveInvoiceId(null);
    setPendingInvoice(null);
    setInvoiceFileError(null);
    setSubmitError(null);
    setYear(nextYear);
  }

  function handleMonthChange(nextMonth: number | null) {
    manualDeselectedIdsRef.current.clear();
    setSelectedIds([]);
    setActiveInvoiceId(null);
    setPendingInvoice(null);
    setInvoiceFileError(null);
    setSubmitError(null);
    setMonth(nextMonth);
  }

  const allSelectedCheckboxState = allAvailableSelected
    ? true
    : someAvailableSelected
      ? 'indeterminate'
      : false;

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        eyebrow="MINHA AGENDA"
        title="Meus Eventos"
        description="Eventos em que você atuou e o valor total ganho no período."
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {loading && result ? (
              <span className="inline-flex items-center gap-2 text-xs font-medium text-zinc-500">
                <Loader2 className="size-4 animate-spin text-amber-600" />
                Atualizando...
              </span>
            ) : null}
            <Button
              type="button"
              data-schedule-block-open="true"
              className="min-h-11 rounded-xl"
              onClick={openBlockDialog}
            >
              <CalendarPlus className="size-4" />
              Bloquear agenda
            </Button>
          </div>
        }
      />

      {error ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 border-rose-200 bg-white/80"
            onClick={() => void load()}
          >
            <RefreshCw className="size-4" />
            Tentar novamente
          </Button>
        </div>
      ) : null}

      <section className="sv-glass-bar rounded-3xl p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_200px_180px]">
          <div className="min-w-0 space-y-1.5 sm:col-span-2 lg:col-span-1">
            <label
              htmlFor="my-events-search"
              className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase"
            >
              Buscar
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
              <Input
                id="my-events-search"
                data-my-events-search="true"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por código (ex.: E00001 ou 1) ou nome do evento..."
                aria-label="Buscar eventos por código ou nome"
                className="min-h-11 rounded-xl bg-white pl-9"
              />
            </div>
          </div>
          <div className="min-w-0 space-y-1.5">
            <label
              htmlFor="my-events-month"
              className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase"
            >
              Mês
            </label>
            <Select
              id="my-events-month"
              value={month === null ? 'all' : String(month)}
              onChange={(event) => {
                const value = event.target.value;
                handleMonthChange(value === 'all' ? null : Number(value));
              }}
              aria-label="Filtrar por mês"
            >
              <option value="all">Todos os meses</option>
              {MONTH_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="min-w-0 space-y-1.5">
            <label
              htmlFor="my-events-year"
              className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase"
            >
              Ano
            </label>
            <Select
              id="my-events-year"
              value={String(year)}
              onChange={(event) => handleYearChange(Number(event.target.value))}
              aria-label="Filtrar por ano"
            >
              {yearOptions.map((optionYear) => (
                <option key={optionYear} value={optionYear}>
                  {optionYear}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </section>

      <section
        className="sv-surface min-w-0 space-y-3 rounded-3xl p-4 sm:p-5"
        data-schedule-block-panel="true"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-sky-200 bg-sky-50 text-sky-700">
              <CalendarPlus className="size-5" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2 className="text-base font-bold tracking-tight text-zinc-900">
                Agenda bloqueada
              </h2>
              <p className="max-w-2xl text-xs leading-5 text-zinc-600">
                Períodos em que sua agenda fica indisponível. Os bloqueios
                aparecem em azul na Agenda de Eventos.
              </p>
            </div>
          </div>
        </div>

        {blockListError ? (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {blockListError}
          </p>
        ) : null}

        {blocksLoading ? (
          <p className="inline-flex items-center gap-2 text-xs text-zinc-500">
            <Loader2 className="size-4 animate-spin text-amber-600" />
            Carregando bloqueios...
          </p>
        ) : scheduleBlocks.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-4 py-4 text-xs text-zinc-500">
            Nenhum bloqueio de agenda cadastrado.
          </p>
        ) : (
          <div className="space-y-2">
            {scheduleBlocks.map((block) => (
              <div
                key={block.id}
                data-schedule-block-row={block.id}
                className="flex min-w-0 flex-col gap-2 rounded-2xl border border-sky-200/80 bg-sky-50/60 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-sky-950">
                    {block.startDate === block.endDate
                      ? formatDateBrFromIsoDate(block.startDate)
                      : `${formatDateBrFromIsoDate(
                          block.startDate,
                        )} até ${formatDateBrFromIsoDate(block.endDate)}`}
                  </p>
                  {block.notes ? (
                    <p className="mt-0.5 text-xs leading-5 break-words text-sky-900/80">
                      {block.notes}
                    </p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-schedule-block-remove={block.id}
                  className="min-h-11 shrink-0 rounded-xl border-sky-200 bg-white text-sky-900 hover:bg-sky-50"
                  disabled={blockRemovingId === block.id}
                  onClick={() => void handleRemoveScheduleBlock(block.id)}
                >
                  {blockRemovingId === block.id ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Trash2 className="size-4" />
                  )}
                  Remover bloqueio
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section
        className="sv-surface min-w-0 space-y-4 rounded-3xl p-4 sm:p-5"
        data-nfe-submit-panel="true"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-amber-200 bg-amber-100/80 text-amber-800">
              <Receipt className="size-5" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2 className="text-base font-bold tracking-tight text-zinc-900">
                Envio de NF-e
              </h2>
              <p className="max-w-2xl text-xs leading-5 text-zinc-600">
                Selecione os eventos realizados, anexe a NF-e em PDF e acompanhe
                a conferência automática de Nome do Emissor, CNPJ do Emissor,
                CNPJ do Tomador e Valor Total.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 rounded-xl bg-white"
            onClick={handleClearSelection}
            disabled={selectedIds.length === 0 || submitting}
          >
            Limpar seleção
          </Button>
        </div>

        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="min-w-0 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5">
            <p
              data-nfe-selected-count="true"
              className="text-xs font-bold text-amber-950"
            >
              {selectedEvents.length} evento(s) selecionado(s)
            </p>
            <p
              data-nfe-expected-total="true"
              className="mt-1.5 text-sm font-bold tabular-nums text-zinc-900 sm:text-base"
            >
              Valor esperado da NF-e: {formatBrlCents(expectedTotalCents)}
            </p>
          </div>

          <div className="min-w-0 space-y-1.5 rounded-2xl border border-zinc-200/85 bg-[#faf9f6] p-3.5">
            <Label
              htmlFor="nfe-pdf-file"
              className="block text-xs font-semibold text-zinc-800"
            >
              Anexar NF-e (somente PDF, máx. 10 MB)
            </Label>
            <input
              ref={fileInputRef}
              id="nfe-pdf-file"
              data-nfe-file-input="true"
              type="file"
              accept="application/pdf,.pdf"
              onChange={handleFileChange}
              disabled={submitting}
              className="block min-h-11 w-full min-w-0 cursor-pointer rounded-xl border border-zinc-200/90 bg-white px-3 py-2 text-xs text-zinc-700 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:border-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50 disabled:cursor-not-allowed disabled:opacity-60"
            />
            {selectedFile ? (
              <p className="text-[11px] break-all text-zinc-600">
                {selectedFile.name} · {formatFileSize(selectedFile.size)}
              </p>
            ) : null}
            {fileError ? (
              <p role="alert" className="text-[11px] font-medium text-rose-700">
                {fileError}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            data-nfe-submit-button="true"
            className="min-h-11"
            onClick={() => void handleSubmitInvoice()}
            disabled={
              submitting ||
              selectedEvents.length === 0 ||
              !selectedFile
            }
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Upload className="size-4" />
            )}
            {submitting ? 'Enviando NF-e...' : 'Enviar NF-e'}
          </Button>
          {submitError ? (
            <p role="alert" className="min-w-0 text-xs font-medium text-rose-700">
              {submitError}
            </p>
          ) : null}
        </div>

        {activeInvoice ? (
          <div
            data-nfe-submission-result={activeInvoice.id}
            data-auto-check-status={activeInvoice.autoCheckStatus}
            data-submission-status={activeInvoice.status}
            className={cn(
              'min-w-0 space-y-3 rounded-2xl border p-3.5',
              activeInvoice.status === 'REJECTED' ||
                (activeInvoice.status === 'IN_REVIEW' &&
                  activeInvoice.autoCheckStatus === 'DIVERGENT')
                ? 'border-rose-300/90 bg-rose-50/60'
                : activeInvoice.status === 'IN_REVIEW' &&
                    activeInvoice.autoCheckStatus === 'UNREADABLE'
                  ? 'border-amber-300/90 bg-amber-50/60'
                  : 'border-emerald-300/90 bg-emerald-50/60',
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              {activeInvoice.status === 'REJECTED' ? (
                <AlertTriangle className="size-5 shrink-0 text-rose-600" />
              ) : activeInvoice.status === 'IN_REVIEW' &&
                activeInvoice.autoCheckStatus !== 'MATCHED' ? (
                <AlertTriangle className="size-5 shrink-0 text-amber-600" />
              ) : (
                <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
              )}
              <h3 className="text-sm font-bold text-zinc-900">
                Resultado da conferência da NF-e
              </h3>
              <InvoiceStatusBadge invoice={activeInvoice} />
            </div>
            <p
              data-nfe-result-headline="true"
              className="text-xs leading-5 font-semibold text-zinc-800"
            >
              {autoStatusHeadline(activeInvoice)}
            </p>
            {activeInvoice.status === 'REJECTED' &&
            activeInvoice.reviewNotes.trim() ? (
              <div
                data-nfe-result-reject-reason="true"
                className="rounded-xl border border-rose-200/80 bg-rose-50/80 px-3 py-2 text-xs text-rose-800"
              >
                <p className="font-semibold">Motivo da recusa</p>
                <p className="mt-0.5 break-words">
                  {activeInvoice.reviewNotes}
                </p>
              </div>
            ) : null}
            <NfeChecksList checks={activeInvoice.checks} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 text-[11px] leading-5 text-zinc-600">
                Arquivo {activeInvoice.fileName}
                {activeInvoice.hasFile
                  ? ` · ${formatFileSize(activeInvoice.fileSizeBytes)}`
                  : ''}{' '}
                ·{' '}
                {activeInvoice.status === 'REJECTED'
                  ? 'A NF-e foi recusada. Os eventos foram desbloqueados para um novo envio.'
                  : activeInvoice.status === 'APPROVED'
                    ? 'A NF-e foi aprovada pelo Adm/Financeiro e os eventos seguem vinculados a ela.'
                    : 'A NF-e foi registrada e está em análise pelo Adm/Financeiro.'}
              </p>
              {!activeInvoice.hasFile ? (
                <span
                  data-pdf-removed-badge="true"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-zinc-200/90 bg-zinc-100/90 px-2.5 py-1 text-[10px] font-semibold text-zinc-600"
                >
                  <FileText className="size-3.5" />
                  PDF removido após recusa
                </span>
              ) : null}
            </div>
            {activeInvoice.canResubmit || activeInvoice.hasFile ? (
              <div className="flex flex-wrap items-center gap-2.5">
                {activeInvoice.canResubmit ? (
                  <Button
                    type="button"
                    size="sm"
                    data-nfe-result-resubmit={activeInvoice.id}
                    className="min-h-11 rounded-xl bg-amber-500 text-zinc-950 hover:bg-amber-400"
                    onClick={() => setResubmitTarget(activeInvoice)}
                  >
                    <RefreshCw className="size-4" />
                    Reenviar NF-e
                  </Button>
                ) : null}
                {activeInvoice.hasFile ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-nfe-result-ver-pdf={activeInvoice.id}
                    className="min-h-11 rounded-xl border-amber-200/90 bg-white text-zinc-900 hover:border-amber-300 hover:bg-amber-50"
                    onClick={() => void handleOpenMyInvoicePdf(activeInvoice)}
                    disabled={invoiceFileBusyId === activeInvoice.id}
                  >
                    {invoiceFileBusyId === activeInvoice.id ? (
                      <Loader2 className="size-4 animate-spin text-amber-600" />
                    ) : (
                      <FileText className="size-4" />
                    )}
                    Ver NF-e
                  </Button>
                ) : null}
              </div>
            ) : null}
            {invoiceFileError ? (
              <p
                role="alert"
                data-nfe-result-file-error="true"
                className="rounded-xl border border-rose-200 bg-white/80 px-3 py-2 text-[11px] text-rose-700"
              >
                {invoiceFileError}
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Desktop: tabela com linhas clicáveis e seleção por checkbox. */}
      <section
        className="sv-surface hidden min-w-0 overflow-hidden rounded-3xl md:block"
        aria-busy={loading}
      >
        <Table className="table-fixed text-xs sm:text-sm">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[60px] min-w-[52px] px-2 py-3 sm:px-3">
                <Checkbox
                  checked={allSelectedCheckboxState}
                  disabled={availableItems.length === 0}
                  onCheckedChange={(checked) =>
                    handleSelectAll(checked === true)
                  }
                  aria-label="Selecionar todos disponíveis"
                  title="Selecionar todos disponíveis"
                />
              </TableHead>
              <TableHead className="w-[22%] px-2 py-3 text-[10px] leading-tight tracking-normal whitespace-normal normal-case sm:px-4 sm:text-xs">
                Data do evento
              </TableHead>
              <TableHead className="px-2 py-3 text-[10px] leading-tight tracking-normal whitespace-normal normal-case sm:px-4 sm:text-xs">
                Nome do evento
              </TableHead>
              <TableHead className="w-[24%] px-2 py-3 text-right text-[10px] leading-tight tracking-normal whitespace-normal normal-case sm:px-4 sm:text-xs">
                Valor total ganho
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isInitialLoading ? (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="px-4 py-10 text-center text-sm text-zinc-500"
                >
                  <span className="inline-flex items-center justify-center gap-2">
                    <Loader2 className="size-4 animate-spin text-amber-600" />
                    Carregando eventos...
                  </span>
                </TableCell>
              </TableRow>
            ) : filteredItems.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="px-4 py-10 text-center text-sm leading-6 text-zinc-500"
                >
                  {items.length === 0
                    ? 'Nenhum evento encontrado para este período.'
                    : 'Nenhum evento encontrado para a busca.'}
                </TableCell>
              </TableRow>
            ) : (
              filteredItems.map((item) => {
                const invoice = item.invoice;
                const isReview = invoice?.status === 'IN_REVIEW';
                const isApproved = invoice?.status === 'APPROVED';
                const reason = rejectedReason(item);
                const absenceOnly = isEventAbsenceOnly(item);
                return (
                  <TableRow
                    key={item.eventId}
                    data-my-event-row={item.eventId}
                    data-invoice-locked={
                      item.isLockedByInvoice ? 'true' : 'false'
                    }
                    data-absence-only={
                      absenceOnly ? 'true' : 'false'
                    }
                    data-has-absence={
                      item.hasAbsence ? 'true' : 'false'
                    }
                    data-absent-stages-count={item.absentStagesCount}
                    data-invoice-status={invoice?.status ?? ''}
                    role="button"
                    tabIndex={0}
                    aria-haspopup="dialog"
                    aria-label={`Abrir detalhamento de ganhos do evento ${item.eventName}`}
                    onClick={(event) => {
                      if (
                        (event.target as HTMLElement).closest(
                          '[data-checkbox-cell="true"]',
                        )
                      ) {
                        return;
                      }
                      openEventDetails(item.eventId);
                    }}
                    onKeyDown={(event) => {
                      if (
                        (event.target as HTMLElement).closest(
                          '[data-checkbox-cell="true"]',
                        )
                      ) {
                        return;
                      }
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        openEventDetails(item.eventId);
                      }
                    }}
                    className={cn(
                      'group cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-400/60 focus-visible:outline-none',
                      isApproved
                        ? 'bg-emerald-50/70 hover:bg-emerald-50'
                        : isReview
                          ? 'bg-sky-50/70 hover:bg-sky-50'
                          : 'hover:bg-amber-50/55',
                    )}
                  >
                    <TableCell
                      data-checkbox-cell="true"
                      className={cn(
                        'min-w-[52px] px-2 py-1.5 align-middle sm:px-3',
                        item.isLockedByInvoice || absenceOnly
                          ? 'cursor-not-allowed'
                          : 'cursor-pointer',
                      )}
                      onClick={(event) => {
                        event.stopPropagation();
                        if (item.isLockedByInvoice || absenceOnly) return;
                        if (
                          (event.target as HTMLElement).closest(
                            '[data-slot="checkbox"]',
                          )
                        ) {
                          return;
                        }
                        toggleSelected(
                          item.eventId,
                          !selectedIdSet.has(item.eventId),
                        );
                      }}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
                      <div
                        className={cn(
                          'flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl transition-colors',
                          item.isLockedByInvoice || absenceOnly
                            ? 'bg-zinc-50/70'
                            : 'hover:bg-amber-100/60',
                        )}
                      >
                        <Checkbox
                          checked={selectedIdSet.has(item.eventId)}
                          disabled={item.isLockedByInvoice || absenceOnly}
                          title={
                            absenceOnly
                              ? 'Evento com falta — sem valor para NF-e'
                              : undefined
                          }
                          onCheckedChange={(checked) =>
                            toggleSelected(item.eventId, checked === true)
                          }
                          aria-label={`Selecionar evento ${item.eventName}`}
                          className={SELECTION_CHECKBOX_CLASS}
                        />
                        {item.isLockedByInvoice ? (
                          <Lock
                            className="size-3.5 shrink-0 text-zinc-400"
                            aria-hidden="true"
                          />
                        ) : absenceOnly ? (
                          <AlertTriangle
                            className="size-3.5 shrink-0 text-red-600"
                            aria-hidden="true"
                          />
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="px-2 py-3 whitespace-nowrap tabular-nums sm:px-4">
                      {formatDateBrFromIsoDate(item.eventDate)}
                    </TableCell>
                    <TableCell className="px-2 py-3 font-medium break-words text-zinc-900 sm:px-4">
                      <div className="min-w-0 space-y-1">
                        <p className="break-words">
                          <span
                            data-my-event-code={item.eventCode}
                            className="sv-stencil mr-1.5 inline-flex rounded-full border border-zinc-200 bg-[#faf9f6] px-2 py-0.5 text-[10px] font-bold text-zinc-700"
                          >
                            {item.eventCode}
                          </span>
                          {item.eventName}
                        </p>
                        {invoice ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <InvoiceStatusBadge invoice={invoice} />
                            {reason ? (
                              <span className="min-w-0 text-[10px] leading-4 font-semibold break-words text-rose-700">
                                Motivo: {reason}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="px-2 py-3 text-right font-semibold whitespace-nowrap tabular-nums text-zinc-900 sm:px-4">
                      <span className="inline-flex items-center justify-end gap-1.5">
                        {absenceOnly ? (
                          <span
                            data-my-event-absence-value="true"
                            title="Falta — sem valor para NF-e"
                            className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-800"
                          >
                            <AlertTriangle
                              className="size-3 shrink-0"
                              aria-hidden="true"
                            />
                            Falta
                          </span>
                        ) : (
                          <span
                            data-my-event-total-value="true"
                            className="tabular-nums"
                          >
                            {formatBrlCents(item.totalEarnedCents)}
                          </span>
                        )}
                        {!absenceOnly &&
                        item.hasAbsence &&
                        item.absentStagesCount > 0 ? (
                          <span
                            data-my-event-absence-count-badge="true"
                            title={`${item.absentStagesCount} etapa(s) com falta`}
                            className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-1.5 py-0.5 text-[10px] leading-3 font-bold text-red-700"
                          >
                            <AlertTriangle
                              className="size-2.5 shrink-0"
                              aria-hidden="true"
                            />
                            {item.absentStagesCount}{' '}
                            {item.absentStagesCount === 1
                              ? 'falta'
                              : 'faltas'}
                          </span>
                        ) : null}
                        <ChevronRight className="size-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-600" />
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={3} className="px-2 py-3 sm:px-4">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-xs font-normal text-zinc-500">
                    {summary.eventsCount}{' '}
                    {summary.eventsCount === 1 ? 'evento' : 'eventos'}
                  </span>
                  <span className="font-semibold text-zinc-800">
                    Total no período
                  </span>
                </span>
              </TableCell>
              <TableCell className="px-2 py-3 text-right font-bold whitespace-nowrap tabular-nums text-zinc-900 sm:px-4">
                {formatBrlCents(summary.totalEarnedCents)}
              </TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </section>

      {/* Mobile: cards clicáveis com checkbox e rodapé do período. */}
      <section className="min-w-0 space-y-2.5 md:hidden" aria-busy={loading}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-semibold text-zinc-700">
            <Checkbox
              checked={allSelectedCheckboxState}
              disabled={availableItems.length === 0}
              onCheckedChange={(checked) => handleSelectAll(checked === true)}
              aria-label="Selecionar todos disponíveis"
            />
            Selecionar todos disponíveis
          </label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 rounded-xl bg-white"
            onClick={handleClearSelection}
            disabled={selectedIds.length === 0 || submitting}
          >
            Limpar seleção
          </Button>
        </div>

        {isInitialLoading ? (
          <div className="sv-surface flex min-h-40 items-center justify-center gap-2 rounded-3xl text-sm text-zinc-500">
            <Loader2 className="size-4 animate-spin text-amber-600" />
            Carregando eventos...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="sv-surface rounded-3xl px-4 py-10 text-center text-sm leading-6 text-zinc-500">
            {items.length === 0
              ? 'Nenhum evento encontrado para este período.'
              : 'Nenhum evento encontrado para a busca.'}
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredItems.map((item) => {
              const invoice = item.invoice;
              const isReview = invoice?.status === 'IN_REVIEW';
              const isApproved = invoice?.status === 'APPROVED';
              const reason = rejectedReason(item);
              const absenceOnly = isEventAbsenceOnly(item);
              return (
                <div
                  key={item.eventId}
                  data-my-event-card={item.eventId}
                  data-invoice-locked={
                    item.isLockedByInvoice ? 'true' : 'false'
                  }
                  data-absence-only={
                    absenceOnly ? 'true' : 'false'
                  }
                  data-has-absence={
                    item.hasAbsence ? 'true' : 'false'
                  }
                  data-absent-stages-count={item.absentStagesCount}
                  data-invoice-status={invoice?.status ?? ''}
                  role="button"
                  tabIndex={0}
                  aria-haspopup="dialog"
                  aria-label={`Abrir detalhamento de ganhos do evento ${item.eventName}`}
                  onClick={(event) => {
                    if (
                      (event.target as HTMLElement).closest(
                        '[data-checkbox-cell="true"]',
                      )
                    ) {
                      return;
                    }
                    openEventDetails(item.eventId);
                  }}
                  onKeyDown={(event) => {
                    if (
                      (event.target as HTMLElement).closest(
                        '[data-checkbox-cell="true"]',
                      )
                    ) {
                      return;
                    }
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      openEventDetails(item.eventId);
                    }
                  }}
                  className={cn(
                    'group flex min-w-0 cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-amber-400/50 focus-visible:outline-none',
                    isApproved
                      ? 'border-emerald-300/85 bg-emerald-50/70 shadow-xs hover:bg-emerald-50'
                      : isReview
                        ? 'border-sky-300/85 bg-sky-50/70 shadow-xs hover:bg-sky-50'
                        : 'sv-surface-interactive hover:border-amber-200/90 hover:bg-amber-50/30',
                  )}
                >
                  <div
                    data-checkbox-cell="true"
                    className={cn(
                      'flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center self-start',
                      item.isLockedByInvoice || absenceOnly
                        ? 'cursor-not-allowed'
                        : 'cursor-pointer',
                    )}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (item.isLockedByInvoice || absenceOnly) return;
                      if (
                        (event.target as HTMLElement).closest(
                          '[data-slot="checkbox"]',
                        )
                      ) {
                        return;
                      }
                      toggleSelected(
                        item.eventId,
                        !selectedIdSet.has(item.eventId),
                      );
                    }}
                    onKeyDown={(event) => event.stopPropagation()}
                  >
                    <span
                      className={cn(
                        'flex size-10 items-center justify-center gap-1 rounded-xl border transition-colors',
                        item.isLockedByInvoice || absenceOnly
                          ? 'border-zinc-200/80 bg-zinc-50/80'
                          : 'border-amber-200/80 bg-amber-50/70 active:border-amber-300 active:bg-amber-100/80',
                      )}
                    >
                      <Checkbox
                        checked={selectedIdSet.has(item.eventId)}
                        disabled={item.isLockedByInvoice || absenceOnly}
                        title={
                          absenceOnly
                            ? 'Evento com falta — sem valor para NF-e'
                            : undefined
                        }
                        onCheckedChange={(checked) =>
                          toggleSelected(item.eventId, checked === true)
                        }
                        aria-label={`Selecionar evento ${item.eventName}`}
                        className={SELECTION_CHECKBOX_CLASS}
                      />
                      {item.isLockedByInvoice ? (
                        <Lock
                          className="size-3.5 shrink-0 text-zinc-400"
                          aria-hidden="true"
                        />
                      ) : absenceOnly ? (
                        <AlertTriangle
                          className="size-3.5 shrink-0 text-red-600"
                          aria-hidden="true"
                        />
                      ) : null}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[11px] font-semibold tabular-nums text-zinc-500">
                      {formatDateBrFromIsoDate(item.eventDate)}
                    </p>
                    <p className="text-sm font-semibold break-words text-zinc-900">
                      <span
                        data-my-event-code={item.eventCode}
                        className="sv-stencil mr-1.5 inline-flex rounded-full border border-zinc-200 bg-[#faf9f6] px-2 py-0.5 text-[10px] font-bold text-zinc-700"
                      >
                        {item.eventCode}
                      </span>
                      {item.eventName}
                    </p>
                    {invoice ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <InvoiceStatusBadge invoice={invoice} />
                        {reason ? (
                          <span className="text-[10px] leading-4 font-semibold break-words text-rose-700">
                            Motivo: {reason}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                    {absenceOnly ? (
                      <span
                        data-my-event-absence-value="true"
                        title="Falta — sem valor para NF-e"
                        className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-800"
                      >
                        <AlertTriangle
                          className="size-3 shrink-0"
                          aria-hidden="true"
                        />
                        Falta
                      </span>
                    ) : (
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        <span
                          data-my-event-total-value="true"
                          className="text-base font-bold tabular-nums text-zinc-900"
                        >
                          {formatBrlCents(item.totalEarnedCents)}
                        </span>
                        {item.hasAbsence && item.absentStagesCount > 0 ? (
                          <span
                            data-my-event-absence-count-badge="true"
                            title={`${item.absentStagesCount} etapa(s) com falta`}
                            className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-1.5 py-0.5 text-[10px] leading-3 font-bold text-red-700"
                          >
                            <AlertTriangle
                              className="size-2.5 shrink-0"
                              aria-hidden="true"
                            />
                            {item.absentStagesCount}{' '}
                            {item.absentStagesCount === 1
                              ? 'falta'
                              : 'faltas'}
                          </span>
                        ) : null}
                      </span>
                    )}
                  </div>
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200/90 bg-[#faf9f6] text-zinc-400 transition-colors group-hover:border-amber-200 group-hover:bg-amber-50 group-hover:text-amber-700">
                    <ChevronRight className="size-4" />
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <div className="sv-surface rounded-2xl px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-xs normal-case text-zinc-500">
                {summary.eventsCount}{' '}
                {summary.eventsCount === 1 ? 'evento' : 'eventos'}
              </span>
              <span className="text-sm font-semibold normal-case text-zinc-800">
                Total no período
              </span>
            </span>
            <span className="text-sm font-bold tabular-nums text-zinc-900">
              {formatBrlCents(summary.totalEarnedCents)}
            </span>
          </div>
        </div>
      </section>

      <NfeResubmitDialog
        invoice={resubmitTarget}
        onClose={() => setResubmitTarget(null)}
        onResubmitted={handleResubmitted}
        onStaleConflict={() => void load({ silent: true })}
      />

      <MyEventEarningsDialog
        event={selectedEvent}
        onClose={closeEventDetails}
      />

      <Dialog
        open={blockDialogOpen}
        onOpenChange={(open) => {
          if (blockSaving) return;
          setBlockDialogOpen(open);
          if (!open) setBlockError(null);
        }}
      >
        <DialogContent className="max-w-lg" data-schedule-block-dialog="true">
          <DialogHeader>
            <DialogTitle>Bloquear agenda</DialogTitle>
            <DialogDescription>
              Escolha o período em que sua agenda ficará indisponível. O
              bloqueio aparece em azul na Agenda de Eventos.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <Label htmlFor="schedule-block-start">Data inicial</Label>
                <DatePicker
                  id="schedule-block-start"
                  value={blockStart}
                  onChange={setBlockStart}
                  placeholder="Selecione a data inicial"
                  allowClear={false}
                  disabled={blockSaving}
                />
              </div>
              <div className="min-w-0 space-y-2">
                <Label htmlFor="schedule-block-end">Data final</Label>
                <DatePicker
                  id="schedule-block-end"
                  value={blockEnd}
                  onChange={setBlockEnd}
                  placeholder="Selecione a data final"
                  allowClear={false}
                  disabled={blockSaving}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="schedule-block-notes">Observação (opcional)</Label>
              <Textarea
                id="schedule-block-notes"
                data-schedule-block-notes="true"
                rows={3}
                maxLength={2000}
                value={blockNotes}
                onChange={(event) => setBlockNotes(event.target.value)}
                placeholder="Ex.: viagem, folga, compromisso externo..."
                disabled={blockSaving}
              />
            </div>
            {blockError ? (
              <p
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {blockError}
              </p>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={blockSaving}
              onClick={() => {
                setBlockDialogOpen(false);
                setBlockError(null);
              }}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              data-schedule-block-submit="true"
              className="min-h-11"
              disabled={blockSaving}
              onClick={() => void handleCreateScheduleBlock()}
            >
              {blockSaving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CalendarPlus className="size-4" />
              )}
              Confirmar bloqueio
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
