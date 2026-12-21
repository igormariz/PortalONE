import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import type {
  MyEventInvoice,
  MyEventInvoiceSummary,
  MyEventsResponse,
  MyEventRow,
} from '@portalone/shared';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock3,
  FileText,
  Loader2,
  Lock,
  Receipt,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { NfeChecksList } from '@/components/events/nfe-checks-list';
import { NfeResubmitDialog } from '@/components/events/nfe-resubmit-dialog';
import { MyEventEarningsDialog } from '@/components/events/my-event-earnings-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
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
  fetchMyEventInvoicePdfBlob,
  getMyEvents,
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

function todaySaoPauloIso(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
}

function formatDateTimeBr(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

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

export function MyEventsPage() {
  const [currentYear] = useState(() => new Date().getFullYear());
  const [currentMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState<number | null>(currentMonth);
  const [result, setResult] = useState<MyEventsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastSubmission, setLastSubmission] = useState<MyEventInvoice | null>(
    null,
  );
  const [invoiceFileBusyId, setInvoiceFileBusyId] = useState<string | null>(
    null,
  );
  const [invoiceFileError, setInvoiceFileError] = useState<string | null>(null);
  const [resubmitTarget, setResubmitTarget] = useState<MyEventInvoice | null>(
    null,
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const requestSequence = useRef(0);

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
        setLastSubmission((current) => {
          if (!current) return current;
          const updated = response.invoices.find(
            (invoice) => invoice.id === current.id,
          );
          return updated ?? current;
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

  useEffect(() => {
    void load();
  }, [load]);

  useRealtimeSubscription({
    domains: ['my_events'],
    onEvent: () => {
      void load({ silent: true });
    },
  });

  const items = result?.items ?? [];
  const invoices = result?.invoices ?? [];

  // Pré-seleciona automaticamente todos os eventos elegíveis já realizados.
  useEffect(() => {
    if (!result) return;
    const today = todaySaoPauloIso();
    setSelectedIds(
      result.items
        .filter(
          (item) => !item.isLockedByInvoice && item.eventDate <= today,
        )
        .map((item) => item.eventId),
    );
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
    () => items.filter((item) => !item.isLockedByInvoice),
    [items],
  );
  const selectedEvents = useMemo(
    () =>
      items.filter(
        (item) =>
          selectedIdSet.has(item.eventId) && !item.isLockedByInvoice,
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
    setSelectedIds((current) =>
      checked
        ? [...new Set([...current, eventId])]
        : current.filter((id) => id !== eventId),
    );
  }

  function handleSelectAll(checked: boolean) {
    setSelectedIds(
      checked ? availableItems.map((item) => item.eventId) : [],
    );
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
      setLastSubmission(response.invoice);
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
    setLastSubmission(invoice);
    setResubmitTarget(null);
    setInvoiceFileError(null);
    void load({ silent: true });
  }

  function handleYearChange(nextYear: number) {
    setLastSubmission(null);
    setSubmitError(null);
    setYear(nextYear);
  }

  function handleMonthChange(nextMonth: number | null) {
    setLastSubmission(null);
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
          loading && result ? (
            <span className="inline-flex items-center gap-2 text-xs font-medium text-zinc-500">
              <Loader2 className="size-4 animate-spin text-amber-600" />
              Atualizando...
            </span>
          ) : null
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
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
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
            onClick={() => setSelectedIds([])}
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

        {lastSubmission ? (
          <div
            data-nfe-submission-result={lastSubmission.id}
            data-auto-check-status={lastSubmission.autoCheckStatus}
            data-submission-status={lastSubmission.status}
            className={cn(
              'min-w-0 space-y-3 rounded-2xl border p-3.5',
              lastSubmission.status === 'REJECTED' ||
                (lastSubmission.status === 'IN_REVIEW' &&
                  lastSubmission.autoCheckStatus === 'DIVERGENT')
                ? 'border-rose-300/90 bg-rose-50/60'
                : lastSubmission.status === 'IN_REVIEW' &&
                    lastSubmission.autoCheckStatus === 'UNREADABLE'
                  ? 'border-amber-300/90 bg-amber-50/60'
                  : 'border-emerald-300/90 bg-emerald-50/60',
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              {lastSubmission.status === 'REJECTED' ? (
                <AlertTriangle className="size-5 shrink-0 text-rose-600" />
              ) : lastSubmission.status === 'IN_REVIEW' &&
                lastSubmission.autoCheckStatus !== 'MATCHED' ? (
                <AlertTriangle className="size-5 shrink-0 text-amber-600" />
              ) : (
                <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
              )}
              <h3 className="text-sm font-bold text-zinc-900">
                Resultado da conferência da NF-e
              </h3>
              <InvoiceStatusBadge invoice={lastSubmission} />
            </div>
            <p
              data-nfe-result-headline="true"
              className="text-xs leading-5 font-semibold text-zinc-800"
            >
              {autoStatusHeadline(lastSubmission)}
            </p>
            <NfeChecksList checks={lastSubmission.checks} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 text-[11px] leading-5 text-zinc-600">
                Arquivo {lastSubmission.fileName}
                {lastSubmission.hasFile
                  ? ` · ${formatFileSize(lastSubmission.fileSizeBytes)}`
                  : ''}{' '}
                ·{' '}
                {lastSubmission.status === 'REJECTED'
                  ? 'A NF-e foi recusada. Os eventos foram desbloqueados para um novo envio.'
                  : lastSubmission.status === 'APPROVED'
                    ? 'A NF-e foi aprovada pelo Adm/Financeiro e os eventos seguem vinculados a ela.'
                    : 'A NF-e foi registrada e está em análise pelo Adm/Financeiro.'}
              </p>
              {!lastSubmission.hasFile ? (
                <span
                  data-pdf-removed-badge="true"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-zinc-200/90 bg-zinc-100/90 px-2.5 py-1 text-[10px] font-semibold text-zinc-600"
                >
                  <FileText className="size-3.5" />
                  PDF removido após recusa
                </span>
              ) : null}
            </div>
            {lastSubmission.canResubmit ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  data-nfe-result-resubmit={lastSubmission.id}
                  className="min-h-11 rounded-xl bg-amber-500 text-zinc-950 hover:bg-amber-400"
                  onClick={() => setResubmitTarget(lastSubmission)}
                >
                  <RefreshCw className="size-4" />
                  Reenviar NF-e
                </Button>
              </div>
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
              <TableHead className="w-10 px-2 py-3 sm:px-3">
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
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="px-4 py-10 text-center text-sm leading-6 text-zinc-500"
                >
                  Nenhum evento encontrado para este período.
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => {
                const invoice = item.invoice;
                const isReview = invoice?.status === 'IN_REVIEW';
                const isApproved = invoice?.status === 'APPROVED';
                const reason = rejectedReason(item);
                return (
                  <TableRow
                    key={item.eventId}
                    data-my-event-row={item.eventId}
                    data-invoice-locked={
                      item.isLockedByInvoice ? 'true' : 'false'
                    }
                    data-invoice-status={invoice?.status ?? ''}
                    role="button"
                    tabIndex={0}
                    aria-haspopup="dialog"
                    aria-label={`Abrir detalhamento de ganhos do evento ${item.eventName}`}
                    onClick={() => openEventDetails(item.eventId)}
                    onKeyDown={(event) => {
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
                    <TableCell className="px-2 py-3 align-top sm:px-3">
                      <div
                        className="flex items-center gap-1"
                        onClick={(event) => event.stopPropagation()}
                        onKeyDown={(event) => event.stopPropagation()}
                      >
                        <Checkbox
                          checked={selectedIdSet.has(item.eventId)}
                          disabled={item.isLockedByInvoice}
                          onCheckedChange={(checked) =>
                            toggleSelected(item.eventId, checked === true)
                          }
                          aria-label={`Selecionar evento ${item.eventName}`}
                        />
                        {item.isLockedByInvoice ? (
                          <Lock
                            className="size-3.5 shrink-0 text-zinc-400"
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
                        <p className="break-words">{item.eventName}</p>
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
                        <span className="tabular-nums">
                          {formatBrlCents(item.totalEarnedCents)}
                        </span>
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
            onClick={() => setSelectedIds([])}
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
        ) : items.length === 0 ? (
          <div className="sv-surface rounded-3xl px-4 py-10 text-center text-sm leading-6 text-zinc-500">
            Nenhum evento encontrado para este período.
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => {
              const invoice = item.invoice;
              const isReview = invoice?.status === 'IN_REVIEW';
              const isApproved = invoice?.status === 'APPROVED';
              const reason = rejectedReason(item);
              return (
                <div
                  key={item.eventId}
                  data-my-event-card={item.eventId}
                  data-invoice-locked={
                    item.isLockedByInvoice ? 'true' : 'false'
                  }
                  data-invoice-status={invoice?.status ?? ''}
                  role="button"
                  tabIndex={0}
                  aria-haspopup="dialog"
                  aria-label={`Abrir detalhamento de ganhos do evento ${item.eventName}`}
                  onClick={() => openEventDetails(item.eventId)}
                  onKeyDown={(event) => {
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
                    className="flex shrink-0 items-center gap-1 pt-0.5"
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => event.stopPropagation()}
                  >
                    <Checkbox
                      checked={selectedIdSet.has(item.eventId)}
                      disabled={item.isLockedByInvoice}
                      onCheckedChange={(checked) =>
                        toggleSelected(item.eventId, checked === true)
                      }
                      aria-label={`Selecionar evento ${item.eventName}`}
                    />
                    {item.isLockedByInvoice ? (
                      <Lock
                        className="size-3.5 shrink-0 text-zinc-400"
                        aria-hidden="true"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[11px] font-semibold tabular-nums text-zinc-500">
                      {formatDateBrFromIsoDate(item.eventDate)}
                    </p>
                    <p className="text-sm font-semibold break-words text-zinc-900">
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
                    <p className="text-base font-bold tabular-nums text-zinc-900">
                      {formatBrlCents(item.totalEarnedCents)}
                    </p>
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

      <section
        className="min-w-0 space-y-3"
        data-my-nfe-invoices-section="true"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="size-4 text-amber-600" />
            <h2 className="text-base font-bold tracking-tight text-zinc-900">
              Minhas NF-es enviadas
            </h2>
          </div>
          <Badge variant="muted">{invoices.length}</Badge>
        </div>

        {invoiceFileError ? (
          <p
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {invoiceFileError}
          </p>
        ) : null}

        {invoices.length === 0 ? (
          <div className="sv-surface rounded-2xl px-4 py-6 text-center text-sm text-zinc-500">
            Nenhuma NF-e enviada neste período.
          </div>
        ) : (
          <div className="space-y-3">
            {invoices.map((invoice) => (
              <article
                key={invoice.id}
                data-my-invoice-card={invoice.id}
                data-my-invoice-status={invoice.status}
                data-my-invoice-auto-check={invoice.autoCheckStatus}
                className={cn(
                  'min-w-0 rounded-2xl border p-4 shadow-2xs',
                  invoice.status === 'APPROVED'
                    ? 'border-emerald-200/90 bg-emerald-50/45'
                    : invoice.status === 'REJECTED'
                      ? 'border-rose-200/80 bg-rose-50/30'
                      : 'border-sky-200/85 bg-sky-50/35',
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold break-words text-zinc-900">
                        {invoice.fileName}
                      </h3>
                      <InvoiceStatusBadge invoice={invoice} />
                    </div>
                    <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                      <Clock3 className="size-3.5 shrink-0" />
                      Enviada em {formatDateTimeBr(invoice.submittedAt)}
                    </p>
                    <p className="text-xs font-medium text-zinc-700">
                      {autoStatusHeadline(invoice)}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
                      Esperado
                    </p>
                    <p className="text-base font-bold tabular-nums text-zinc-900">
                      {formatBrlCents(invoice.expectedTotalCents)}
                    </p>
                    {invoice.extractedTotalCents !== null ? (
                      <p className="text-[11px] text-zinc-600">
                        Lido no PDF:{' '}
                        {formatBrlCents(invoice.extractedTotalCents)}
                      </p>
                    ) : null}
                  </div>
                </div>

                {invoice.status === 'REJECTED' && invoice.reviewNotes ? (
                  <div className="mt-3 rounded-xl border border-rose-200/80 bg-rose-50/80 px-3 py-2 text-xs text-rose-800">
                    <p className="font-semibold">Motivo da recusa</p>
                    <p className="mt-0.5 break-words">{invoice.reviewNotes}</p>
                  </div>
                ) : null}

                {invoice.reviewedAt && invoice.status !== 'REJECTED' ? (
                  <p className="mt-2 text-[11px] text-zinc-500">
                    Revisada em {formatDateTimeBr(invoice.reviewedAt)}
                    {invoice.reviewNotes ? ` · ${invoice.reviewNotes}` : ''}
                  </p>
                ) : null}

                <div className="mt-3 min-w-0 rounded-2xl border border-zinc-200/80 bg-white/80 px-3 py-2.5">
                  <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                    Eventos cobertos ({invoice.events.length})
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {invoice.events.map((event) => (
                      <li
                        key={event.eventId}
                        className="flex min-w-0 items-start justify-between gap-2 text-[11px]"
                      >
                        <span className="min-w-0 break-words text-zinc-700">
                          {event.eventName}
                          <span className="ml-1 text-zinc-500">
                            ({formatDateBrFromIsoDate(event.eventDate)})
                          </span>
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-zinc-800">
                          {formatBrlCents(event.eventEarnedCents)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-3">
                  <NfeChecksList checks={invoice.checks} compact />
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/70 pt-3">
                  <span className="min-w-0 text-[11px] text-zinc-500">
                    {invoice.events.length}{' '}
                    {invoice.events.length === 1 ? 'evento' : 'eventos'}
                    {invoice.hasFile
                      ? ` · ${formatFileSize(invoice.fileSizeBytes)}`
                      : ''}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {invoice.canResubmit ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-my-invoice-resubmit={invoice.id}
                        className="min-h-11 rounded-xl border-amber-300/90 bg-amber-50 text-amber-950 hover:bg-amber-100"
                        onClick={() => setResubmitTarget(invoice)}
                      >
                        <RefreshCw className="size-4" />
                        Reenviar NF-e
                      </Button>
                    ) : null}
                    {invoice.hasFile ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-my-invoice-ver-pdf={invoice.id}
                        className="min-h-11 rounded-xl bg-white"
                        onClick={() => void handleOpenMyInvoicePdf(invoice)}
                        disabled={invoiceFileBusyId === invoice.id}
                      >
                        {invoiceFileBusyId === invoice.id ? (
                          <Loader2 className="size-4 animate-spin text-amber-600" />
                        ) : (
                          <FileText className="size-4" />
                        )}
                        Ver PDF
                      </Button>
                    ) : (
                      <span
                        data-pdf-removed-badge="true"
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-zinc-200/90 bg-zinc-100/90 px-3 py-1 text-[11px] font-semibold text-zinc-600"
                      >
                        <FileText className="size-3.5" />
                        PDF removido após recusa
                      </span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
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
    </div>
  );
}
