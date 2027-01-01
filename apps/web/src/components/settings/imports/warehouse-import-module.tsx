import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  WAREHOUSE_IMPORT_MAX_FILE_SIZE_BYTES,
  type WarehouseImportDuplicateStrategy,
  type WarehouseImportExecuteResponse,
  type WarehouseImportFileFormat,
  type WarehouseImportPreviewResponse,
  type WarehouseImportPreviewRow,
  type WarehouseImportPurgeSummary,
  type WarehouseImportRowAction,
  type WarehouseImportStats,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCanDeleteRecords } from '@/auth/use-permission';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  executeWarehouseImport,
  fetchWarehouseExportBlob,
  fetchWarehouseImportTemplateBlob,
  getWarehouseImportStats,
  previewWarehouseImport,
  purgeWarehouseDatabase,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type RowFilter = 'all' | 'ready' | 'skipped' | 'errors';

const EMPTY_STATS: WarehouseImportStats = {
  casesCount: 0,
  equipmentModelsCount: 0,
  equipmentUnitsCount: 0,
  kitsCount: 0,
  categoriesCount: 0,
  linkedEventItemsCount: 0,
};

const IMPORT_FILE_SIZE_LIMIT_LABEL = `${Math.round(
  WAREHOUSE_IMPORT_MAX_FILE_SIZE_BYTES / (1024 * 1024),
)} MB`;

const TEMPLATE_COLUMN_HIGHLIGHTS = [
  'Tipo',
  'Código',
  'Unidade',
  'Nome',
  'Categoria',
  'Marca',
  'Código do Modelo',
  'Quantidade',
  'Quantidade em Estoque',
  'Controle por Código Individual',
  'Número de Série',
  'Código do Case',
  'Status',
  'Medidas',
  'Peso',
  'Observações',
  'Item do Kit',
  'Tipo do Item',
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
  if (entityType === 'KIT') return 'Kit de equipamentos';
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

function rowReferenceLabel(row: WarehouseImportPreviewRow): string {
  if (row.entityType === 'KIT') {
    if (!row.itemRef) return 'Sem item';
    return row.itemType
      ? `${row.itemType === 'CASE' ? 'Case' : 'Equipamento'} · ${row.itemRef}`
      : row.itemRef;
  }
  return row.caseRef || '—';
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
    'Unidade',
    'Nome',
    'Quantidade',
    'Controle',
    'Quantidade em Estoque',
    'Código do Case',
    'Item do Kit',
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
        row.unitName ?? '',
        row.name,
        String(row.quantity),
        row.trackByAsset === undefined
          ? ''
          : row.trackByAsset
            ? 'Código individual'
            : 'Quantidade',
        row.stockQuantity === null || row.stockQuantity === undefined
          ? ''
          : String(row.stockQuantity),
        row.caseRef ?? '',
        row.itemRef ?? '',
        row.messages.join(' | '),
      ]
        .map(csvCell)
        .join(';'),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function KitBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      data-entity-badge="KIT"
      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900 shadow-2xs"
    >
      <Boxes className="size-3" />
      {compact ? 'Kit' : 'Kit de equipamentos'}
    </span>
  );
}

