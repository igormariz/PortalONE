import { useCallback, useEffect, useRef, useState } from 'react';
import {
  TECHNICAL_PROJECT_MAX_FILE_SIZE_BYTES,
  type LogisticsEventSummary,
  type TechnicalProjectListResponse,
  type TechnicalProjectVersion,
} from '@portalone/shared';
import {
  AlertTriangle,
  Download,
  FileText,
  Loader2,
  Paperclip,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { downloadBlob } from '@/lib/download';
import { getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  fetchCurrentTechnicalProjectBlob,
  fetchTechnicalProjectVersionBlob,
  listEventTechnicalProjects,
  uploadEventTechnicalProject,
} from '@/lib/resources';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', {
    maximumFractionDigits: 1,
  })} MB`;
}

function formatUploadedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const datePart = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  }).format(date);
  const timePart = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
  return `${datePart} às ${timePart}`;
}

function validateSelectedFile(file: File): string | null {
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    return 'Selecione um arquivo com extensão .pdf.';
  }
  if (file.size <= 0) {
    return 'O arquivo selecionado está vazio.';
  }
  if (file.size > TECHNICAL_PROJECT_MAX_FILE_SIZE_BYTES) {
    return 'O PDF do projeto técnico deve ter no máximo 25 MB.';
  }
  return null;
}

function PdfIcon({ size = 'md' }: { size?: 'md' | 'sm' }) {
  return (
    <span
      aria-hidden="true"
      className={
        size === 'md'
          ? 'flex size-12 shrink-0 flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700'
          : 'flex size-10 shrink-0 flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700'
      }
    >
      <FileText className={size === 'md' ? 'size-5' : 'size-4'} />
      <span className="sv-stencil mt-0.5 text-[8px] leading-none font-bold">
        PDF
      </span>
    </span>
  );
}

export function TechnicalProjectDialog({
  open,
  onOpenChange,
  event,
  canUpload,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: LogisticsEventSummary | null;
  canUpload: boolean;
  onChanged?: () => void;
}) {
  const eventId = event?.id ?? null;
  const [data, setData] = useState<TechnicalProjectListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [downloadingVersionId, setDownloadingVersionId] = useState<
    string | null
  >(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadVersions = useCallback(
    async (silent = false) => {
      if (!eventId) return;
      if (!silent) {
        setLoading(true);
        setLoadError(null);
      }
      try {
        const result = await listEventTechnicalProjects(eventId);
        setData(result);
      } catch (caught) {
        if (!silent) setLoadError(getErrorMessage(caught));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [eventId],
  );

  useEffect(() => {
    if (!open || !eventId) return;
    setData(null);
    setLoadError(null);
    setSelectedFile(null);
    setUploading(false);
    setUploadError(null);
    setUploadSuccess(null);
    setDownloadingVersionId(null);
    setDownloadError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    void loadVersions();
  }, [open, eventId, loadVersions]);

  useRealtimeSubscription({
    domains: ['events', 'logistics_events'],
    eventId: open ? eventId : null,
    debounceMs: 180,
    onEvent: () => {
      if (open && eventId) void loadVersions(true);
    },
  });

  const currentVersion = data?.currentVersion ?? null;
  const previousVersions = [...(data?.previousVersions ?? [])].sort(
    (left, right) => right.versionNumber - left.versionNumber,
  );
  const totalVersions = data?.totalVersions ?? 0;
  const nextVersion = totalVersions + 1;

  function handleFileChange(file: File | null) {
    setUploadError(null);
    setUploadSuccess(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const validation = validateSelectedFile(file);
    if (validation) {
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setUploadError(validation);
      return;
    }
    setSelectedFile(file);
  }

  async function handleUpload() {
    if (!event || !selectedFile || uploading || !canUpload) return;
    const validation = validateSelectedFile(selectedFile);
    if (validation) {
      setUploadError(validation);
      return;
    }
    setUploading(true);
    setUploadError(null);
    setUploadSuccess(null);
    try {
      const result = await uploadEventTechnicalProject(
        event.id,
        selectedFile,
      );
      setData({
        currentVersion: result.currentVersion,
        previousVersions: result.previousVersions,
        totalVersions: result.totalVersions,
      });
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setUploadSuccess(
        `Versão ${result.version.versionNumber} enviada com sucesso.`,
      );
      onChanged?.();
    } catch (caught) {
      setUploadError(getErrorMessage(caught));
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(
    version: TechnicalProjectVersion,
    isCurrent: boolean,
  ) {
    if (!event || downloadingVersionId) return;
    setDownloadError(null);
    setDownloadingVersionId(version.id);
    try {
      const blob = isCurrent
        ? await fetchCurrentTechnicalProjectBlob(event.id)
        : await fetchTechnicalProjectVersionBlob(event.id, version.id);
      downloadBlob(
        blob,
        `${event.eventCode}-projeto-tecnico-v${String(
          version.versionNumber,
        ).padStart(2, '0')}.pdf`,
      );
    } catch (caught) {
      setDownloadError(getErrorMessage(caught));
    } finally {
      setDownloadingVersionId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-2xl"
        data-technical-project-dialog="true"
      >
        <DialogHeader>
          <p className="sv-eyebrow">CONTROLE DE VERSÕES</p>
          <DialogTitle className="flex min-w-0 items-center gap-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700">
              <FileText className="size-4" />
            </span>
            Projeto Técnico
          </DialogTitle>
          <DialogDescription className="break-words">
            {event ? `${event.eventCode} · ${event.name}` : 'Evento não informado'}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          {loadError ? (
            <div className="flex flex-col gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 sm:flex-row sm:items-center sm:justify-between">
              <span className="flex min-w-0 items-start gap-1.5 break-words">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>{loadError}</span>
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 shrink-0 rounded-xl border-rose-200 bg-white"
                onClick={() => void loadVersions()}
              >
                Tentar novamente
              </Button>
            </div>
          ) : null}

          <section
            data-technical-project-current-section="true"
            className="min-w-0 space-y-2"
          >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-zinc-900">
                Versão atual
              </h3>
              {data ? (
                <span className="sv-stencil text-[10px] font-semibold text-zinc-500">
                  {totalVersions} versão(ões)
                </span>
              ) : null}
            </div>

            {loading && !data ? (
              <div
                data-technical-project-loading="true"
                className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-4 py-6 text-xs text-zinc-500"
              >
                <Loader2 className="size-4 animate-spin text-amber-600" />
                Carregando versões do projeto técnico...
              </div>
            ) : currentVersion ? (
              <article
                data-technical-project-current-version="true"
                data-version-number={currentVersion.versionNumber}
                className="sv-warm-amber-glow flex min-w-0 flex-col gap-3 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <PdfIcon />
                  <div className="min-w-0 space-y-0.5">
                    <p
                      data-technical-project-current-label="true"
                      className="text-sm leading-5 font-bold text-zinc-900"
                    >
                      Versão {currentVersion.versionNumber}
                    </p>
                    <p
                      data-technical-project-current-filename="true"
                      className="text-[11px] leading-4 break-all text-zinc-600"
                    >
                      {currentVersion.originalFilename} ·{' '}
                      {formatFileSize(currentVersion.sizeBytes)}
                    </p>
                    <p
                      data-technical-project-current-date="true"
                      className="text-[11px] leading-4 text-zinc-600"
                    >
                      Enviado em {formatUploadedAt(currentVersion.uploadedAt)}
                    </p>
                    <p
                      data-technical-project-current-author="true"
                      className="text-[11px] leading-4 text-zinc-500"
                    >
                      Por: {currentVersion.uploadedByName}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-technical-project-download-current="true"
                  className="min-h-11 w-full shrink-0 rounded-xl border-zinc-300/90 bg-white sm:w-auto"
                  disabled={downloadingVersionId !== null}
                  onClick={() => void handleDownload(currentVersion, true)}
                >
                  {downloadingVersionId === currentVersion.id ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Download className="size-4" />
                  )}
                  {downloadingVersionId === currentVersion.id
                    ? 'Baixando...'
                    : 'Baixar PDF'}
                </Button>
              </article>
            ) : loadError ? null : (
              <p
                data-technical-project-empty="true"
                className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-4 py-6 text-center text-xs text-zinc-500"
              >
                Nenhum projeto técnico enviado ainda.
              </p>
            )}

            {downloadError ? (
              <p
                role="alert"
                data-technical-project-download-error="true"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {downloadError}
              </p>
            ) : null}
          </section>

          {canUpload ? (
            <section
              data-technical-project-upload-section="true"
              className="min-w-0 space-y-2 rounded-2xl border border-dashed border-amber-300/80 bg-amber-50/35 p-3.5"
            >
              <div className="flex min-w-0 flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-zinc-900">
                    Enviar nova versão (PDF)
                  </p>
                  <p className="mt-0.5 text-[11px] leading-4 text-zinc-600">
                    Somente PDF, até 25 MB. Próxima versão:{' '}
                    <span className="font-semibold text-zinc-800">
                      Versão {nextVersion}
                    </span>
                    .
                  </p>
                </div>
                <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="sr-only"
                    data-technical-project-file-input="true"
                    aria-label="Selecionar PDF do projeto técnico"
                    disabled={uploading}
                    onChange={(event) =>
                      handleFileChange(event.target.files?.[0] ?? null)
                    }
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-technical-project-select-file="true"
                    className="min-h-11 w-full rounded-xl border-zinc-300/90 bg-white sm:w-auto"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Paperclip className="size-4" />
                    Selecionar PDF
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    data-technical-project-upload-submit="true"
                    className="min-h-11 w-full rounded-xl bg-amber-500 text-amber-950 hover:bg-amber-400 sm:w-auto"
                    disabled={!selectedFile || uploading}
                    onClick={() => void handleUpload()}
                  >
                    {uploading ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Upload className="size-4" />
                    )}
                    {uploading
                      ? 'Enviando...'
                      : totalVersions === 0
                        ? `Enviar como Versão ${nextVersion}`
                        : `Enviar nova versão (Versão ${nextVersion})`}
                  </Button>
                </div>
              </div>
              {selectedFile ? (
                <p
                  data-technical-project-selected-file="true"
                  className="text-[11px] leading-4 font-medium break-all text-zinc-700"
                >
                  {selectedFile.name} · {formatFileSize(selectedFile.size)}
                </p>
              ) : null}
              {uploadError ? (
                <p
                  role="alert"
                  data-technical-project-upload-error="true"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                >
                  {uploadError}
                </p>
              ) : null}
              {uploadSuccess ? (
                <p
                  role="status"
                  data-technical-project-upload-success="true"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
                >
                  {uploadSuccess}
                </p>
              ) : null}
            </section>
          ) : (
            <p className="rounded-xl border border-zinc-200 bg-[#faf9f6] px-3 py-2 text-[11px] leading-4 text-zinc-500">
              Seu perfil pode consultar e baixar versões, mas não enviar novos
              arquivos.
            </p>
          )}

          <section
            data-technical-project-previous-section="true"
            className="min-w-0 space-y-2"
          >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-zinc-900">
                Versões anteriores
              </h3>
              {data ? (
                <span className="sv-stencil text-[10px] font-semibold text-zinc-500">
                  {previousVersions.length} versão(ões)
                </span>
              ) : null}
            </div>

            {previousVersions.length > 0 ? (
              <ul
                data-technical-project-previous-list="true"
                className="space-y-2"
              >
                {previousVersions.map((version) => {
                  const busy = downloadingVersionId === version.id;
                  return (
                    <li
                      key={version.id}
                      data-technical-project-previous-version="true"
                      data-version-number={version.versionNumber}
                      className="flex min-w-0 flex-col gap-2 rounded-2xl border border-zinc-200/85 bg-white p-3 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <PdfIcon size="sm" />
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs leading-4 font-bold text-zinc-900">
                            Versão {version.versionNumber}
                          </p>
                          <p className="text-[11px] leading-4 break-all text-zinc-500">
                            {version.originalFilename} ·{' '}
                            {formatFileSize(version.sizeBytes)}
                          </p>
                          <p className="text-[11px] leading-4 text-zinc-500">
                            Enviado em {formatUploadedAt(version.uploadedAt)}
                          </p>
                          <p className="text-[11px] leading-4 text-zinc-500">
                            Por: {version.uploadedByName}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-technical-project-download-version={version.id}
                        className="min-h-11 w-full shrink-0 rounded-xl border-zinc-300/90 bg-white sm:w-auto"
                        disabled={downloadingVersionId !== null}
                        onClick={() => void handleDownload(version, false)}
                      >
                        {busy ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Download className="size-4" />
                        )}
                        {busy ? 'Baixando...' : 'Baixar'}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : !loading && data ? (
              <p
                data-technical-project-no-previous="true"
                className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-4 py-4 text-center text-xs text-zinc-500"
              >
                Nenhuma versão anterior.
              </p>
            ) : null}
          </section>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
