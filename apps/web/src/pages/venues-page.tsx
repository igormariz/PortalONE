import { useCallback, useEffect, useState } from 'react';
import type { Venue, VenueType, VenuesQuery } from '@portalone/shared';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useCanDeleteRecords, usePermission } from '@/auth/use-permission';
import { PageHeader } from '@/components/page-header';
import { VenueFormModal } from '@/components/venues/venue-form-modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useStates } from '@/hooks/use-locations';
import { getErrorMessage, sortByPtBrName } from '@/lib/format';
import {
  deleteVenue,
  getVenue,
  listVenues,
  listVenueTypes,
  updateVenue,
} from '@/lib/resources';

const PAGE_SIZE = 20;
type StatusFilter = 'all' | 'active' | 'inactive';

function isHttpUrl(value: string | null): value is string {
  return Boolean(value && /^https?:\/\/[^\s]+$/i.test(value));
}

export function VenuesPage() {
  const canManage = usePermission('venues:manage');
  const canDeleteRecords = useCanDeleteRecords();
  const [venueToDelete, setVenueToDelete] = useState<Venue | null>(null);
  const { states } = useStates();
  const [venues, setVenues] = useState<Venue[]>([]);
  const [venueTypes, setVenueTypes] = useState<VenueType[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [typeFilter, setTypeFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingVenue, setEditingVenue] = useState<Venue | null>(null);
  const [loadingVenueId, setLoadingVenueId] = useState<string | null>(null);
  const [busyVenueId, setBusyVenueId] = useState<string | null>(null);

  useEffect(() => {
    void listVenueTypes()
      .then(setVenueTypes)
      .catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const query: VenuesQuery = {
        page,
        pageSize: PAGE_SIZE,
        q: debouncedSearch.trim() || undefined,
        venueTypeId: typeFilter || undefined,
        stateId: stateFilter ? Number(stateFilter) : undefined,
        isActive: statusFilter === 'all' ? undefined : statusFilter === 'active',
      };
      const result = await listVenues(query);
      setVenues(result.items);
      setTotal(result.total);
      setTotalPages(result.totalPages);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, typeFilter, stateFilter, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, typeFilter, stateFilter, statusFilter]);

  function openCreate() {
    setEditingVenue(null);
    setDialogOpen(true);
  }

  async function openEdit(venue: Venue) {
    setLoadingVenueId(venue.id);
    setError(null);

    try {
      setEditingVenue(await getVenue(venue.id));
      setDialogOpen(true);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoadingVenueId(null);
    }
  }

  function handleSaved(message: string) {
    setNotice(message);
    setError(null);
    void load();
  }

  async function toggleStatus(venue: Venue) {
    setBusyVenueId(venue.id);
    setError(null);
    setNotice(null);

    try {
      await updateVenue(venue.id, { isActive: !venue.isActive });
      setNotice(
        venue.isActive
          ? `${venue.name} foi desativado.`
          : `${venue.name} foi reativado.`,
      );
      await load();
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyVenueId(null);
    }
  }

  const activeTypes = sortByPtBrName(
    venueTypes.filter((type) => type.isActive),
  );

  function addressLine(venue: Venue): string {
    return [venue.addressStreet, venue.addressNumber].filter(Boolean).join(', ');
  }

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow="DIRETÓRIO DE ESPAÇOS"
        title="Locais de eventos"
        description="Hotéis, centros de convenções, buffets e outros espaços usados nos eventos."
        actions={
          canManage ? (
            <Button onClick={openCreate}>
              <Plus className="size-4" />
              Novo local
            </Button>
          ) : null
        }
      />

      {error ? (
        <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <Button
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
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}

      <Card className="gap-0 overflow-hidden rounded-3xl py-0">
        <div className="grid gap-3 border-b border-zinc-200/80 bg-[#faf9f6] p-4 md:grid-cols-[minmax(0,1fr)_190px_190px_150px]">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nome ou endereço..."
            aria-label="Buscar locais"
          />
          <Select
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
            aria-label="Filtrar por tipo"
          >
            <option value="">Todos os tipos</option>
            {activeTypes.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </Select>
          <Select
            value={stateFilter}
            onChange={(event) => setStateFilter(event.target.value)}
            aria-label="Filtrar por estado"
          >
            <option value="">Todos os estados</option>
            {states.map((state) => (
              <option key={state.id} value={state.id}>
                {state.name} ({state.uf})
              </option>
            ))}
          </Select>
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
            aria-label="Filtrar por status"
          >
            <option value="all">Todos os status</option>
            <option value="active">Ativos</option>
            <option value="inactive">Inativos</option>
          </Select>
        </div>

        <div className="flex items-center justify-between border-b border-border/70 px-4 py-2.5 text-xs text-muted-foreground">
          <span>
            {total} local{total === 1 ? '' : 'is'}
          </span>
          {loading ? <Loader2 className="size-4 animate-spin" /> : null}
        </div>

        {loading && venues.length === 0 ? (
          <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Carregando locais...
          </div>
        ) : venues.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
            <div className="flex size-12 items-center justify-center rounded-full border border-border bg-muted/40 text-muted-foreground">
              <MapPin className="size-5" />
            </div>
            <p className="mt-3 text-sm font-medium">Nenhum local encontrado</p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Ajuste os filtros ou cadastre o primeiro local de eventos.
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-3 p-3 md:hidden">
              {venues.map((venue) => (
                <article
                  key={venue.id}
                  className="sv-surface sv-surface-interactive rounded-2xl p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-zinc-900">{venue.name}</p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {venue.venueTypeName}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                      {venue.isTravel ? (
                        <Badge variant="warning">Viagem</Badge>
                      ) : null}
                      <Badge variant={venue.isActive ? 'success' : 'muted'}>
                        {venue.isActive ? 'Ativo' : 'Inativo'}
                      </Badge>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                    <p className="flex items-start gap-2">
                      <MapPin className="mt-0.5 size-3.5 shrink-0" />
                      <span>
                        {addressLine(venue)}
                        {venue.addressNeighborhood ? ` · ${venue.addressNeighborhood}` : ''}
                        <br />
                        {venue.addressCityName} / {venue.addressStateUf}
                      </span>
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={venue.isActive}
                        onCheckedChange={() => void toggleStatus(venue)}
                        disabled={!canManage || busyVenueId === venue.id}
                        aria-label={`Alternar status de ${venue.name}`}
                      />
                      <span className="text-xs text-muted-foreground">
                        {busyVenueId === venue.id ? 'Salvando...' : 'Status'}
                      </span>
                    </div>

                    <div className="flex gap-1">
                      {isHttpUrl(venue.googleMapsUrl) ? (
                        <Button asChild variant="ghost" size="icon-sm">
                          <a
                            href={venue.googleMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Abrir no Google Maps"
                          >
                            <ExternalLink className="size-4" />
                          </a>
                        </Button>
                      ) : null}
                      {canManage ? (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => void openEdit(venue)}
                          disabled={loadingVenueId === venue.id}
                          aria-label={`Editar ${venue.name}`}
                        >
                          {loadingVenueId === venue.id ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Pencil className="size-4" />
                          )}
                        </Button>
                      ) : null}
                      {canDeleteRecords ? (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          data-delete-record-button="true"
                          onClick={() => setVenueToDelete(venue)}
                          aria-label={`Excluir ${venue.name}`}
                          title="Excluir local"
                          className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Local</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Endereço</TableHead>
                    <TableHead>Cidade</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-4 text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {venues.map((venue) => (
                    <TableRow key={venue.id}>
                      <TableCell className="pl-4">
                        <div className="flex max-w-64 items-center gap-1.5">
                          <p className="min-w-0 truncate text-sm font-medium">
                            {venue.name}
                          </p>
                          {venue.isTravel ? (
                            <Badge variant="warning" className="shrink-0">
                              Viagem
                            </Badge>
                          ) : null}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {venue.addressNeighborhood}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{venue.venueTypeName}</Badge>
                      </TableCell>
                      <TableCell className="max-w-64 text-sm">
                        <p className="truncate">{addressLine(venue)}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {venue.addressComplement}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {venue.addressCityName} / {venue.addressStateUf}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={venue.isActive}
                            onCheckedChange={() => void toggleStatus(venue)}
                            disabled={!canManage || busyVenueId === venue.id}
                            aria-label={`Alternar status de ${venue.name}`}
                          />
                          <span className="text-xs text-muted-foreground">
                            {venue.isActive ? 'Ativo' : 'Inativo'}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <div className="flex justify-end gap-1">
                          {isHttpUrl(venue.googleMapsUrl) ? (
                            <Button asChild variant="ghost" size="icon-sm">
                              <a
                                href={venue.googleMapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="Abrir no Google Maps"
                              >
                                <ExternalLink className="size-4" />
                              </a>
                            </Button>
                          ) : null}
                          {canManage ? (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => void openEdit(venue)}
                              disabled={loadingVenueId === venue.id}
                              aria-label={`Editar ${venue.name}`}
                            >
                              {loadingVenueId === venue.id ? (
                                <Loader2 className="size-4 animate-spin" />
                              ) : (
                                <Pencil className="size-4" />
                              )}
                            </Button>
                          ) : null}
                          {canDeleteRecords ? (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              data-delete-record-button="true"
                              onClick={() => setVenueToDelete(venue)}
                              aria-label={`Excluir ${venue.name}`}
                              title="Excluir local"
                              className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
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

        <div className="flex items-center justify-between border-t border-border/70 px-4 py-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={page <= 1 || loading}
          >
            <ChevronLeft className="size-4" />
            Anterior
          </Button>
          <span className="text-xs text-muted-foreground">
            Página {page} de {Math.max(totalPages, 1)}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((current) => current + 1)}
            disabled={page >= totalPages || loading}
          >
            Próxima
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </Card>

      <VenueFormModal
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        venue={editingVenue}
        venueTypes={venueTypes}
        onSaved={handleSaved}
      />

      <ConfirmDeleteDialog
        open={Boolean(venueToDelete)}
        onOpenChange={(open) => {
          if (!open) setVenueToDelete(null);
        }}
        entityLabel="local"
        itemName={venueToDelete?.name ?? ''}
        itemDetails={
          venueToDelete
            ? `${venueToDelete.addressCityName} / ${venueToDelete.addressStateUf}`
            : null
        }
        onConfirm={async () => {
          if (!venueToDelete) return;
          await deleteVenue(venueToDelete.id);
          setNotice(`Local ${venueToDelete.name} excluído.`);
          await load();
        }}
      />
    </div>
  );
}
