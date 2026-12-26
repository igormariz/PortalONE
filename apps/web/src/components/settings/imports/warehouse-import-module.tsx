import {
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from 'react';
import {
  WAREHOUSE_IMPORT_MAX_FILE_SIZE_BYTES,
  type WarehouseImportDuplicateStrategy,
  type WarehouseImportExecuteResponse,
  type WarehouseImportFileFormat,
  type WarehouseImportPreviewResponse,
  type WarehouseImportPreviewRow,
  type WarehouseImportRowAction,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { getErrorMessage } from '@/lib/format';
import {
  executeWarehouseImport,
  fetchWarehouseImportTemplateBlob,
  previewWarehouseImport,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type RowFilter = 'all' | 'ready' | 'skipped' | 'errors';

const TEMPLATE_COLUMN_HIGHLIGHTS = [
  'Tipo',
  'Código',
  'Nome',
  'Categoria',
  'Marca',
  'Quantidade',
  'Número de Série',
  'Código do Case',
  'Status',
  'Medidas',
  'Peso',
  'Observações',
] as const;

const FILTER_OPTIONS: Array<{ id: RowFilter; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'ready', label: 'Prontas' },
  { id: 'skipped', label: 'Ignoradas' },
  { id: 'errors', label: 'Com erro' },
];

const ACTION_LABEL: Record<WarehouseImportRowAction, string> = {
  CREATE: 'Criar',
  UPDATE: 'Atualizar',
  SKIP: 'Ignorar',
  ERROR: 'Erro',
};

const ACTION_BADGE_CLASS: Record<WarehouseImportRowAction, string> = {
  CREATE: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  UPDATE: 'border-amber-200 bg-amber-50 text-amber-900',
  SKIP: 'border-zinc-200 bg-zinc-100 text-zinc-600',
  ERROR: 'border-red-200 bg-red-50 text-red-700',
};

const STRATEGY_LABEL: Record<WarehouseImportDuplicateStrategy, string> = {
  SKIP: 'Ignorar existentes (somente novos)',
  UPDATE: 'Atualizar dados existentes',
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(1).replace('.', ',')} ${units[unitIndex] ?? 'MB'}`;
}

function extensionOf(fileName: string): string {
  const index = fileName.lastIndexOf('.');
  return index >= 0 ? fileName.slice(index + 1).toLowerCase() : '';
}

function entityTypeLabel(entityType: WarehouseImportPreviewRow['entityType']): string {
  if (entityType === 'CASE') return 'Case';
  if (entityType === 'EQUIPAMENTO') return 'Equipamento';
  return 'Inválido';
}

function isRowReady(row: WarehouseImportPreviewRow): boolean {
  return row.action === 'CREATE' || row.action === 'UPDATE';
}

function filterRowsBy(
  rows: WarehouseImportPreviewRow[],
  filter: RowFilter,
): WarehouseImportPreviewRow[] {
  if (filter === 'ready') return rows.filter(isRowReady);
  if (filter === 'skipped') return rows.filter((row) => row.action === 'SKIP');
  if (filter === 'errors') return rows.filter((row) => row.action === 'ERROR');
  return rows;
}

function countByFilter(
  rows: WarehouseImportPreviewRow[],
  filter: RowFilter,
): number {
  return filterRowsBy(rows, filter).length;
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  if (/[";\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function buildErrorRowsCsv(preview: WarehouseImportPreviewResponse): string {
  const header = [
    'Linha',
    'Aba',
    'Tipo',
    'Código',
    'Nome',
    'Quantidade',
    'Código do Case',
    'Mensagens',
  ];
  const lines = [header.map(csvCell).join(';')];
  for (const row of preview.rows.filter((item) => item.action === 'ERROR')) {
    lines.push(
      [
        String(row.rowNumber),
        row.sheetName ?? '',
        entityTypeLabel(row.entityType),
        row.code,
        row.name,
        String(row.quantity),
        row.caseRef ?? '',
        row.messages.join(' | '),
      ]
        .map(csvCell)
        .join(';'),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function RowActionBadge({ action }: { action: WarehouseImportRowAction }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold',
        ACTION_BADGE_CLASS[action],
      )}
    >
      {ACTION_LABEL[action]}
    </span>
  );
}

function PreviewMessages({ row }: { row: WarehouseImportPreviewRow }) {
  if (row.messages.length === 0) {
    return <span className="text-zinc-400">—</span>;
  }
  return (
    <div className="min-w-0 space-y-0.5">
      {row.messages.map((message, index) => (
        <p
          key={`${row.rowNumber}-${index}-${message}`}
          className={cn(
            'break-words text-xs leading-5',
            row.action === 'ERROR' ? 'text-red-700' : 'text-zinc-600',
          )}
        >
          {message}
        </p>
      ))}
    </div>
  );
}

function PreviewTableDesktop({
  rows,
}: {
  rows: WarehouseImportPreviewRow[];
}) {
  return (
    <div className="sv-table-surface hidden max-w-full overflow-x-auto md:block">
      <table className="w-full min-w-[820px] border-collapse text-left text-xs">
        <thead className="border-b border-zinc-200 bg-[#faf9f6] text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
          <tr>
            <th className="px-3 py-2.5">Linha</th>
            <th className="px-3 py-2.5">Tipo</th>
            <th className="px-3 py-2.5">Código</th>
            <th className="px-3 py-2.5">Nome</th>
            <th className="px-3 py-2.5">Qtd.</th>
            <th className="px-3 py-2.5">Case</th>
            <th className="px-3 py-2.5">Status</th>
            <th className="px-3 py-2.5">Mensagens</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {rows.map((row) => (
            <tr
              key={`${row.rowNumber}-${row.sheetName ?? ''}-${row.code}`}
              className={row.action === 'ERROR' ? 'bg-red-50/40' : undefined}
            >
              <td className="px-3 py-2.5 align-top">
                <span className="sv-stencil font-semibold text-zinc-700">
                  {row.rowNumber}
                </span>
                {row.sheetName ? (
                  <p className="mt-0.5 max-w-24 break-words text-[11px] text-zinc-400">
                    {row.sheetName}
                  </p>
                ) : null}
              </td>
              <td className="px-3 py-2.5 align-top font-medium text-zinc-700">
                {entityTypeLabel(row.entityType)}
              </td>
              <td className="max-w-44 px-3 py-2.5 align-top break-words text-zinc-700">
                {row.code || 'Automático'}
              </td>
              <td className="max-w-56 px-3 py-2.5 align-top break-words font-semibold text-zinc-900">
                {row.name || '—'}
              </td>
              <td className="px-3 py-2.5 align-top sv-stencil text-zinc-700">
                {row.quantity}
              </td>
              <td className="max-w-40 px-3 py-2.5 align-top break-words text-zinc-600">
                {row.caseRef || '—'}
              </td>
              <td className="px-3 py-2.5 align-top">
                <RowActionBadge action={row.action} />
              </td>
              <td className="max-w-72 px-3 py-2.5 align-top">
                <PreviewMessages row={row} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PreviewCardsMobile({
  rows,
}: {
  rows: WarehouseImportPreviewRow[];
}) {
  return (
    <div className="min-w-0 space-y-2.5 md:hidden">
      {rows.map((row) => (
        <article
          key={`${row.rowNumber}-${row.sheetName ?? ''}-${row.code}`}
          className={cn(
            'sv-surface min-w-0 rounded-2xl p-3.5',
            row.action === 'ERROR' && 'border-red-200 bg-red-50/50',
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="sv-stencil text-[11px] font-semibold text-zinc-500">
                Linha {row.rowNumber}
                {row.sheetName ? ` · ${row.sheetName}` : ''}
              </p>
              <p className="mt-1 break-words text-sm font-semibold text-zinc-900">
                {row.name || 'Sem nome'}
              </p>
            </div>
            <RowActionBadge action={row.action} />
          </div>
          <dl className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
            <div className="min-w-0">
              <dt className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                Tipo
              </dt>
              <dd className="mt-0.5 break-words text-zinc-700">
                {entityTypeLabel(row.entityType)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                Quantidade
              </dt>
              <dd className="sv-stencil mt-0.5 text-zinc-700">{row.quantity}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                Código
              </dt>
              <dd className="mt-0.5 break-words text-zinc-700">
                {row.code || 'Automático'}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                Case
              </dt>
              <dd className="mt-0.5 break-words text-zinc-700">
                {row.caseRef || '—'}
              </dd>
            </div>
          </dl>
          {row.messages.length > 0 ? (
            <div className="mt-2.5 border-t border-zinc-100 pt-2">
              <PreviewMessages row={row} />
            </div>
          ) : null}
        </article>
      ))}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: number;
  hint: string;
  tone?: 'danger' | 'warning';
}) {
  return (
    <div
      className={cn(
        'sv-surface min-w-0 rounded-2xl p-3',
        tone === 'danger' && 'border-red-200 bg-red-50/60',
        tone === 'warning' && 'border-amber-200 bg-amber-50/60',
      )}
    >
      <p className="text-[10px] leading-4 font-semibold tracking-wider text-zinc-500 uppercase">
        {label}
      </p>
      <p
        className={cn(
          'sv-stencil mt-1 text-xl font-bold text-zinc-950',
          tone === 'danger' && 'text-red-700',
        )}
      >
        {value}
      </p>
      <p className="mt-0.5 break-words text-[11px] leading-4 text-zinc-500">
        {hint}
      </p>
    </div>
  );
}

export function WarehouseImportModule({
  canManage,
}: {
  canManage: boolean;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragCounterRef = useRef(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [duplicateStrategy, setDuplicateStrategy] =
    useState<WarehouseImportDuplicateStrategy>('SKIP');
  const [preview, setPreview] =
    useState<WarehouseImportPreviewResponse | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [result, setResult] =
    useState<WarehouseImportExecuteResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ignoreInvalidRows, setIgnoreInvalidRows] = useState(false);
  const [rowFilter, setRowFilter] = useState<RowFilter>('all');
  const [dragging, setDragging] = useState(false);
  const [templateDownloading, setTemplateDownloading] =
    useState<WarehouseImportFileFormat | null>(null);

  const busy = previewing || executing || templateDownloading !== null;

  if (!canManage) {
    return (
      <section className="sv-surface min-w-0 space-y-3 rounded-3xl p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-700">
            <AlertTriangle className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="sv-eyebrow">PERMISSÃO NECESSÁRIA</p>
            <h4 className="mt-1 text-base font-bold text-zinc-950">
              Importação disponível para gestores de configurações
            </h4>
            <p className="mt-1 text-sm leading-6 text-zinc-600">
              Seu perfil pode consultar Configurações, mas não tem permissão
              para pré-validar ou executar importações.
            </p>
          </div>
        </div>
      </section>
    );
  }

  function openFileDialog() {
    if (busy) return;
    fileInputRef.current?.click();
  }

  function resetPreview() {
    setPreview(null);
    setResult(null);
    setError(null);
    setIgnoreInvalidRows(false);
    setRowFilter('all');
  }

  function acceptFile(file: File) {
    const ext = extensionOf(file.name);
    if (ext !== 'xlsx' && ext !== 'csv') {
      setFileError('Extensão não suportada. Envie um arquivo .xlsx ou .csv.');
      setSelectedFile(null);
      resetPreview();
      return;
    }
    if (file.size > WAREHOUSE_IMPORT_MAX_FILE_SIZE_BYTES) {
      setFileError('O arquivo excede o limite de 10 MB.');
      setSelectedFile(null);
      resetPreview();
      return;
    }
    setFileError(null);
    setSelectedFile(file);
    resetPreview();
  }

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) acceptFile(file);
  }

  function handleClearFile() {
    if (busy) return;
    setSelectedFile(null);
    setFileError(null);
    setError(null);
    setResult(null);
    setPreview(null);
    setIgnoreInvalidRows(false);
    setRowFilter('all');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (busy) return;
    dragCounterRef.current += 1;
    setDragging(true);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!busy) event.dataTransfer.dropEffect = 'copy';
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) setDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragCounterRef.current = 0;
    setDragging(false);
    if (busy) return;
    const file = event.dataTransfer.files?.[0];
    if (file) acceptFile(file);
  }

  function handleDropzoneKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openFileDialog();
    }
  }

  function handleStrategyChange(
    event: ChangeEvent<HTMLSelectElement>,
  ) {
    const next = event.target.value as WarehouseImportDuplicateStrategy;
    setDuplicateStrategy(next);
    resetPreview();
  }

  async function downloadTemplate(format: WarehouseImportFileFormat) {
    if (templateDownloading) return;
    setTemplateDownloading(format);
    setError(null);
    try {
      const blob = await fetchWarehouseImportTemplateBlob(format);
      triggerBlobDownload(blob, `modelo-importacao-armazem.${format}`);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setTemplateDownloading(null);
    }
  }

  async function handlePreview() {
    if (!selectedFile || previewing) return;
    setPreviewing(true);
    setError(null);
    setFileError(null);
    setResult(null);
    setIgnoreInvalidRows(false);
    setRowFilter('all');
    try {
      const data = await previewWarehouseImport(
        selectedFile,
        duplicateStrategy,
      );
      setPreview(data);
    } catch (caught) {
      setPreview(null);
      setError(getErrorMessage(caught));
    } finally {
      setPreviewing(false);
    }
  }

  async function handleExecute() {
    if (!selectedFile || !preview || executing) return;
    if (preview.summary.errorCount > 0 && !ignoreInvalidRows) return;
    setExecuting(true);
    setError(null);
    try {
      const data = await executeWarehouseImport({
        file: selectedFile,
        duplicateStrategy,
        ignoreInvalidRows,
      });
      setResult(data);
      setPreview(null);
      setIgnoreInvalidRows(false);
      setRowFilter('all');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setExecuting(false);
    }
  }

  function handleDownloadErrorRows() {
    if (!preview) return;
    const csv = buildErrorRowsCsv(preview);
    const baseName = preview.fileName.replace(/\.[^.]+$/, '') || 'importacao';
    triggerBlobDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      `linhas-com-erro-${baseName}.csv`,
    );
  }

  function startNewImport() {
    setSelectedFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
    setFileError(null);
    setDuplicateStrategy('SKIP');
    setIgnoreInvalidRows(false);
    setRowFilter('all');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  const filteredRows = preview ? filterRowsBy(preview.rows, rowFilter) : [];
  const hasActionableRows = preview
    ? preview.rows.some(isRowReady)
    : false;
  const confirmDisabled =
    !selectedFile ||
    !preview ||
    previewing ||
    executing ||
    !hasActionableRows ||
    (preview.summary.errorCount > 0 && !ignoreInvalidRows);
  const hasErrors = (preview?.summary.errorCount ?? 0) > 0;
  const displayedError = fileError ?? error;

  return (
    <div className="min-w-0 space-y-4" data-import-module="warehouse">
      {result ? (
        <section
          className="sv-surface sv-spotlight-cone min-w-0 space-y-4 rounded-3xl p-4 sm:p-5"
          data-import-success="true"
          role="status"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="sv-eyebrow">IMPORTAÇÃO CONCLUÍDA</p>
                <h4 className="mt-1 text-base font-bold tracking-tight text-zinc-950">
                  Equipamentos e Cases importados com sucesso
                </h4>
                <p className="mt-1 break-words text-xs leading-5 text-zinc-600">
                  {result.fileName} ·{' '}
                  {result.fileFormat === 'xlsx' ? 'Excel (.xlsx)' : 'CSV (.csv)'}{' '}
                  · {STRATEGY_LABEL[result.duplicateStrategy]}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
              <Button asChild size="lg">
                <Link to="/armazem?tab=equipamentos">
                  Abrir Armazém
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={startNewImport}
              >
                <RefreshCw className="size-4" />
                Nova importação
              </Button>
            </div>
          </div>

          <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <SummaryCard
              label="Cases criados"
              value={result.summary.casesCreated}
              hint="Novos Cases físicos"
            />
            <SummaryCard
              label="Cases atualizados"
              value={result.summary.casesUpdated}
              hint="Registros existentes"
            />
            <SummaryCard
              label="Equipamentos criados"
              value={result.summary.equipmentUnitsCreated}
              hint={`${result.summary.equipmentModelsCreated} modelo(s), ${result.summary.equipmentModelsUpdated} atualizado(s)`}
            />
            <SummaryCard
              label="Vínculos criados"
              value={result.summary.linksCreated}
              hint="Equipamentos em Cases"
            />
            <SummaryCard
              label="Ignorados"
              value={
                result.summary.casesSkipped + result.summary.equipmentSkipped
              }
              hint="Registros existentes"
            />
            <SummaryCard
              label="Linhas inválidas"
              value={result.summary.invalidRowsIgnored}
              hint="Ignoradas na execução"
            />
          </div>

          {result.ignoredRows.length > 0 || result.skippedRows.length > 0 ? (
            <div className="rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3 text-xs leading-5 text-zinc-600">
              {result.ignoredRows.length > 0
                ? `${result.ignoredRows.length} linha(s) com erro foram ignoradas.`
                : ''}{' '}
              {result.skippedRows.length > 0
                ? `${result.skippedRows.length} linha(s) existentes foram puladas conforme a estratégia escolhida.`
                : ''}
            </div>
          ) : null}
        </section>
      ) : (
        <>
          {displayedError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0 break-words">{displayedError}</span>
            </div>
          ) : null}

          <section
            className="sv-warm-amber-glow min-w-0 rounded-3xl p-4 sm:p-5"
            data-import-template-card="true"
          >
            <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
              <div className="min-w-0">
                <p className="sv-eyebrow">MODELO OFICIAL</p>
                <h4 className="mt-1 text-base font-bold tracking-tight text-zinc-950">
                  Planilha modelo para importar Equipamentos e Cases
                </h4>
                <p className="mt-1 max-w-3xl text-xs leading-5 text-zinc-600 sm:text-sm">
                  Use Excel (.xlsx) com uma aba e a coluna Tipo, ou duas abas
                  Cases e Equipamentos, ou CSV com separador ponto e vírgula ou
                  vírgula. Tamanho máximo de 10 MB.
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {TEMPLATE_COLUMN_HIGHLIGHTS.map((column) => (
                    <span
                      key={column}
                      className="rounded-full border border-amber-200/80 bg-white/75 px-2.5 py-1 text-[11px] font-medium text-amber-900"
                    >
                      {column}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex shrink-0 flex-col gap-2 sm:flex-row xl:flex-col 2xl:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void downloadTemplate('xlsx')}
                  disabled={templateDownloading !== null}
                  className="border-amber-200/90 bg-white/85"
                  data-import-template-download="xlsx"
                >
                  {templateDownloading === 'xlsx' ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Download className="size-4" />
                  )}
                  Baixar modelo (.xlsx)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void downloadTemplate('csv')}
                  disabled={templateDownloading !== null}
                  className="border-amber-200/90 bg-white/85"
                  data-import-template-download="csv"
                >
                  {templateDownloading === 'csv' ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Download className="size-4" />
                  )}
                  Baixar modelo (.csv)
                </Button>
              </div>
            </div>
          </section>

          <section className="sv-surface min-w-0 space-y-4 rounded-3xl p-4 sm:p-5">
            <div className="min-w-0">
              <p className="sv-eyebrow">ETAPA 1 · ARQUIVO</p>
              <h4 className="mt-1 text-base font-bold tracking-tight text-zinc-950">
                Selecione a planilha para pré-validação
              </h4>
              <p className="mt-1 text-xs leading-5 text-zinc-600 sm:text-sm">
                O arquivo é analisado antes de qualquer gravação no banco. Você
                verá cada linha, o status previsto e as mensagens de validação.
              </p>
            </div>

            {selectedFile ? (
              <div
                className="flex flex-col gap-3 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                data-import-selected-file="true"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-700">
                    <FileSpreadsheet className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p
                      className="truncate text-sm font-semibold text-zinc-900"
                      title={selectedFile.name}
                    >
                      {selectedFile.name}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
                      <span>{formatFileSize(selectedFile.size)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="sv-stencil rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                        {extensionOf(selectedFile.name)}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={openFileDialog}
                    disabled={busy}
                  >
                    <RefreshCw className="size-4" />
                    Trocar arquivo
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Remover arquivo selecionado"
                    onClick={handleClearFile}
                    disabled={busy}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                aria-label="Selecionar arquivo do computador"
                data-import-dropzone="true"
                onClick={openFileDialog}
                onKeyDown={handleDropzoneKeyDown}
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={cn(
                  'flex min-h-44 cursor-pointer flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed px-4 py-7 text-center transition-all outline-none',
                  'focus-visible:border-amber-400 focus-visible:ring-[3px] focus-visible:ring-amber-500/20',
                  dragging
                    ? 'border-amber-400 bg-amber-50/80 shadow-[0_12px_28px_-14px_rgba(245,158,11,0.45)]'
                    : 'border-zinc-300 bg-white/70 hover:border-amber-300 hover:bg-amber-50/30',
                  busy && 'pointer-events-none opacity-60',
                )}
              >
                <span
                  className={cn(
                    'flex size-12 items-center justify-center rounded-2xl border transition-colors',
                    dragging
                      ? 'border-amber-300 bg-white text-amber-700'
                      : 'border-zinc-200 bg-[#faf9f6] text-zinc-500',
                  )}
                >
                  <Upload className="size-5" />
                </span>
                <p className="text-sm font-semibold text-zinc-900">
                  {dragging
                    ? 'Solte o arquivo para selecionar'
                    : 'Arraste e solte o arquivo aqui'}
                </p>
                <p className="max-w-md text-xs leading-5 text-zinc-600">
                  Aceita .xlsx ou .csv até 10 MB. Clique em qualquer lugar desta
                  área para abrir o seletor do computador.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={(event) => {
                    event.stopPropagation();
                    openFileDialog();
                  }}
                >
                  <Upload className="size-4" />
                  Selecionar arquivo do computador
                </Button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv"
              className="sr-only"
              aria-label="Selecionar arquivo .xlsx ou .csv"
              data-import-file-input="true"
              onChange={handleFileInputChange}
            />

            <div className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="warehouse-import-duplicate-strategy">
                  Quando encontrar registro já existente
                </Label>
                <Select
                  id="warehouse-import-duplicate-strategy"
                  value={duplicateStrategy}
                  onChange={handleStrategyChange}
                  disabled={busy}
                >
                  <option value="SKIP">
                    Ignorar existentes (somente novos)
                  </option>
                  <option value="UPDATE">Atualizar dados existentes</option>
                </Select>
              </div>
              <Button
                type="button"
                size="lg"
                onClick={() => void handlePreview()}
                disabled={!selectedFile || previewing || executing}
                data-import-analyze="true"
                className="w-full md:w-auto"
              >
                {previewing ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="size-4" />
                )}
                {previewing ? 'Analisando arquivo...' : 'Analisar arquivo'}
              </Button>
            </div>
          </section>

          {preview ? (
            <section
              className="sv-surface min-w-0 space-y-4 rounded-3xl p-4 sm:p-5"
              data-import-preview="true"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="sv-eyebrow">ETAPA 2 · PRÉVIA E VALIDAÇÃO</p>
                  <h4
                    className="mt-1 truncate text-base font-bold tracking-tight text-zinc-950"
                    title={preview.fileName}
                  >
                    Prévia de {preview.fileName}
                  </h4>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {preview.totalRows} linha(s) analisada(s) ·{' '}
                    {preview.fileFormat === 'xlsx'
                      ? 'Excel (.xlsx)'
                      : 'CSV (.csv)'}{' '}
                    · {STRATEGY_LABEL[duplicateStrategy]}
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className="sv-stencil w-fit shrink-0 border-zinc-200 bg-white uppercase"
                >
                  {preview.fileFormat}
                </Badge>
              </div>

              <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                <SummaryCard
                  label="Cases a criar"
                  value={preview.summary.casesToCreate}
                  hint={`${preview.summary.casesToUpdate} atualizar · ${preview.summary.casesToSkip} ignorar`}
                />
                <SummaryCard
                  label="Equipamentos / unidades"
                  value={preview.summary.equipmentUnitsToCreate}
                  hint={`${preview.summary.equipmentModelsToCreate} modelo(s) novo(s) · ${preview.summary.equipmentModelsToUpdate} atualizado(s)`}
                />
                <SummaryCard
                  label="Vínculos em cases"
                  value={preview.summary.linksToCreate}
                  hint="Equipamentos em Cases"
                />
                <SummaryCard
                  label="Ignorados"
                  value={
                    preview.summary.casesToSkip +
                    preview.summary.equipmentToSkip
                  }
                  hint="Registros existentes"
                />
                <SummaryCard
                  label="Erros"
                  value={preview.summary.errorCount}
                  hint={
                    preview.summary.errorCount > 0
                      ? 'Requer atenção'
                      : 'Nenhum erro'
                  }
                  tone={preview.summary.errorCount > 0 ? 'danger' : undefined}
                />
              </div>

              {hasErrors ? (
                <div
                  className="rounded-2xl border border-red-200 bg-red-50/70 p-3.5"
                  data-import-errors="true"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-red-800">
                        {preview.summary.errorCount} linha(s) com erro de
                        validação
                      </p>
                      <p className="mt-1 text-xs leading-5 text-red-700">
                        Corrija o arquivo e analise novamente, ou escolha a opção
                        abaixo para importar apenas as linhas válidas.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleDownloadErrorRows}
                      className="w-full shrink-0 border-red-200 bg-white/85 sm:w-auto"
                      data-import-download-errors="true"
                    >
                      <Download className="size-4" />
                      Baixar CSV com erros
                    </Button>
                  </div>

                  <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-2.5 rounded-xl border border-red-200/80 bg-white/75 p-3">
                    <Checkbox
                      checked={ignoreInvalidRows}
                      onCheckedChange={(checked) =>
                        setIgnoreInvalidRows(checked === true)
                      }
                      disabled={executing}
                      aria-label="Ignorar linhas com erro e importar somente as válidas"
                    />
                    <span className="min-w-0 text-xs leading-5 font-medium text-zinc-800 sm:text-sm">
                      Ignorar linhas com erro e importar somente as válidas
                    </span>
                  </label>
                </div>
              ) : null}

              <div className="min-w-0 space-y-2.5">
                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="Filtrar linhas da prévia"
                >
                  {FILTER_OPTIONS.map((option) => {
                    const active = rowFilter === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setRowFilter(option.id)}
                        className={cn(
                          'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                          active
                            ? 'border-zinc-900 bg-zinc-900 text-white shadow-xs'
                            : 'border-zinc-200 bg-white text-zinc-600 hover:border-amber-300 hover:text-zinc-900',
                        )}
                      >
                        <span>{option.label}</span>
                        <span
                          className={cn(
                            'sv-stencil rounded-full px-1.5 py-0.5 text-[10px]',
                            active
                              ? 'bg-white/15 text-white'
                              : 'bg-zinc-100 text-zinc-600',
                          )}
                        >
                          {countByFilter(preview.rows, option.id)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {filteredRows.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-zinc-300 bg-white/60 p-5 text-center text-sm text-zinc-500">
                    Nenhuma linha neste filtro.
                  </div>
                ) : (
                  <>
                    <PreviewTableDesktop rows={filteredRows} />
                    <PreviewCardsMobile rows={filteredRows} />
                  </>
                )}
              </div>

              <div className="flex flex-col gap-3 border-t border-zinc-200/80 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="min-w-0 text-xs leading-5 text-zinc-600">
                  {hasErrors && !ignoreInvalidRows
                    ? 'Marque a opção para ignorar linhas com erro ou corrija o arquivo antes de confirmar.'
                    : !hasActionableRows
                      ? 'Nenhum registro novo para importar com esta estratégia.'
                      : 'A confirmação grava os registros em uma transação e atualiza o Armazém.'}
                </p>
                <Button
                  type="button"
                  size="lg"
                  onClick={() => void handleExecute()}
                  disabled={confirmDisabled}
                  data-import-confirm="true"
                  className="w-full shrink-0 sm:w-auto"
                >
                  {executing ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="size-4" />
                  )}
                  {executing ? 'Importando...' : 'Confirmar importação'}
                </Button>
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
