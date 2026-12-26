import { useCallback, useEffect, useState } from 'react';
import type {
  ContractListItem,
  ContractStatusFilter,
  CrmOptionsResponse,
} from '@portalone/shared';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  FileSignature,
  FileText,
  Filter,
  Loader2,
  RefreshCw,
  Trash2,
  UserRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { useCanDeleteRecords } from '@/auth/use-permission';
import { PageHeader } from '@/components/page-header';
import {
  CONTRACT_LIFECYCLE_LABELS,
  ContractLifecycleBadge,
  versionLabel,
} from '@/components/contracts/contract-status-badge';
import { PendingContractLeads } from '@/components/contracts/pending-contract-leads';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { Input } from '@/components/ui/input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Select } from '@/components/ui/select';
import { StudioEmptyState } from '@/components/ui/studio-primitives';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import {
  deleteContract,
  fetchContractVersionPdfBlob,
  getCrmOptions,
  listContracts,
} from '@/lib/resources';
import {
  formatCurrencyCents,
  formatDateTime,
  getErrorMessage,
} from '@/lib/format';

const PAGE_SIZE = 20;

const STATUS_FILTER_OPTIONS: Array<{
  value: ContractStatusFilter;
  label: string;
}> = [
  { value: 'RASCUNHO', label: CONTRACT_LIFECYCLE_LABELS.RASCUNHO },
  {
    value: 'AGUARDANDO_APROVACAO',
    label: CONTRACT_LIFECYCLE_LABELS.AGUARDANDO_APROVACAO,
  },
  {
    value: 'APROVADO_AGUARDANDO_ASSINATURA',
    label: CONTRACT_LIFECYCLE_LABELS.APROVADO_AGUARDANDO_ASSINATURA,
  },
  {
    value: 'ASSINADO_A_EXECUTAR',
    label: CONTRACT_LIFECYCLE_LABELS.ASSINADO_A_EXECUTAR,
  },
  {
    value: 'CONCLUIDO_EVENTO_REALIZADO',
    label: CONTRACT_LIFECYCLE_LABELS.CONCLUIDO_EVENTO_REALIZADO,
  },
];

const PERSON_TYPE_OPTIONS: Array<{
  value: 'ALL' | 'PF' | 'PJ';
  label: string;
}> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'PF', label: 'PF' },
  { value: 'PJ', label: 'PJ' },
];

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

