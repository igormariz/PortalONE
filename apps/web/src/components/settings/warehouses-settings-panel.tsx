import { useCallback, useEffect, useState } from 'react';
import {
  COMPANY_UNIT_TYPE_LABELS,
  type WarehouseLocation,
} from '@portalone/shared';
import {
  Archive,
  Building2,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { useCanDeleteRecords } from '@/auth/use-permission';
import { SettingsDomainShell } from '@/components/settings/settings-domain-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { Input } from '@/components/ui/input';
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
import { getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  deleteCompanyUnit,
  listCompanyUnits,
  setCompanyUnitActive,
} from '@/lib/resources';
import { CompanyUnitUsersDialog } from './company-unit-users-dialog';
import { WarehouseFormModal } from './warehouse-form-modal';

type StatusFilter = 'all' | 'true' | 'false';

const WAREHOUSE_SUBTABS = [
  { id: 'warehouses', label: 'Unidades, Matriz e Filiais' },
];

function ContactChips({ contacts }: { contacts: WarehouseLocation['contacts'] }) {
  if (contacts.length === 0) {
    return <span className="text-xs text-muted-foreground">Sem contatos</span>;
  }

  const visible = contacts.slice(0, 2);
  const remaining = contacts.length - visible.length;

  return (
    <div className="flex flex-wrap items-center gap-1">
      {visible.map((contact) => (
        <Badge
          key={contact.id}
          variant="outline"
          className="max-w-40 truncate"
          title={`${contact.name} · ${contact.email}`}
        >
          {contact.name}
        </Badge>
      ))}
      {remaining > 0 ? (
        <Badge variant="muted" title={contacts.map((contact) => contact.name).join(', ')}>
          +{remaining}
        </Badge>
      ) : null}
    </div>
  );
}

export function WarehousesSettingsPanel({ canManage }: { canManage: boolean }) {
  const canDeleteRecords = useCanDeleteRecords();
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [warehouses, setWarehouses] = useState<WarehouseLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<WarehouseLocation | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [warehouseToDelete, setWarehouseToDelete] =
    useState<WarehouseLocation | null>(null);
  const [permissionsUnit, setPermissionsUnit] =
    useState<WarehouseLocation | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await listCompanyUnits({
          q: debouncedQ.trim() || undefined,
          isActive: status,
          limit: 100,
        });
        setWarehouses(data);
      } catch (caught) {
        if (!silent) setError(getErrorMessage(caught));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [debouncedQ, status],
  );

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  useRealtimeSubscription({
    domains: ['settings', 'users', 'warehouse'],
    onEvent: () => {
      void load(true);
    },
  });

  function openCreate() {
    setEditing(null);
    setModalOpen(true);
  }

  function openEdit(warehouse: WarehouseLocation) {
    setEditing(warehouse);
    setModalOpen(true);
  }

  function handleSaved(message: string) {
    setNotice(message);
    setError(null);
    setRefreshToken((current) => current + 1);
  }

  async function handleToggle(warehouse: WarehouseLocation) {
    setTogglingId(warehouse.id);
    setError(null);
    try {
      await setCompanyUnitActive(warehouse.id, !warehouse.isActive);
      setNotice(
        warehouse.isActive
          ? `Unidade ${warehouse.name} inativada.`
          : `Unidade ${warehouse.name} ativada.`,
      );
      setRefreshToken((current) => current + 1);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <SettingsDomainShell
      domainId="warehouse"
      icon={Building2}
      title="Unidades, Matriz e Filiais"
      description="Cadastre a matriz, filiais e unidades da empresa e defina quais operam como armazém e quais usuários podem acessá-las."
      tabs={WAREHOUSE_SUBTABS}
      activeTab="warehouses"
      onTabChange={() => undefined}
      sectionTitle="Unidades, Matriz e Filiais"
      sectionDescription="Gerencie tipo da unidade, CNPJ, endereço, central de custos, armazém e permissões por local."
      action={
        canManage ? (
          <Button type="button" onClick={openCreate} size="sm">
            <Plus className="size-4" />
            Nova unidade
          </Button>
        ) : null
      }
    >
      <div className="min-w-0 space-y-4">
        <div className="sv-glass-bar flex flex-col gap-3 rounded-2xl p-3.5 sm:flex-row sm:items-end sm:justify-between">
          <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,1fr)_200px]">
            <div className="relative min-w-0">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
              <Input
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder="Buscar por nome, CNPJ, cidade, bairro ou contato..."
                className="pl-9"
                aria-label="Buscar unidades"
              />
            </div>
            <Select
              value={status}
              onChange={(event) => setStatus(event.target.value as StatusFilter)}
              aria-label="Filtrar unidades por status"
            >
              <option value="all">Todos os status</option>
              <option value="true">Ativas</option>
              <option value="false">Inativas</option>
            </Select>
          </div>
        </div>

        {error ? (
          <div className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
            <span>{error}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void load()}
              className="border-red-200 bg-white/60"
            >
              <RefreshCw className="size-4" />
              Tentar novamente
            </Button>
          </div>
        ) : null}

        {notice ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            <span>{notice}</span>
            <button
              type="button"
              className="text-xs underline"
              onClick={() => setNotice(null)}
            >
              Fechar
            </button>
          </div>
        ) : null}

        {loading && warehouses.length === 0 ? (
          <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-zinc-500">
            <Loader2 className="size-4 animate-spin text-amber-600" />
            Carregando unidades...
          </div>
        ) : warehouses.length === 0 ? (
          <StudioEmptyState
            icon={<MapPin className="size-6" />}
            title="Nenhuma unidade encontrada"
            description="Cadastre a matriz, filial ou unidade para vincular equipamentos, cases, usuários e contatos responsáveis."
          />
        ) : (
          <>
            <div className="grid gap-3 lg:hidden">
              {warehouses.map((warehouse) => (
                <article
                  key={warehouse.id}
                  className="sv-surface sv-surface-interactive min-w-0 rounded-3xl p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold tracking-tight text-zinc-950">
                        {warehouse.name}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {warehouse.addressSummary}
                      </p>
                    </div>
                    <Badge variant={warehouse.isActive ? 'success' : 'muted'}>
                      {warehouse.isActive ? 'Ativo' : 'Inativo'}
                    </Badge>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge variant="outline">
                      {COMPANY_UNIT_TYPE_LABELS[warehouse.unitType]}
                    </Badge>
                    <Badge variant={warehouse.hasWarehouse ? 'success' : 'muted'}>
                      {warehouse.hasWarehouse ? 'Opera como Armazém' : 'Sem armazém'}
                    </Badge>
                    {warehouse.isCostCenter ? (
                      <Badge variant="outline">
                        Central de Custos
                        {warehouse.costCenterCode
                          ? ` ${warehouse.costCenterCode}`
                          : ''}
                      </Badge>
                    ) : null}
                    {warehouse.cnpj ? (
                      <Badge variant="muted">CNPJ {warehouse.cnpj}</Badge>
                    ) : null}
                  </div>

                  <div className="mt-2.5 flex items-start gap-1.5 text-xs text-zinc-500">
                    <Users className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                    <ContactChips contacts={warehouse.contacts} />
                  </div>

                  <p className="sv-stencil mt-2.5 text-[11px] font-medium text-zinc-600">
                    {warehouse.assetCount} equipamento(s) · {warehouse.caseCount}{' '}
                    case(s) · {warehouse.userCount} usuário(s)
                  </p>

                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-zinc-200/70 pt-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPermissionsUnit(warehouse)}
                    >
                      <ShieldCheck className="size-4" />
                      Usuários e permissões
                    </Button>
                    {canManage ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(warehouse)}
                        >
                          <Pencil className="size-4" />
                          Editar
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleToggle(warehouse)}
                          disabled={togglingId === warehouse.id}
                        >
                          {togglingId === warehouse.id ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Archive className="size-4" />
                          )}
                          {warehouse.isActive ? 'Inativar' : 'Ativar'}
                        </Button>
                      </>
                    ) : null}
                    {canDeleteRecords ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        data-delete-record-button="true"
                        onClick={() => setWarehouseToDelete(warehouse)}
                        className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
                        aria-label={`Excluir ${warehouse.name}`}
                      >
                        <Trash2 className="size-4" />
                        Excluir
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
                    <TableHead className="min-w-52 pl-4">Unidade</TableHead>
                    <TableHead className="min-w-60">Endereço</TableHead>
                    <TableHead className="min-w-40">Contatos</TableHead>
                    <TableHead>Vinculados</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-4 text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {warehouses.map((warehouse) => (
                    <TableRow key={warehouse.id} className="align-top">
                      <TableCell className="pl-4">
                        <p className="font-medium">{warehouse.name}</p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          <Badge variant="outline">
                            {COMPANY_UNIT_TYPE_LABELS[warehouse.unitType]}
                          </Badge>
                          <Badge
                            variant={warehouse.hasWarehouse ? 'success' : 'muted'}
                          >
                            {warehouse.hasWarehouse
                              ? 'Opera como Armazém'
                              : 'Sem armazém'}
                          </Badge>
                          {warehouse.isCostCenter ? (
                            <Badge variant="outline">
                              Central de Custos
                              {warehouse.costCenterCode
                                ? ` ${warehouse.costCenterCode}`
                                : ''}
                            </Badge>
                          ) : null}
                          {warehouse.cnpj ? (
                            <Badge variant="muted">CNPJ {warehouse.cnpj}</Badge>
                          ) : null}
                        </div>
                        {warehouse.notes ? (
                          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                            {warehouse.notes}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {warehouse.addressSummary}
                      </TableCell>
                      <TableCell>
                        <ContactChips contacts={warehouse.contacts} />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {warehouse.assetCount} equipamento(s)
                        <br />
                        {warehouse.caseCount} case(s)
                        <br />
                        {warehouse.userCount} usuário(s)
                      </TableCell>
                      <TableCell>
                        <Badge variant={warehouse.isActive ? 'success' : 'muted'}>
                          {warehouse.isActive ? 'Ativo' : 'Inativo'}
                        </Badge>
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setPermissionsUnit(warehouse)}
                          >
                            <ShieldCheck className="size-4" />
                            Usuários e permissões
                          </Button>
                          {canManage ? (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openEdit(warehouse)}
                              >
                                <Pencil className="size-4" />
                                Editar
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => void handleToggle(warehouse)}
                                disabled={togglingId === warehouse.id}
                              >
                                {togglingId === warehouse.id ? (
                                  <Loader2 className="size-4 animate-spin" />
                                ) : (
                                  <Archive className="size-4" />
                                )}
                                {warehouse.isActive ? 'Inativar' : 'Ativar'}
                              </Button>
                            </>
                          ) : null}
                          {canDeleteRecords ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              data-delete-record-button="true"
                              onClick={() => setWarehouseToDelete(warehouse)}
                              className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
                              aria-label={`Excluir ${warehouse.name}`}
                              title="Excluir unidade"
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

        <WarehouseFormModal
          open={modalOpen}
          onOpenChange={(open) => {
            setModalOpen(open);
            if (!open) setEditing(null);
          }}
          warehouse={editing}
          onSaved={handleSaved}
        />

        <CompanyUnitUsersDialog
          unit={permissionsUnit}
          open={Boolean(permissionsUnit)}
          onOpenChange={(open) => {
            if (!open) setPermissionsUnit(null);
          }}
          canManage={canManage}
        />

        <ConfirmDeleteDialog
          open={Boolean(warehouseToDelete)}
          onOpenChange={(open) => {
            if (!open) setWarehouseToDelete(null);
          }}
          entityLabel="unidade"
          itemName={warehouseToDelete?.name ?? ''}
          itemDetails={warehouseToDelete?.addressSummary}
          onConfirm={async () => {
            if (!warehouseToDelete) return;
            await deleteCompanyUnit(warehouseToDelete.id);
            setNotice(`Unidade ${warehouseToDelete.name} excluída.`);
            setRefreshToken((current) => current + 1);
          }}
        />
      </div>
    </SettingsDomainShell>
  );
}
