import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { MyEventInvoice } from '@portalone/shared';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { NfeChecksList } from '@/components/events/nfe-checks-list';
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
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api';
import { formatCurrencyCents, getErrorMessage } from '@/lib/format';
import { resubmitMyEventInvoice } from '@/lib/resources';

const NFE_MAX_FILE_BYTES = 10 * 1024 * 1024;

function formatBrlCents(value: number): string {
  return formatCurrencyCents(value).replace(/\u00a0/g, ' ');
}

function formatDateBrFromIsoDate(value: string): string {
  const [year, month, day] = value.split('-');
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
}

export function NfeResubmitDialog({
  invoice,
  onClose,
  onResubmitted,
  onStaleConflict,
}: {
  invoice: MyEventInvoice | null;
  onClose: () => void;
  onResubmitted: (invoice: MyEventInvoice) => void;
  onStaleConflict?: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const invoiceId = invoice?.id ?? null;

  useEffect(() => {
    setFile(null);
    setFileError(null);
    setSubmitError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [invoiceId]);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setFileError(null);
    setSubmitError(null);
    if (!selected) {
      setFile(null);
      return;
    }
    const isPdfName = selected.name.toLowerCase().endsWith('.pdf');
    const isPdfMime =
      selected.type === 'application/pdf' || selected.type === '';
    if (!isPdfName || !isPdfMime) {
      setFile(null);
      setFileError('Selecione apenas arquivo PDF (.pdf).');
      event.target.value = '';
      return;
    }
    if (selected.size > NFE_MAX_FILE_BYTES) {
      setFile(null);
      setFileError('O PDF deve ter no máximo 10 MB.');
      event.target.value = '';
      return;
    }
    setFile(selected);
  }

  async function handleConfirm() {
    if (!invoice || !file || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const response = await resubmitMyEventInvoice(invoice.id, { file });
      onResubmitted(response.invoice);
    } catch (caught) {
      setSubmitError(getErrorMessage(caught));
      if (caught instanceof ApiError && caught.status === 409) {
        onStaleConflict?.();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={invoice !== null}
      onOpenChange={(open) => {
        if (!open && !submitting) onClose();
      }}
    >
      {invoice ? (
        <DialogContent
          className="sv-surface max-w-lg border-amber-200/80"
          data-nfe-resubmit-dialog="true"
        >
          <DialogHeader className="sv-glass-bar">
            <div className="flex min-w-0 items-start gap-2.5 pr-2">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-100/80 text-amber-800">
                <RefreshCw className="size-4" />
              </span>
              <div className="min-w-0">
                <DialogTitle className="text-base sm:text-lg">
                  Reenviar NF-e
                </DialogTitle>
                <DialogDescription className="mt-1 text-xs leading-5 sm:text-sm">
                  Envie um novo PDF para substituir a NF-e divergente. Os mesmos
                  eventos e o valor esperado serão mantidos.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <DialogBody className="space-y-3.5 bg-[#fcfbf9]">
            <section
              data-nfe-resubmit-summary="true"
              className="sv-warm-amber-glow sv-spotlight-cone min-w-0 space-y-2.5 rounded-2xl p-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="sv-eyebrow">
                    Eventos cobertos ({invoice.events.length})
                  </p>
                  <p className="mt-1 text-[11px] break-all text-zinc-600">
                    NF-e atual: {invoice.fileName}
                  </p>
                </div>
                <div className="min-w-0 text-left sm:text-right">
                  <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                    Valor esperado
                  </p>
                  <p
                    data-nfe-resubmit-expected-total="true"
                    className="text-base font-bold tabular-nums text-zinc-900"
                  >
                    {formatBrlCents(invoice.expectedTotalCents)}
                  </p>
                </div>
              </div>
              <ul className="space-y-1.5">
                {invoice.events.map((event) => (
                  <li
                    key={event.eventId}
                    className="flex min-w-0 items-start justify-between gap-2 text-xs"
                  >
                    <span className="min-w-0 break-words text-zinc-800">
                      <span
                        data-nfe-resubmit-event-code={event.eventCode}
                        className="sv-stencil mr-1 inline-flex rounded-full border border-zinc-200 bg-[#faf9f6] px-1.5 py-0.5 text-[10px] font-bold text-zinc-700"
                      >
                        {event.eventCode}
                      </span>
                      {event.eventName}
                      <span className="ml-1 text-[11px] text-zinc-500">
                        ({formatDateBrFromIsoDate(event.eventDate)})
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-zinc-900">
                      {formatBrlCents(event.eventEarnedCents)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section
              data-nfe-resubmit-divergences="true"
              className="sv-surface min-w-0 space-y-2 rounded-2xl p-3.5"
            >
              <p className="sv-eyebrow">Divergências da tentativa anterior</p>
              <NfeChecksList checks={invoice.checks} compact />
            </section>

            <p
              data-nfe-resubmit-warning="true"
              className="flex items-start gap-2 rounded-2xl border border-amber-200/90 bg-amber-50/80 px-3 py-2.5 text-[11px] leading-5 font-medium text-amber-950"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <span>
                Ao reenviar, o PDF anterior será excluído automaticamente do
                servidor.
              </span>
            </p>

            <div className="min-w-0 space-y-1.5 rounded-2xl border border-zinc-200/85 bg-white p-3.5">
              <Label
                htmlFor="nfe-resubmit-file"
                className="block text-xs font-semibold text-zinc-800"
              >
                Novo PDF da NF-e (somente PDF, máx. 10 MB)
              </Label>
              <input
                ref={fileInputRef}
                id="nfe-resubmit-file"
                data-nfe-resubmit-file="true"
                type="file"
                accept="application/pdf,.pdf"
                onChange={handleFileChange}
                disabled={submitting}
                className="block min-h-11 w-full min-w-0 cursor-pointer rounded-xl border border-zinc-200/90 bg-white px-3 py-2 text-xs text-zinc-700 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:border-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50 disabled:cursor-not-allowed disabled:opacity-60"
              />
              {file ? (
                <p
                  data-nfe-resubmit-file-name="true"
                  className="text-[11px] break-all text-zinc-600"
                >
                  {file.name} · {formatFileSize(file.size)}
                </p>
              ) : null}
              {fileError ? (
                <p
                  role="alert"
                  className="text-[11px] font-medium text-rose-700"
                >
                  {fileError}
                </p>
              ) : null}
            </div>

            {submitError ? (
              <p
                role="alert"
                data-nfe-resubmit-error="true"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {submitError}
              </p>
            ) : null}
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full sm:w-auto"
              onClick={onClose}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              data-nfe-resubmit-confirm="true"
              className="min-h-11 w-full sm:w-auto"
              onClick={() => void handleConfirm()}
              disabled={!file || submitting}
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              {submitting ? 'Reenviando...' : 'Confirmar reenvio'}
            </Button>
          </DialogFooter>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
