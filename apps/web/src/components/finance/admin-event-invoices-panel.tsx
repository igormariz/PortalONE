import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  FinanceEventInvoiceItem,
  NfeInvoiceStatus,
} from '@portalone/shared';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import { usePermission } from '@/auth/use-permission';
import { NfeChecksList } from '@/components/events/nfe-checks-list';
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
import { useValidationAlert } from '@/components/ui/floating-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { formatDateTime, formatCurrencyCents, getErrorMessage } from '@/lib/format';
import { formatCnpj } from '@/lib/masks';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  fetchFinanceEventInvoicePdfBlob,
  listFinanceEventInvoices,
  reviewFinanceEventInvoice,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

function normalizeText(value: string): string {
  return value.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function formatBrlCents(value: number): string {
  return normalizeText(formatCurrencyCents(value));
}

function formatCnpjValue(value: string | null): string {
  if (!value) return 'CNPJ não informado';
  return value.length === 14 ? formatCnpj(value) : value;
}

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

const STATUS_LABELS: Record<NfeInvoiceStatus, string> = {
  IN_REVIEW: 'Em revisão',
  APPROVED: 'Aprovada',
  REJECTED: 'Recusada',
};

function autoCheckLabel(item: FinanceEventInvoiceItem): string {
  if (item.autoCheckStatus === 'UNREADABLE') {
    return 'PDF escaneado / sem texto legível';
  }
  if (item.autoCheckStatus === 'DIVERGENT') {
    return 'Divergência na conferência automática';
  }
  return item.status === 'IN_REVIEW'
    ? 'Conferida automaticamente — aguardando aprovação do Financeiro'
    : 'Conferência automática aprovada';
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

export function AdminEventInvoicesPanel() {
  const canManage = usePermission('finance:manage');
  const { showValidationAlert } = useValidationAlert();
  const [currentYear] = useState(() => new Date().getFullYear());
  const [items, setItems] = useState<FinanceEventInvoiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [status, setStatus] = useState<'ALL' | NfeInvoiceStatus>('ALL');
  const [year, setYear] = useState('');
  const [month, setMonth] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [fileBusyId, setFileBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<FinanceEventInvoiceItem | null>(
    null,
  );
  const [rejectNotes, setRejectNotes] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [rejectingBusy, setRejectingBusy] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const response = await listFinanceEventInvoices({
          status,
          year: year ? Number(year) : undefined,
          month: month ? Number(month) : undefined,
          search: debouncedSearch.trim() || undefined,
        });
        setItems(response);
      } catch (caught) {
        const message = getErrorMessage(caught);
        if (silent) setError(message);
        else setError(message);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [status, year, month, debouncedSearch],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  useRealtimeSubscription({
    domains: ['finance'],
    debounceMs: 150,
    onEvent: () => {
      void load(true);
    },
  });

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const yearOptions = useMemo(() => {
    const years = new Set<number>();
    for (let offset = -2; offset <= 3; offset += 1) {
      years.add(currentYear + offset);
    }
    years.add(currentYear);
    return [...years].sort((left, right) => right - left);
  }, [currentYear]);

  async function handleApprove(item: FinanceEventInvoiceItem) {
    if (!canManage || busyId) return;
    setApprovingId(item.id);
    setError(null);
    try {
      await reviewFinanceEventInvoice(item.id, { decision: 'APPROVED' });
      setNotice(`NF-e de ${item.collaboratorName} aprovada.`);
      await load(true);
    } catch (caught) {
      const message = getErrorMessage(caught);
      setError(message);
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível aprovar a NF-e',
        messages: [message],
      });
    } finally {
      setApprovingId(null);
    }
  }

  function openRejectDialog(item: FinanceEventInvoiceItem) {
    if (!canManage) return;
    setRejecting(item);
    setRejectNotes('');
    setRejectError(null);
  }

  async function handleConfirmReject() {
    if (!rejecting || rejectingBusy) return;
    const notes = rejectNotes.trim();
    if (!notes) {
      setRejectError('Informe o motivo da recusa da NF-e.');
      return;
    }
    setRejectingBusy(true);
    setRejectError(null);
    setBusyId(rejecting.id);
    try {
      await reviewFinanceEventInvoice(rejecting.id, {
        decision: 'REJECTED',
        reviewNotes: notes,
      });
      setNotice(`NF-e de ${rejecting.collaboratorName} recusada.`);
      setRejecting(null);
      setRejectNotes('');
      await load(true);
    } catch (caught) {
      const message = getErrorMessage(caught);
      setRejectError(message);
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível recusar a NF-e',
        messages: [message],
      });
    } finally {
      setRejectingBusy(false);
      setBusyId(null);
    }
  }

  async function handleOpenPdf(item: FinanceEventInvoiceItem) {
    if (fileBusyId) return;
    setFileBusyId(item.id);
    setError(null);
    try {
      const blob = await fetchFinanceEventInvoicePdfBlob(item.id);
      openPdfBlob(blob, item.fileName);
    } catch (caught) {
      const message = getErrorMessage(caught);
      setError(message);
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível abrir o PDF',
        messages: [message],
      });
    } finally {
      setFileBusyId(null);
    }
  }

  return (
    <div className="min-w-0 space-y-5" data-admin-event-invoices="true">
      <section className="sv-glass-bar space-y-3 rounded-3xl p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="relative min-w-0 xl:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar colaborador, CNPJ, e-mail ou código do evento (ex.: E00001 ou 1)..."
              aria-label="Buscar NF-es por colaborador, CNPJ, e-mail ou código do evento"
              className="pl-10"
            />
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label
              htmlFor="finance-invoice-status"
              className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase"
            >
              Status
            </Label>
            <Select
              id="finance-invoice-status"
              value={status}
              onChange={(event) =>
                setStatus(
                  event.target.value as 'ALL' | NfeInvoiceStatus,
                )
              }
              aria-label="Filtrar NF-es por status"
            >
              <option value="ALL">Todos os status</option>
              <option value="IN_REVIEW">Em revisão</option>
              <option value="APPROVED">Aprovada</option>
              <option value="REJECTED">Recusada</option>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0 space-y-1.5">
              <Label
                htmlFor="finance-invoice-month"
                className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase"
              >
                Mês
              </Label>
              <Select
                id="finance-invoice-month"
                value={month}
                onChange={(event) => setMonth(event.target.value)}
                aria-label="Filtrar NF-es por mês"
              >
                <option value="">Todos os meses</option>
                {MONTH_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label
                htmlFor="finance-invoice-year"
                className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase"
              >
                Ano
              </Label>
              <Select
                id="finance-invoice-year"
                value={year}
                onChange={(event) => setYear(event.target.value)}
                aria-label="Filtrar NF-es por ano"
              >
                <option value="">Todos os anos</option>
                {yearOptions.map((optionYear) => (
                  <option key={optionYear} value={optionYear}>
                    {optionYear}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </div>
        <div className="flex justify-end border-t border-zinc-200/80 pt-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 rounded-xl bg-white"
            onClick={() => void load(false)}
            disabled={loading}
          >
            <RefreshCw
              className={cn('size-4', loading && 'animate-spin')}
            />
            Atualizar
          </Button>
        </div>
      </section>

      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900"
        >
          <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
          {notice}
        </div>
      ) : null}

      {error ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {error}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 self-start border-rose-200 bg-white/80"
            onClick={() => void load(false)}
          >
            Tentar novamente
          </Button>
        </div>
      ) : null}

      {loading && items.length === 0 ? (
        <div className="sv-surface flex min-h-48 items-center justify-center gap-2 rounded-3xl text-sm text-zinc-500">
          <Loader2 className="size-4 animate-spin text-amber-600" />
          Carregando NF-es...
        </div>
      ) : items.length === 0 ? (
        <div className="sv-surface flex flex-col items-center justify-center gap-2 rounded-3xl px-6 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-700">
            <FileText className="size-5" />
          </span>
          <h3 className="text-base font-semibold text-zinc-900">
            Nenhuma NF-e encontrada
          </h3>
          <p className="max-w-md text-xs leading-5 text-zinc-500 sm:text-sm">
            Ajuste os filtros ou aguarde o envio de NF-es pelos colaboradores.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const isInReview = item.status === 'IN_REVIEW';
            const isApproved = item.status === 'APPROVED';
            const isRejected = item.status === 'REJECTED';
            const approving = approvingId === item.id;
            const rejectingBusyThis = busyId === item.id && rejecting !== null;
            return (
              <article
                key={item.id}
                data-finance-invoice-card={item.id}
                data-finance-invoice-status={item.status}
                data-finance-auto-check={item.autoCheckStatus}
                className={cn(
                  'min-w-0 rounded-3xl border p-4 shadow-2xs sm:p-5',
                  isApproved
                    ? 'border-emerald-200/90 bg-emerald-50/45'
                    : isRejected
                      ? 'border-rose-200/80 bg-rose-50/30'
                      : 'border-sky-200/85 bg-sky-50/35',
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold break-words text-zinc-900">
                        {item.collaboratorName}
                      </h3>
                      <Badge
                        variant={
                          isApproved
                            ? 'success'
                            : isRejected
                              ? 'destructive'
                              : 'warning'
                        }
                      >
                        {STATUS_LABELS[item.status]}
                      </Badge>
                    </div>
                    <p className="text-xs text-zinc-600">
                      CNPJ: {formatCnpjValue(item.collaboratorCnpj)}
                    </p>
                    <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                      <Clock3 className="size-3.5 shrink-0" />
                      Enviada em {formatDateTime(item.submittedAt)} ·{' '}
                      {item.fileName}
                    </p>
                  </div>
                  <div className="min-w-0 text-left sm:text-right">
                    <p className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
                      Esperado
                    </p>
                    <p className="text-lg font-bold tabular-nums text-zinc-900">
                      {formatBrlCents(item.expectedTotalCents)}
                    </p>
                    <p className="text-[11px] text-zinc-600">
                      Lido no PDF:{' '}
                      {item.extractedTotalCents !== null
                        ? formatBrlCents(item.extractedTotalCents)
                        : 'não identificado'}
                    </p>
                  </div>
                </div>

                <div
                  className={cn(
                    'mt-3 flex items-start gap-2 rounded-2xl border px-3 py-2 text-xs font-medium',
                    item.autoCheckStatus === 'MATCHED'
                      ? 'border-emerald-200/80 bg-emerald-50/70 text-emerald-900'
                      : item.autoCheckStatus === 'UNREADABLE'
                        ? 'border-amber-200/80 bg-amber-50/70 text-amber-950'
                        : 'border-rose-200/80 bg-rose-50/70 text-rose-900',
                  )}
                >
                  {item.autoCheckStatus === 'MATCHED' ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  )}
                  <span>{autoCheckLabel(item)}</span>
                </div>

                <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                  <div className="min-w-0 rounded-2xl border border-zinc-200/80 bg-white/85 p-3">
                    <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                      Eventos cobertos ({item.events.length})
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {item.events.map((event) => (
                        <li
                          key={event.eventId}
                          className="flex min-w-0 items-start justify-between gap-2 text-xs"
                        >
                          <span className="min-w-0 break-words text-zinc-800">
                            <span
                              data-finance-event-code={event.eventCode}
                              className="sv-stencil mr-1 inline-flex rounded-full border border-zinc-200 bg-[#faf9f6] px-2 py-0.5 text-[10px] font-bold text-zinc-700"
                            >
                              {event.eventCode}
                            </span>
                            {event.eventName}
                            <span className="ml-1 text-[11px] text-zinc-500">
                              ({event.eventDate.split('-').reverse().join('/')})
                            </span>
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums text-zinc-900">
                            {formatBrlCents(event.eventEarnedCents)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="min-w-0 space-y-2">
                    <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                      Conferência automática
                    </p>
                    <NfeChecksList checks={item.checks} compact />
                  </div>
                </div>

                {item.reviewedAt || item.reviewNotes ? (
                  <div className="mt-3 rounded-2xl border border-zinc-200/80 bg-white/80 px-3 py-2 text-xs text-zinc-700">
                    {item.reviewedAt ? (
                      <p>
                        Revisada em {formatDateTime(item.reviewedAt)}
                        {item.reviewedByName
                          ? ` por ${item.reviewedByName}`
                          : ''}
                      </p>
                    ) : null}
                    {isRejected && item.reviewNotes ? (
                      <p className="mt-1 break-words font-semibold text-rose-800">
                        Motivo da recusa: {item.reviewNotes}
                      </p>
                    ) : item.reviewNotes ? (
                      <p className="mt-1 break-words text-zinc-600">
                        Observação: {item.reviewNotes}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-200/70 pt-3">
                  {item.hasFile ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      data-finance-open-pdf={item.id}
                      className="min-h-11 rounded-xl bg-white"
                      onClick={() => void handleOpenPdf(item)}
                      disabled={fileBusyId === item.id}
                    >
                      {fileBusyId === item.id ? (
                        <Loader2 className="size-4 animate-spin text-amber-600" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                      Abrir PDF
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
                  {canManage && isInReview ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        data-finance-approve={item.id}
                        className="min-h-11 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                        onClick={() => void handleApprove(item)}
                        disabled={
                          approving ||
                          rejectingBusyThis ||
                          fileBusyId === item.id
                        }
                      >
                        {approving ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="size-4" />
                        )}
                        Aprovar
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-finance-reject={item.id}
                        className="min-h-11 rounded-xl border-rose-300 bg-white text-rose-800 hover:bg-rose-50"
                        onClick={() => openRejectDialog(item)}
                        disabled={
                          approving ||
                          rejectingBusyThis ||
                          fileBusyId === item.id
                        }
                      >
                        <XCircle className="size-4" />
                        Recusar
                      </Button>
                    </>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Dialog
        open={rejecting !== null}
        onOpenChange={(open) => {
          if (!open && !rejectingBusy) {
            setRejecting(null);
            setRejectError(null);
          }
        }}
      >
        <DialogContent
          className="max-w-md"
          data-finance-reject-dialog="true"
        >
          <DialogHeader>
            <DialogTitle>Recusar NF-e</DialogTitle>
            <DialogDescription>
              {rejecting
                ? `Informe o motivo da recusa da NF-e de ${rejecting.collaboratorName} (${rejecting.fileName}).`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {rejectError ? (
              <p
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {rejectError}
              </p>
            ) : null}
            <div className="space-y-1.5">
              <Label
                htmlFor="finance-reject-notes"
                className="text-xs font-semibold text-zinc-700"
              >
                Motivo da recusa *
              </Label>
              <Textarea
                id="finance-reject-notes"
                value={rejectNotes}
                onChange={(event) => {
                  setRejectNotes(event.target.value);
                  setRejectError(null);
                }}
                placeholder="Descreva o motivo da recusa para o colaborador..."
                maxLength={2000}
                disabled={rejectingBusy}
                autoFocus
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => {
                setRejecting(null);
                setRejectError(null);
              }}
              disabled={rejectingBusy}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="min-h-11"
              onClick={() => void handleConfirmReject()}
              disabled={rejectingBusy}
            >
              {rejectingBusy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <XCircle className="size-4" />
              )}
              Confirmar recusa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
