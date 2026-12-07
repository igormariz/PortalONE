import { useCallback, useEffect, useState } from 'react';
import type {
  ContractListItem,
  ContractListQuery,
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
  UserRound,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { PageHeader } from '@/components/page-header';
import { ContractTemplatesPage } from '@/pages/contract-templates-page';
import {
  ContractStatusBadge,
  versionLabel,
} from '@/components/contracts/contract-status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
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

export function ContractsPage() {
  const { hasPermission } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const canAccessContracts = [
    'contracts:read',
    'contracts:manage',
    'contracts:view_all',
  ].some((permission) => hasPermission(permission));
  const canAccessTemplates = [
    'contracts:read',
    'contracts:manage',
    'settings:read',
    'settings:manage',
  ].some((permission) => hasPermission(permission));
  const tabs = [
    ...(canAccessContracts
      ? [{ id: 'contratos' as const, label: 'Contratos' }]
      : []),
    ...(canAccessTemplates
      ? [{ id: 'modelos' as const, label: 'Modelos de contrato' }]
      : []),
  ];
  const defaultTab: 'contratos' | 'modelos' = canAccessContracts
    ? 'contratos'
    : 'modelos';
  const requestedTab = searchParams.get('tab');
  const activeTab =
    requestedTab === 'modelos' && canAccessTemplates
      ? 'modelos'
      : requestedTab === 'contratos' && canAccessContracts
        ? 'contratos'
        : defaultTab;

  const [contracts, setContracts] = useState<ContractListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [status, setStatus] = useState<ContractListQuery['status']>('ALL');
  const [partyType, setPartyType] =
    useState<ContractListQuery['partyType']>('ALL');
  const [ownerUserId, setOwnerUserId] = useState('');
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
        status,
        partyType,
        ownerUserId: ownerUserId || undefined,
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
  }, [debouncedSearch, status, partyType, ownerUserId, page]);

  useEffect(() => {
    if (!canAccessContracts) return;

    void getCrmOptions()
      .then(setOptions)
      .catch(() => undefined);
  }, [canAccessContracts]);

  useEffect(() => {
    if (activeTab !== 'contratos' || !canAccessContracts) return;
    void load();
  }, [activeTab, canAccessContracts, load]);

  useEffect(() => {
    if (activeTab !== 'contratos') return;
    setPage(1);
  }, [debouncedSearch, status, partyType, ownerUserId, activeTab]);

  useEffect(() => {
    if (requestedTab !== activeTab) {
      setSearchParams({ tab: activeTab }, { replace: true });
    }
  }, [activeTab, requestedTab, setSearchParams]);

  function switchTab(tab: 'contratos' | 'modelos') {
    setSearchParams({ tab }, { replace: true });
  }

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
      <PageHeader
        title={activeTab === 'modelos' ? 'Modelos de contrato' : 'Contratos'}
        description={
          activeTab === 'modelos'
            ? 'Biblioteca de modelos públicos e privados, com classificação por parte, linha e tipo de evento.'
            : 'Contratos versionados por lead, com status do contrato atual e rascunhos em andamento.'
        }
      />

      {tabs.length > 1 ? (
        <div
          role="tablist"
          aria-label="Seções de contratos e modelos"
          className="flex w-full gap-1 rounded-xl border border-border/70 bg-card p-1 sm:w-fit"
        >
          {tabs.map((tab) => {
            const selected = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => switchTab(tab.id)}
                className={
                  selected
                    ? 'min-h-11 flex-1 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm sm:flex-none'
                    : 'min-h-11 flex-1 rounded-lg px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:flex-none'
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {activeTab === 'modelos' ? (
        <ContractTemplatesPage embedded />
      ) : (
        <>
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

      <Card className="gap-0 p-3">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="relative xl:col-span-2">
            <Filter className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por número, evento ou cliente..."
              className="pl-9"
              aria-label="Buscar contratos"
            />
          </div>
          <Select
            value={status}
            onChange={(event) =>
              setStatus(event.target.value as ContractListQuery['status'])
            }
            aria-label="Filtrar por status"
          >
            <option value="ALL">Todos os status</option>
            <option value="DRAFT">Rascunho</option>
            <option value="ACTIVE">Ativo</option>
            <option value="SIGNED">Assinado</option>
            <option value="CANCELED">Cancelado</option>
          </Select>
          <Select
            value={partyType}
            onChange={(event) =>
              setPartyType(event.target.value as ContractListQuery['partyType'])
            }
            aria-label="Filtrar por tipo de parte"
          >
            <option value="ALL">Ambos (PF e PJ)</option>
            <option value="PF">Pessoa Física (PF)</option>
            <option value="PJ">Pessoa Jurídica (PJ)</option>
          </Select>
          <Select
            value={ownerUserId}
            onChange={(event) => setOwnerUserId(event.target.value)}
            aria-label="Filtrar por produtor"
          >
            <option value="">Todos os produtores</option>
            {options?.owners.map((owner) => (
              <option key={owner.id} value={owner.id}>
                {owner.name}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {total} contrato{total === 1 ? '' : 's'} encontrado{total === 1 ? '' : 's'}
        </span>
        {loading ? <Loader2 className="size-4 animate-spin" /> : null}
      </div>

      {loading && contracts.length === 0 ? (
        <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Carregando contratos...
        </div>
      ) : contracts.length === 0 ? (
        <Card className="items-center justify-center py-12 text-center">
          <FileSignature className="size-9 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">Nenhum contrato encontrado</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Contratos são criados a partir de um lead apto no CRM.
          </p>
          <Button asChild variant="outline" size="sm" className="mt-4">
            <Link to="/crm">Abrir CRM</Link>
          </Button>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2 lg:hidden">
            {contracts.map((contract) => (
              <article
                key={contract.id}
                className="min-w-0 rounded-xl border border-border/70 bg-card p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold tracking-tight text-muted-foreground">
                      {contract.contractNumber}
                    </p>
                    <p className="mt-1 line-clamp-2 text-sm font-semibold">
                      {contract.eventName}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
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
                  <ContractStatusBadge status={contract.status} />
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

                <div className="mt-3 space-y-1 text-[11px] text-muted-foreground">
                  <p className="text-sm font-semibold text-foreground">
                    {formatCurrencyCents(contract.valueCents)}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <UserRound className="size-3" />
                    {contract.owner.name}
                  </p>
                  <p>Atualizado em {formatDateTime(contract.updatedAt)}</p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-border/60 pt-3">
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
                </div>
              </article>
            ))}
          </div>

          <div className="hidden overflow-x-auto rounded-xl border border-border/70 bg-card lg:block">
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
                      <ContractStatusBadge status={contract.status} />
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
        </>
      )}
    </div>
  );
}
