import { useCallback, useEffect, useState } from 'react';
import type { WarehouseLocation } from '@portalone/shared';
import {
  Archive,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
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
import { getErrorMessage } from '@/lib/format';
import { listWarehouses, setWarehouseActive } from '@/lib/resources';
import { WarehouseFormModal } from './warehouse-form-modal';

type StatusFilter = 'all' | 'true' | 'false';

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
  const [refreshToken, setRefreshToken] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listWarehouses({
        q: debouncedQ.trim() || undefined,
        isActive: status,
        limit: 100,
      });
      setWarehouses(data);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [debouncedQ, status]);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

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
      await setWarehouseActive(warehouse.id, !warehouse.isActive);
      setNotice(
        warehouse.isActive
          ? `Armazém ${warehouse.name} arquivado.`
          : `Armazém ${warehouse.name} reativado.`,
      );
      setRefreshToken((current) => current + 1);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-card p-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,1fr)_200px]">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Buscar por nome, cidade, bairro ou contato..."
              className="pl-9"
              aria-label="Buscar armazéns"
            />
          </div>
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value as StatusFilter)}
            aria-label="Filtrar armazéns por status"
          >
            <option value="all">Todos os armazéns</option>
            <option value="true">Ativos</option>
            <option value="false">Arquivados</option>
          </Select>
        </div>
        {canManage ? (
          <Button type="button" onClick={openCreate} className="shrink-0">
            <Plus className="size-4" />
            Novo Armazém
          </Button>
        ) : null}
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
        <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Carregando armazéns...
        </div>
      ) : warehouses.length === 0 ? (
        <Card className="items-center justify-center py-10 text-center">
          <MapPin className="size-8 text-muted-foreground" />
          <p className="mt-2 text-sm font-medium">Nenhum armazém encontrado</p>
          <p className="mt-1 max-w-md text-xs text-muted-foreground">
            Cadastre o primeiro armazém para vincular patrimônios, cases e
            contatos responsáveis.
          </p>
        </Card>
      ) : (
        <>
          <div className="grid gap-2 lg:hidden">
            {warehouses.map((warehouse) => (
              <article
                key={warehouse.id}
                className="min-w-0 rounded-xl border border-border/70 bg-card p-3 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{warehouse.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {warehouse.addressSummary}
                    </p>
                  </div>
                  <Badge variant={warehouse.isActive ? 'success' : 'muted'}>
                    {warehouse.isActive ? 'Ativo' : 'Arquivado'}
                  </Badge>
                </div>

                <div className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground">
                  <Users className="mt-0.5 size-3.5 shrink-0" />
                  <ContactChips contacts={warehouse.contacts} />
                </div>

                <p className="mt-2 text-[11px] text-muted-foreground">
                  {warehouse.assetCount} patrimônio(s) · {warehouse.caseCount} case(s)
                </p>

                {canManage ? (
                  <div className="mt-2 flex flex-wrap gap-1 border-t border-border/60 pt-2">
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
                      {warehouse.isActive ? 'Arquivar' : 'Reativar'}
                    </Button>
                  </div>
                ) : null}
              </article>
            ))}
          </div>

          <div className="hidden overflow-x-auto rounded-xl border border-border/70 bg-card lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-44 pl-4">Armazém</TableHead>
                  <TableHead className="min-w-64">Endereço</TableHead>
                  <TableHead className="min-w-44">Contatos</TableHead>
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
                      {warehouse.assetCount} patrimônio(s)
                      <br />
                      {warehouse.caseCount} case(s)
                    </TableCell>
                    <TableCell>
                      <Badge variant={warehouse.isActive ? 'success' : 'muted'}>
                        {warehouse.isActive ? 'Ativo' : 'Arquivado'}
                      </Badge>
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      {canManage ? (
                        <div className="flex justify-end gap-1">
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
                            {warehouse.isActive ? 'Arquivar' : 'Reativar'}
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Somente leitura
                        </span>
                      )}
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
    </div>
  );
}