export function ContractsPage({ embedded = false }: { embedded?: boolean }) {
  const { hasPermission } = useAuth();
  const canDeleteRecords = useCanDeleteRecords();
  const [contractToDelete, setContractToDelete] =
    useState<ContractListItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [contracts, setContracts] = useState<ContractListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [status, setStatus] = useState<ContractStatusFilter | ''>('');
  const [personType, setPersonType] = useState<'ALL' | 'PF' | 'PJ'>('ALL');
  const [producerId, setProducerId] = useState('');
  const [options, setOptions] = useState<CrmOptionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await listContracts({
        q: debouncedSearch.trim() || undefined,
        status: status || undefined,
        personType: personType === 'ALL' ? undefined : personType,
        producerId: producerId || undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      setContracts(result.contracts);
      setTotal(result.total);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, status, personType, producerId, page]);

  useEffect(() => {
    const canLoadOptions = [
      'contracts:read',
      'contracts:manage',
      'contracts:view_all',
    ].some((permission) => hasPermission(permission));

    if (!canLoadOptions) return;

    void getCrmOptions()
      .then(setOptions)
      .catch(() => undefined);
  }, [hasPermission]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, personType, producerId]);

  async function handleDownload(contract: ContractListItem) {
    const versionId = contract.currentVersionId ?? contract.latestVersionId;
    if (!versionId) return;

    setBusyId(contract.id);

    try {
      const blob = await fetchContractVersionPdfBlob(contract.id, versionId, true);
      const number =
        contract.currentVersionNumber ?? contract.latestVersionNumber ?? 1;
      downloadBlob(
        blob,
        `${contract.contractNumber}-v${String(number).padStart(2, '0')}.pdf`,
      );
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyId(null);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      {!embedded ? (
        <PageHeader
          eyebrow="GESTÃO CONTRATUAL"
          title="Contratos"
          description="Contratos versionados por lead, com status do contrato atual e rascunhos em andamento."
        />
      ) : null}

      <PendingContractLeads />

      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}

      {error ? (
        <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-red-200 bg-white/70"
            onClick={() => void load()}
          >
            <RefreshCw className="size-4" />
            Tentar novamente
          </Button>
        </div>
      ) : null}

      <section className="sv-glass-bar rounded-3xl p-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-12">
          <div className="min-w-0 space-y-1.5 sm:col-span-2 xl:col-span-5">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Busca
            </p>
            <div className="relative">
              <Filter className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por código (ex.: L00001 ou 1), número, evento ou cliente..."
                className="pl-10"
                aria-label="Buscar contratos"
              />
            </div>
          </div>

          <div className="min-w-0 space-y-1.5 xl:col-span-3">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Status
            </p>
            <Select
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as ContractStatusFilter | '')
              }
              aria-label="Filtrar por status"
            >
              <option value="">Todos os status</option>
              {STATUS_FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="min-w-0 space-y-1.5 xl:col-span-2">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Tipo de cliente
            </p>
            <Select
              value={personType}
              onChange={(event) =>
                setPersonType(event.target.value as 'ALL' | 'PF' | 'PJ')
              }
              aria-label="Filtrar por tipo de cliente"
            >
              {PERSON_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="min-w-0 space-y-1.5 xl:col-span-2">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Produtor
            </p>
            <SearchableSelect
              value={producerId || null}
              onChange={(value) => setProducerId(value ?? '')}
              placeholder="Todos os produtores"
              searchPlaceholder="Buscar produtor..."
              allowClear
              options={(options?.owners ?? []).map((owner) => ({
                value: owner.id,
                label: owner.name,
              }))}
              aria-label="Filtrar por produtor"
            />
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <span className="sv-stencil font-semibold">
          {total} contrato{total === 1 ? '' : 's'} encontrado{total === 1 ? '' : 's'}
        </span>
        {loading ? <Loader2 className="size-4 animate-spin text-amber-600" /> : null}
      </div>

      {loading && contracts.length === 0 ? (
        <div className="sv-surface flex min-h-48 items-center justify-center gap-2 rounded-3xl text-sm text-zinc-500">
          <Loader2 className="size-4 animate-spin text-amber-600" />
          Carregando contratos...
        </div>
      ) : contracts.length === 0 ? (
        <StudioEmptyState
          icon={<FileSignature className="size-5" />}
          title="Nenhum contrato encontrado"
          description="Contratos são criados a partir de um lead ganho na fila do Adm/Financeiro."
          action={
            <Button asChild variant="outline" size="sm">
              <Link to="/crm">Abrir CRM</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2 lg:hidden">
            {contracts.map((contract) => (
              <article
                key={contract.id}
                className="sv-surface sv-surface-interactive min-w-0 rounded-3xl p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-950">
                      {contract.contractNumber}
                    </span>
                    <p className="mt-1.5 line-clamp-2 text-sm font-bold text-zinc-900">
                      {contract.eventName}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500">
                      <Badge
                        variant="outline"
                        className="shrink-0 font-mono text-[10px] tracking-tight"
                      >
                        {contract.leadCode}
                      </Badge>
                      <span className="line-clamp-1">
                        {contract.clientName ?? 'Cliente não vinculado'}
                      </span>
                    </p>
                  </div>
                  <ContractLifecycleBadge status={contract.lifecycleStatus} />
                </div>

                <div className="mt-3 flex flex-wrap gap-1">
                  <Badge variant="outline">{contract.partyType}</Badge>
                  {contract.currentVersionNumber ? (
                    <Badge variant="success">
                      {versionLabel(contract.currentVersionNumber)} atual
                    </Badge>
                  ) : null}
                  {contract.hasOpenDraft ? (
                    <Badge variant="warning">Rascunho em andamento</Badge>
                  ) : null}
                  <Badge variant="muted">
                    {contract.totalVersions} versão{contract.totalVersions === 1 ? '' : 's'}
                  </Badge>
                </div>

                <div className="mt-3 space-y-1 text-[11px] text-zinc-500">
                  <p className="sv-stencil text-sm font-bold text-zinc-900">
                    {formatCurrencyCents(contract.valueCents)}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <UserRound className="size-3 text-amber-600" />
                    {contract.owner.name}
                  </p>
                  <p>Atualizado em {formatDateTime(contract.updatedAt)}</p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-zinc-100 pt-3">
                  <Button asChild size="sm">
                    <Link to={`/contratos/${contract.id}`}>
                      <FileText className="size-4" />
                      Abrir
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={
                      busyId === contract.id ||
                      (!contract.currentVersionId && !contract.latestVersionId)
                    }
                    onClick={() => void handleDownload(contract)}
                  >
                    {busyId === contract.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Download className="size-4" />
                    )}
                    Baixar PDF
                  </Button>
                  {canDeleteRecords ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      data-delete-record-button="true"
                      className="ml-auto text-muted-foreground hover:bg-red-50 hover:text-red-600"
                      aria-label={`Excluir contrato ${contract.contractNumber}`}
                      title="Excluir contrato"
                      onClick={() => setContractToDelete(contract)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>

          <div className="sv-table-surface hidden lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-56 pl-4">Contrato</TableHead>
                  <TableHead className="min-w-48">Evento / Cliente</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Versões</TableHead>
                  <TableHead>Valor</TableHead>
                  <TableHead className="min-w-40">Produtor</TableHead>
                  <TableHead className="pr-4 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contracts.map((contract) => (
                  <TableRow key={contract.id}>
                    <TableCell className="pl-4 align-top">
                      <p className="font-mono text-xs font-semibold text-muted-foreground">
                        {contract.contractNumber}
                      </p>
                      <p className="mt-1 font-semibold">{contract.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Atualizado em {formatDateTime(contract.updatedAt)}
                      </p>
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className="shrink-0 font-mono text-[10px] tracking-tight"
                        >
                          {contract.leadCode}
                        </Badge>
                        <p className="font-medium">{contract.eventName}</p>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {contract.clientName ?? 'Cliente não vinculado'}
                      </p>
                      <Badge variant="outline" className="mt-1">
                        {contract.partyType}
                      </Badge>
                    </TableCell>
                    <TableCell className="align-top">
                      <ContractLifecycleBadge status={contract.lifecycleStatus} />
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-wrap gap-1">
                        {contract.currentVersionNumber ? (
                          <Badge variant="success">
                            {versionLabel(contract.currentVersionNumber)} atual
                          </Badge>
                        ) : null}
                        {contract.hasOpenDraft ? (
                          <Badge variant="warning">Rascunho</Badge>
                        ) : null}
                        <Badge variant="muted">{contract.totalVersions}</Badge>
                      </div>
                    </TableCell>
                    <TableCell className="align-top font-medium">
                      {formatCurrencyCents(contract.valueCents)}
                    </TableCell>
                    <TableCell className="align-top text-xs text-muted-foreground">
                      {contract.owner.name}
                    </TableCell>
                    <TableCell className="pr-4 text-right align-top">
                      <div className="flex justify-end gap-1">
                        <Button
                          asChild
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Abrir contrato ${contract.contractNumber}`}
                        >
                          <Link to={`/contratos/${contract.id}`}>
                            <FileText className="size-4" />
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Baixar PDF do contrato ${contract.contractNumber}`}
                          disabled={
                            busyId === contract.id ||
                            (!contract.currentVersionId && !contract.latestVersionId)
                          }
                          onClick={() => void handleDownload(contract)}
                        >
                          {busyId === contract.id ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Download className="size-4" />
                          )}
                        </Button>
                        {canDeleteRecords ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            data-delete-record-button="true"
                            aria-label={`Excluir contrato ${contract.contractNumber}`}
                            title="Excluir contrato"
                            className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
                            onClick={() => setContractToDelete(contract)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            Página {page} de {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1 || loading}
            >
              <ArrowLeft className="size-4" />
              Anterior
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              disabled={page >= totalPages || loading}
            >
              Próxima
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </div>
      ) : null}
      <ConfirmDeleteDialog
        open={Boolean(contractToDelete)}
        onOpenChange={(open) => {
          if (!open) setContractToDelete(null);
        }}
        entityLabel="contrato"
        itemName={contractToDelete?.title ?? ''}
        itemCode={contractToDelete?.contractNumber}
        itemDetails={contractToDelete?.eventName}
        onConfirm={async () => {
          if (!contractToDelete) return;
          await deleteContract(contractToDelete.id);
          setNotice(`Contrato ${contractToDelete.contractNumber} excluído.`);
          await load();
        }}
      />
    </div>
  );
}