function EntityTypeDisplay({
  entityType,
}: {
  entityType: WarehouseImportPreviewRow['entityType'];
}) {
  if (entityType === 'KIT') return <KitBadge />;
  return (
    <span className="font-medium text-zinc-700">
      {entityTypeLabel(entityType)}
    </span>
  );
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
      <table className="w-full min-w-[900px] border-collapse text-left text-xs">
        <thead className="border-b border-zinc-200 bg-[#faf9f6] text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
          <tr>
            <th className="px-3 py-2.5">Linha</th>
            <th className="px-3 py-2.5">Tipo</th>
            <th className="px-3 py-2.5">Código</th>
            <th className="px-3 py-2.5">Unidade</th>
            <th className="px-3 py-2.5">Nome</th>
            <th className="px-3 py-2.5">Qtd.</th>
            <th className="px-3 py-2.5">Controle / Estoque</th>
            <th className="px-3 py-2.5">Case / Item do kit</th>
            <th className="px-3 py-2.5">Status</th>
            <th className="px-3 py-2.5">Mensagens</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {rows.map((row) => (
            <tr
              key={`${row.rowNumber}-${row.sheetName ?? ''}-${row.code}-${row.itemRef ?? ''}`}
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
              <td className="px-3 py-2.5 align-top">
                <EntityTypeDisplay entityType={row.entityType} />
              </td>
              <td className="max-w-44 px-3 py-2.5 align-top break-words text-zinc-700">
                {row.code || 'Automático (sequência única)'}
              </td>
              <td className="max-w-36 px-3 py-2.5 align-top break-words text-zinc-600">
                {row.unitName || '—'}
              </td>
              <td className="max-w-56 px-3 py-2.5 align-top break-words font-semibold text-zinc-900">
                {row.name || '—'}
              </td>
              <td className="px-3 py-2.5 align-top sv-stencil text-zinc-700">
                {row.quantity}
              </td>
              <td className="max-w-44 px-3 py-2.5 align-top break-words text-zinc-600">
                {row.trackByAsset === undefined
                  ? '—'
                  : row.trackByAsset
                    ? 'Código individual'
                    : `Quantidade · estoque ${row.stockQuantity ?? 0}`}
              </td>
              <td className="max-w-48 px-3 py-2.5 align-top break-words text-zinc-600">
                {rowReferenceLabel(row)}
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
          key={`${row.rowNumber}-${row.sheetName ?? ''}-${row.code}-${row.itemRef ?? ''}`}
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
                <EntityTypeDisplay entityType={row.entityType} />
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
                {row.code || 'Automático (sequência única)'}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                Unidade
              </dt>
              <dd className="mt-0.5 break-words text-zinc-700">
                {row.unitName || '—'}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                Controle / Estoque
              </dt>
              <dd className="mt-0.5 break-words text-zinc-700">
                {row.trackByAsset === undefined
                  ? '—'
                  : row.trackByAsset
                    ? 'Código individual'
                    : `Quantidade · estoque ${row.stockQuantity ?? 0}`}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                Case / Item do kit
              </dt>
              <dd className="mt-0.5 break-words text-zinc-700">
                {rowReferenceLabel(row)}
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
  badge,
}: {
  label: string;
  value: number;
  hint: string;
  tone?: 'danger' | 'warning';
  badge?: ReactNode;
}) {
  return (
    <div
      className={cn(
        'sv-surface min-w-0 rounded-2xl p-3',
        tone === 'danger' && 'border-red-200 bg-red-50/60',
        tone === 'warning' && 'border-amber-200 bg-amber-50/60',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <p className="text-[10px] leading-4 font-semibold tracking-wider text-zinc-500 uppercase">
          {label}
        </p>
        {badge}
      </div>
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
  const canDeleteRecords = useCanDeleteRecords();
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
  const [exportingFormat, setExportingFormat] =
    useState<WarehouseImportFileFormat | null>(null);
  const [exportFeedback, setExportFeedback] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);

  const [stats, setStats] = useState<WarehouseImportStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [purgeOpen, setPurgeOpen] = useState(false);
  const [purgeStats, setPurgeStats] = useState<WarehouseImportStats | null>(
    null,
  );
  const [purgeStatsLoading, setPurgeStatsLoading] = useState(false);
  const [confirmationText, setConfirmationText] = useState('');
  const [purging, setPurging] = useState(false);
  const [purgeError, setPurgeError] = useState<string | null>(null);
  const [purgeResult, setPurgeResult] =
    useState<WarehouseImportPurgeSummary | null>(null);

  const loadStats = useCallback(async (silent = false) => {
    if (!silent) setStatsLoading(true);
    try {
      const data = await getWarehouseImportStats();
      setStats(data);
      setStatsError(null);
      return data;
    } catch (caught) {
      setStatsError(getErrorMessage(caught));
      return null;
    } finally {
      if (!silent) setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!canManage) return;
    void loadStats();
  }, [canManage, loadStats]);

  useRealtimeSubscription({
    domains: ['warehouse_inventory', 'settings'],
    debounceMs: 250,
    onEvent: () => {
      if (canManage) void loadStats(true);
    },
  });

  const busy = previewing || executing || templateDownloading !== null;
  const confirmationMatches = confirmationText.trim() === 'APAGAR TUDO';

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
      setFileError(
        `O arquivo excede o limite de ${IMPORT_FILE_SIZE_LIMIT_LABEL}.`,
      );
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

  function handleStrategyChange(event: ChangeEvent<HTMLSelectElement>) {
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

  async function handleExport(format: WarehouseImportFileFormat) {
    if (exportingFormat || !hasExportData) return;
    setExportingFormat(format);
    setExportFeedback(null);
    try {
      const blob = await fetchWarehouseExportBlob(format);
      const dateStamp = new Date().toISOString().slice(0, 10);
      triggerBlobDownload(blob, `portalone-armazem-${dateStamp}.${format}`);
      setExportFeedback({
        tone: 'success',
        message:
          format === 'xlsx'
            ? 'Exportação concluída: arquivo Excel (.xlsx) gerado com toda a base do banco.'
            : 'Exportação concluída: arquivo CSV (.csv) gerado com toda a base do banco.',
      });
    } catch (caught) {
      setExportFeedback({
        tone: 'error',
        message: getErrorMessage(caught),
      });
    } finally {
      setExportingFormat(null);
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
      setPurgeResult(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      void loadStats(true);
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

  async function openPurgeDialog() {
    if (!canDeleteRecords) return;
    setPurgeOpen(true);
    setConfirmationText('');
    setPurgeError(null);
    setPurgeStats(null);
    setPurgeStatsLoading(true);
    try {
      const freshStats = await getWarehouseImportStats();
      setPurgeStats(freshStats);
      setStats(freshStats);
      setStatsError(null);
      setStatsLoading(false);
    } catch (caught) {
      setPurgeError(getErrorMessage(caught));
    } finally {
      setPurgeStatsLoading(false);
    }
  }

  function closePurgeDialog() {
    if (purging) return;
    setPurgeOpen(false);
    setConfirmationText('');
    setPurgeError(null);
    setPurgeStats(null);
    setPurgeStatsLoading(false);
  }

  async function handleConfirmPurge() {
    if (!canDeleteRecords || !confirmationMatches || purging) return;
    setPurging(true);
    setPurgeError(null);
    try {
      const response = await purgeWarehouseDatabase(confirmationText);
      setPurgeResult(response.summary);
      setStats(EMPTY_STATS);
      setPurgeStats(EMPTY_STATS);
      setStatsError(null);
      setStatsLoading(false);
      setSelectedFile(null);
      setPreview(null);
      setResult(null);
      setError(null);
      setFileError(null);
      setIgnoreInvalidRows(false);
      setRowFilter('all');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setPurgeOpen(false);
      setConfirmationText('');
      setPurgeStats(null);
    } catch (caught) {
      setPurgeError(getErrorMessage(caught));
    } finally {
      setPurging(false);
    }
  }

  const filteredRows = preview ? filterRowsBy(preview.rows, rowFilter) : [];
  const hasActionableRows = preview ? preview.rows.some(isRowReady) : false;
  const confirmDisabled =
    !selectedFile ||
    !preview ||
    previewing ||
    executing ||
    !hasActionableRows ||
    (preview.summary.errorCount > 0 && !ignoreInvalidRows);
  const hasErrors = (preview?.summary.errorCount ?? 0) > 0;
  const displayedError = fileError ?? error;
  const modalStats = purgeStats;
  const hasExportData = Boolean(
    stats &&
      (stats.casesCount > 0 ||
        stats.equipmentUnitsCount > 0 ||
        stats.kitsCount > 0),
  );
  const exportDisabled = exportingFormat !== null || !hasExportData;
  const exportStatsLabel =
    statsLoading && !stats
      ? 'Carregando contagens do banco...'
      : stats
        ? `${stats.casesCount} Cases · ${stats.equipmentModelsCount} Modelos (${stats.equipmentUnitsCount} unidades) · ${stats.kitsCount} Kits de equipamentos`
        : (statsError ?? 'Contagens indisponíveis.');

  const exportCard = (
    <section
      className="sv-surface sv-spotlight-cone min-w-0 space-y-4 rounded-3xl p-4 sm:p-5"
      data-warehouse-export-card="true"
    >
      <div className="flex min-w-0 flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-amber-200/80 bg-amber-50 text-amber-700">
            <FileSpreadsheet className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="sv-eyebrow">EXPORTAÇÃO DO BANCO DE DADOS</p>
            <h4 className="mt-1 text-base font-bold tracking-tight text-zinc-950">
              Exportar lista completa de Equipamentos, Cases e Kits de
              equipamentos
            </h4>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-zinc-600 sm:text-sm">
              Baixe toda a base atual do banco com códigos numéricos (00001…),
              vínculos de Cases e itens de Kits de equipamentos no mesmo padrão
              oficial: 3 abas no .xlsx ou coluna Tipo no .csv, pronto para
              backup, edição e reimportação.
            </p>
          </div>
        </div>
        <div className="flex min-w-0 shrink-0 flex-col gap-2 sm:flex-row xl:flex-col 2xl:flex-row">
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleExport('xlsx')}
            disabled={exportDisabled}
            className="w-full border-amber-200/90 bg-white/85 sm:w-auto"
            data-warehouse-export-format="xlsx"
          >
            {exportingFormat === 'xlsx' ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            {exportingFormat === 'xlsx'
              ? 'Exportando...'
              : 'Exportar banco (.xlsx)'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleExport('csv')}
            disabled={exportDisabled}
            className="w-full border-amber-200/90 bg-white/85 sm:w-auto"
            data-warehouse-export-format="csv"
          >
            {exportingFormat === 'csv' ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            {exportingFormat === 'csv'
              ? 'Exportando...'
              : 'Exportar banco (.csv)'}
          </Button>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-2.5 border-t border-zinc-200/80 pt-3 sm:flex-row sm:items-center sm:justify-between">
        <p
          className="sv-stencil inline-flex w-fit max-w-full items-center rounded-full border border-zinc-200/80 bg-[#faf9f6] px-3 py-1.5 text-[11px] leading-4 font-semibold break-words text-zinc-700"
          data-warehouse-export-stats="true"
        >
          {exportStatsLabel}
        </p>
        {!statsLoading && stats && !hasExportData ? (
          <p
            className="text-xs font-medium text-zinc-500"
            data-warehouse-export-empty="true"
          >
            Nenhum registro cadastrado no banco para exportar
          </p>
        ) : null}
      </div>

      {exportFeedback ? (
        <div
          role={exportFeedback.tone === 'error' ? 'alert' : 'status'}
          data-warehouse-export-feedback={exportFeedback.tone}
          className={cn(
            'flex items-start gap-2 rounded-2xl border px-3 py-2.5 text-xs leading-5',
            exportFeedback.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50/80 text-emerald-800'
              : 'border-red-200 bg-red-50/80 text-red-700',
          )}
        >
          {exportFeedback.tone === 'success' ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          )}
          <span className="min-w-0 break-words">{exportFeedback.message}</span>
        </div>
      ) : null}
    </section>
  );

  return (
    <div className="min-w-0 space-y-4" data-import-module="warehouse">
      {purgeResult ? (
        <section
          className="sv-surface min-w-0 rounded-3xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5"
          data-import-purge-success="true"
          role="status"
        >
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-emerald-200 bg-white text-emerald-700">
              <CheckCircle2 className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="sv-eyebrow text-emerald-800">LIMPEZA CONCLUÍDA</p>
              <h4 className="mt-1 text-sm font-bold tracking-tight text-emerald-950 sm:text-base">
                Banco de equipamentos, cases e kits apagado
              </h4>
              <p className="mt-1 break-words text-xs leading-5 text-emerald-900/85 sm:text-sm">
                {purgeResult.casesDeleted} Case(s),{' '}
                {purgeResult.equipmentModelsDeleted} modelo(s) e{' '}
                {purgeResult.equipmentUnitsDeleted} unidade(s) de equipamento,{' '}
                {purgeResult.kitsDeleted} Kit(s) de equipamentos,{' '}
                {purgeResult.kitItemsDeleted} item(ns) de kit e{' '}
                {purgeResult.linkedEventItemsDeleted} item(ns) de eventos foram
                apagados. Leads, Eventos, Pessoas, Locais, Usuários e
                Configurações foram preservados.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Fechar confirmação da limpeza"
              onClick={() => setPurgeResult(null)}
            >
              <X className="size-4" />
            </Button>
          </div>
        </section>
      ) : null}

      {result ? (
        <>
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
                <div className="flex flex-wrap items-center gap-2">
                  <p className="sv-eyebrow">IMPORTAÇÃO CONCLUÍDA</p>
                  <KitBadge compact />
                </div>
                <h4 className="mt-1 text-base font-bold tracking-tight text-zinc-950">
                  Equipamentos, Cases e Kits de equipamentos importados com
                  sucesso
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

          <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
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
              label="Kits de equipamentos"
              value={result.summary.kitsCreated}
              hint={`${result.summary.kitsUpdated} atualizado(s) · ${result.summary.kitsSkipped} ignorado(s) · ${result.summary.kitItemsCreated} item(ns)`}
              badge={<KitBadge compact />}
            />
            <SummaryCard
              label="Vínculos criados"
              value={result.summary.linksCreated}
              hint="Vínculos de equipamentos a Cases"
            />
            <SummaryCard
              label="Ignorados"
              value={
                result.summary.casesSkipped +
                result.summary.equipmentSkipped +
                result.summary.kitsSkipped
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
        {exportCard}
        </>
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
                  Planilha modelo para importar Equipamentos, Cases e Kits de
                  equipamentos
                </h4>
                <p className="mt-1 max-w-3xl text-xs leading-5 text-zinc-600 sm:text-sm">
                  Use Excel (.xlsx) com uma aba e a coluna Tipo (CASE,
                  EQUIPAMENTO ou KIT), ou três abas Cases, Equipamentos e Kits
                  de equipamentos, ou CSV com separador ponto e vírgula ou
                  vírgula. Códigos são somente numéricos (ex.:{' '}
                  <strong>00001</strong> ou <strong>1</strong>); em branco, são
                  gerados automaticamente pela sequência única do Armazém. Na
                  coluna <strong>Unidade</strong>, informe o nome da unidade de
                  armazém quando o cadastro pertencer a uma unidade específica.
                  Em <strong>Controle por Código Individual</strong>, use{' '}
                  <strong>SIM</strong> para unidades com código próprio ou{' '}
                  <strong>NÃO</strong> para modelos controlados por quantidade,
                  preenchendo <strong>Quantidade em Estoque</strong> nesse caso.
                  Equipamentos individuais podem ser vinculados a um Case
                  existente pela coluna <strong>Código do Case</strong>. Colunas
                  legadas não reconhecidas são aceitas e ignoradas. Cada linha
                  KIT adiciona um item ao kit pelo Nome repetido. Tamanho
                  máximo de {IMPORT_FILE_SIZE_LIMIT_LABEL}.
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

          {exportCard}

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
                  Aceita .xlsx ou .csv até {IMPORT_FILE_SIZE_LIMIT_LABEL}. Clique
                  em qualquer lugar desta área para abrir o seletor do
                  computador.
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
              className="hidden"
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

              <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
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
                  label="Kits de equipamentos"
                  value={preview.summary.kitsToCreate}
                  hint={`${preview.summary.kitsToUpdate} atualizar · ${preview.summary.kitsToSkip} ignorar · ${preview.summary.kitItemsToCreate} item(ns)`}
                  badge={<KitBadge compact />}
                />
                <SummaryCard
                  label="Vínculos em cases"
                  value={preview.summary.linksToCreate}
                  hint="Vínculos de equipamentos a Cases"
                />
                <SummaryCard
                  label="Ignorados"
                  value={
                    preview.summary.casesToSkip +
                    preview.summary.equipmentToSkip +
                    preview.summary.kitsToSkip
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
                      : 'A confirmação grava os registros em uma transação e atualiza o Armazém e a Logística.'}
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

      {canDeleteRecords ? (
        <section
          className="min-w-0 space-y-3 rounded-3xl border border-red-200 bg-red-50/45 p-4 shadow-[0_12px_30px_-24px_rgba(185,28,28,0.45)] sm:p-5"
          data-import-danger-zone="true"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-red-200 bg-white text-red-600 shadow-xs">
                <ShieldAlert className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="sv-eyebrow text-red-700">ZONA DE PERIGO</p>
                <h4 className="mt-1 text-base font-bold tracking-tight text-red-950">
                  Zona de perigo — Limpeza total do Armazém
                </h4>
                <p className="mt-1 max-w-2xl text-xs leading-5 text-red-800/85 sm:text-sm">
                  Remove permanentemente todos os Cases, Equipamentos, Kits de
                  equipamentos, vínculos, históricos e dados logísticos de
                  equipamentos. Leads, Eventos, Pessoas, Locais, Usuários e
                  Configurações não são apagados.
                </p>
                <p
                  className="sv-stencil mt-2 text-xs font-semibold text-red-900"
                  data-import-stats-summary="true"
                >
                  {statsLoading && !stats
                    ? 'Carregando estatísticas...'
                    : stats
                      ? `${stats.casesCount} Cases · ${stats.equipmentModelsCount} Equipamentos (${stats.equipmentUnitsCount} unidades) · ${stats.kitsCount} Kits de equipamentos`
                      : (statsError ?? 'Estatísticas indisponíveis.')}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="lg"
              onClick={() => void openPurgeDialog()}
              data-import-purge-open="true"
              className="w-full shrink-0 bg-red-600 text-white shadow-xs hover:bg-red-700 lg:w-auto"
            >
              <Trash2 className="size-4" />
              Apagar banco de equipamentos, cases e kits
            </Button>
          </div>
        </section>
      ) : null}

      <Dialog
        open={purgeOpen}
        onOpenChange={(nextOpen) => {
          if (purging) return;
          if (nextOpen) setPurgeOpen(true);
          else closePurgeDialog();
        }}
      >
        <DialogContent
          className="max-w-xl"
          data-import-purge-dialog="true"
          showCloseButton={!purging}
        >
          <DialogHeader>
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-red-200 bg-red-50 text-red-600 shadow-xs">
                <ShieldAlert className="size-5" />
              </span>
              <div className="min-w-0">
                <DialogTitle>
                  Zona de perigo — Limpeza total do Armazém
                </DialogTitle>
                <DialogDescription>
                  Confirme a exclusão permanente de Equipamentos, Cases e Kits
                  de equipamentos.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <DialogBody className="space-y-4">
            <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:grid-cols-4">
              {purgeStatsLoading && !modalStats ? (
                <div className="col-span-2 flex items-center gap-2 rounded-2xl border border-zinc-200 bg-[#faf9f6] p-3 text-xs text-zinc-500 sm:col-span-4">
                  <Loader2 className="size-4 animate-spin text-red-600" />
                  Carregando contagens atualizadas do banco...
                </div>
              ) : modalStats ? (
                <>
                  <div className="rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
                    <p className="text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                      Cases
                    </p>
                    <p className="sv-stencil mt-1 text-lg font-bold text-zinc-950">
                      {modalStats.casesCount}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
                    <p className="text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                      Modelos
                    </p>
                    <p className="sv-stencil mt-1 text-lg font-bold text-zinc-950">
                      {modalStats.equipmentModelsCount}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
                    <p className="text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                      Unidades
                    </p>
                    <p className="sv-stencil mt-1 text-lg font-bold text-zinc-950">
                      {modalStats.equipmentUnitsCount}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
                    <p className="text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                      Kits de equipamentos
                    </p>
                    <p className="sv-stencil mt-1 text-lg font-bold text-zinc-950">
                      {modalStats.kitsCount}
                    </p>
                  </div>
                </>
              ) : null}
            </div>

            {modalStats && modalStats.linkedEventItemsCount > 0 ? (
              <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs leading-5 text-amber-900">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" />
                <p>
                  Existem{' '}
                  <strong>{modalStats.linkedEventItemsCount}</strong>{' '}
                  demanda(s), alocação(ões) ou item(ns) em listas de
                  equipamentos de eventos vinculados que também serão limpos.
                  Os eventos permanecerão cadastrados.
                </p>
              </div>
            ) : null}

            <div className="rounded-2xl border border-red-200 bg-red-50/75 p-3.5 text-xs leading-5 text-red-900 sm:text-sm">
              <p className="font-semibold">
                Esta ação é irreversível e não pode ser desfeita.
              </p>
              <p className="mt-1">
                Leads, Eventos, Pessoas, Locais, Usuários e Configurações{' '}
                <strong>NÃO serão apagados</strong>.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="warehouse-purge-confirmation" className="block">
                Digite{' '}
                <span className="sv-stencil rounded-md bg-red-100 px-1.5 py-0.5 text-xs font-bold text-red-800">
                  APAGAR TUDO
                </span>{' '}
                para liberar a exclusão
              </Label>
              <Input
                id="warehouse-purge-confirmation"
                data-import-purge-input="true"
                value={confirmationText}
                onChange={(event) => setConfirmationText(event.target.value)}
                placeholder="APAGAR TUDO"
                autoComplete="off"
                disabled={purging}
                className="border-red-200 focus-visible:border-red-400 focus-visible:ring-red-500/20"
              />
            </div>

            {purgeError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span className="min-w-0 break-words">{purgeError}</span>
              </div>
            ) : null}
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={closePurgeDialog}
              disabled={purging}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              data-import-purge-confirm="true"
              onClick={() => void handleConfirmPurge()}
              disabled={!confirmationMatches || purging}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {purging ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trash2 className="size-4" />
              )}
              {purging ? 'Apagando...' : 'Confirmar exclusão total'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
