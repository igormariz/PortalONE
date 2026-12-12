import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  PeopleQuery,
  Person,
  PersonCategory,
  PersonListItem,
} from '@portalone/shared';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { useCanDeleteRecords, usePermission } from '@/auth/use-permission';
import { PageHeader } from '@/components/page-header';
import { PersonFormModal } from '@/components/people/person-form-modal';
import { ProfileBadges } from '@/components/people/profile-badge';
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
import {
  digitsOnly,
  formatCnpj,
  formatCpf,
  formatPhone,
} from '@/lib/masks';
import { getErrorMessage } from '@/lib/format';
import {
  deletePerson,
  getPerson,
  listPeople,
  listPersonCategories,
  updatePerson,
} from '@/lib/resources';

const PAGE_SIZE = 20;

type StatusFilter = 'all' | 'active' | 'inactive';

function whatsappLink(phone: string | undefined): string | null {
  if (!phone) return null;
  const digits = digitsOnly(phone);
  if (!digits) return null;
  const international = digits.length <= 11 ? `55${digits}` : digits;
  return `https://wa.me/${international}`;
}

function documentLabel(person: PersonListItem): string {
  if (person.cpf) return `CPF ${formatCpf(person.cpf)}`;
  if (person.cnpj) return `CNPJ ${formatCnpj(person.cnpj)}`;
  return 'Documento não informado';
}

function PersonIcon({ isPf, isPj }: { isPf: boolean; isPj: boolean }) {
  if (isPj && !isPf) return <Building2 className="size-4" />;
  if (isPf && isPj) return <UsersRound className="size-4" />;
  return <UserRound className="size-4" />;
}

export function PeoplePage() {
  const canManage = usePermission('people:manage');
  const canDeleteRecords = useCanDeleteRecords();
  const [personToDelete, setPersonToDelete] = useState<PersonListItem | null>(null);
  const [people, setPeople] = useState<PersonListItem[]>([]);
  const [categories, setCategories] = useState<PersonCategory[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [profileFilter, setProfileFilter] = useState<'ALL' | 'PF' | 'PJ'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<Person | null>(null);
  const [loadingPersonId, setLoadingPersonId] = useState<string | null>(null);
  const [busyPersonId, setBusyPersonId] = useState<string | null>(null);

  useEffect(() => {
    void listPersonCategories()
      .then(setCategories)
      .catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const query: PeopleQuery = {
        page,
        pageSize: PAGE_SIZE,
        profileFilter,
        q: debouncedSearch.trim() || undefined,
        categorySlug: categoryFilter || undefined,
        isActive:
          statusFilter === 'all' ? undefined : statusFilter === 'active',
      };
      const result = await listPeople(query);
      setPeople(result.items);
      setTotal(result.total);
      setTotalPages(result.totalPages);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoading(false);
    }
  }, [page, profileFilter, debouncedSearch, categoryFilter, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, profileFilter, categoryFilter, statusFilter]);

  const activeCategories = useMemo(
    () =>
      categories
        .filter((category) => category.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'pt-BR')),
    [categories],
  );

  function openCreate() {
    setEditingPerson(null);
    setDialogOpen(true);
  }

  async function openEdit(person: PersonListItem) {
    setLoadingPersonId(person.id);
    setError(null);

    try {
      const fullPerson = await getPerson(person.id);
      setEditingPerson(fullPerson);
      setDialogOpen(true);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoadingPersonId(null);
    }
  }

  function handleSaved(message: string) {
    setNotice(message);
    setError(null);
    void load();
  }

  async function toggleStatus(person: PersonListItem) {
    setBusyPersonId(person.id);
    setError(null);
    setNotice(null);

    try {
      await updatePerson(person.id, { isActive: !person.isActive });
      setNotice(
        person.isActive
          ? `${person.displayName} foi desativado.`
          : `${person.displayName} foi reativado.`,
      );
      await load();
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyPersonId(null);
    }
  }

  const firstPhone = (person: PersonListItem) => person.phones[0]?.number;

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow="DIRETÓRIO DE CADASTROS"
        title="Pessoas"
        description="Cadastro unificado de clientes, assessorias, fornecedores e MEIs - PF, PJ ou ambos."
        actions={
          canManage ? (
            <Button onClick={openCreate}>
              <Plus className="size-4" />
              Nova pessoa
            </Button>
          ) : null
        }
      />

      {error ? (
        <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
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
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}

      <Card className="gap-0 overflow-hidden rounded-3xl py-0">
        <div className="grid gap-3 border-b border-zinc-200/80 bg-[#faf9f6] p-4 md:grid-cols-[minmax(0,1fr)_170px_190px_150px]">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nome, documento, e-mail..."
            aria-label="Buscar pessoas"
          />
          <Select
            value={profileFilter}
            onChange={(event) =>
              setProfileFilter(event.target.value as typeof profileFilter)
            }
            aria-label="Filtrar por tipo"
          >
            <option value="ALL">Todos os tipos</option>
            <option value="PF">Pessoa física</option>
            <option value="PJ">Pessoa jurídica</option>
          </Select>
          <Select
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            aria-label="Filtrar por classificação"
          >
            <option value="">Todas as classificações</option>
            {activeCategories.map((category) => (
              <option key={category.id} value={category.slug}>
                {category.name}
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
            {total} pessoa{total === 1 ? '' : 's'}
          </span>
          {loading ? <Loader2 className="size-4 animate-spin" /> : null}
        </div>

        {loading && people.length === 0 ? (
          <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Carregando pessoas...
          </div>
        ) : people.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
            <div className="flex size-12 items-center justify-center rounded-full border border-border bg-muted/40 text-muted-foreground">
              <UsersRound className="size-5" />
            </div>
            <p className="mt-3 text-sm font-medium">Nenhuma pessoa encontrada</p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Ajuste os filtros ou cadastre a primeira pessoa.
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-3 p-3 md:hidden">
              {people.map((person) => {
                const whatsapp = whatsappLink(firstPhone(person));

                return (
                  <article
                    key={person.id}
                    className="sv-surface sv-surface-interactive rounded-2xl p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-200/80 bg-amber-50 text-amber-700">
                          <PersonIcon isPf={person.isPf} isPj={person.isPj} />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-zinc-900">
                            {person.displayName}
                          </p>
                          <p className="sv-stencil truncate text-xs text-zinc-500">
                            {documentLabel(person)}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <ProfileBadges isPf={person.isPf} isPj={person.isPj} />
                        {person.hasSystemUser ? (
                          <Badge variant="outline" className="gap-1">
                            <KeyRound className="size-3" />
                            Usuário
                          </Badge>
                        ) : null}
                      </div>
                    </div>

                    {person.categories.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-1">
                        {person.categories.map((category) => (
                          <Badge key={category.id} variant="muted">
                            {category.name}
                          </Badge>
                        ))}
                      </div>
                    ) : null}

                    <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                      {person.email ? (
                        <p className="flex items-center gap-2">
                          <Mail className="size-3.5 shrink-0" />
                          <span className="truncate">{person.email}</span>
                        </p>
                      ) : null}
                      {firstPhone(person) ? (
                        <p className="flex items-center gap-2">
                          <Phone className="size-3.5 shrink-0" />
                          {formatPhone(firstPhone(person) ?? '')}
                        </p>
                      ) : null}
                      {person.addressCityName ? (
                        <p className="flex items-center gap-2">
                          <MapPin className="size-3.5 shrink-0" />
                          {person.addressCityName}
                          {person.addressStateUf ? ` / ${person.addressStateUf}` : ''}
                        </p>
                      ) : null}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3">
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={person.isActive}
                          onCheckedChange={() => void toggleStatus(person)}
                          disabled={!canManage || busyPersonId === person.id}
                          aria-label={`Alternar status de ${person.displayName}`}
                        />
                        <span className="text-xs text-muted-foreground">
                          {busyPersonId === person.id
                            ? 'Salvando...'
                            : person.isActive
                              ? 'Ativo'
                              : 'Inativo'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        {whatsapp ? (
                          <Button asChild variant="ghost" size="icon-sm">
                            <a
                              href={whatsapp}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="Abrir WhatsApp"
                            >
                              <MessageCircle className="size-4" />
                            </a>
                          </Button>
                        ) : null}
                        {canManage ? (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => void openEdit(person)}
                            disabled={loadingPersonId === person.id}
                            aria-label={`Editar ${person.displayName}`}
                          >
                            {loadingPersonId === person.id ? (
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
                            onClick={() => setPersonToDelete(person)}
                            aria-label={`Excluir ${person.displayName}`}
                            title="Excluir pessoa"
                            className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Pessoa</TableHead>
                    <TableHead>Perfil</TableHead>
                    <TableHead>Classificações</TableHead>
                    <TableHead>Contato</TableHead>
                    <TableHead>Cidade</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-4 text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {people.map((person) => {
                    const whatsapp = whatsappLink(firstPhone(person));

                    return (
                      <TableRow key={person.id}>
                        <TableCell className="pl-4">
                          <p className="max-w-64 truncate text-sm font-medium">
                            {person.displayName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {documentLabel(person)}
                          </p>
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            <ProfileBadges isPf={person.isPf} isPj={person.isPj} />
                            {person.hasSystemUser ? (
                              <Badge variant="outline" className="gap-1">
                                <KeyRound className="size-3" />
                                Usuário
                              </Badge>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex max-w-52 flex-wrap gap-1">
                            {person.categories.length > 0 ? (
                              person.categories.map((category) => (
                                <Badge key={category.id} variant="muted">
                                  {category.name}
                                </Badge>
                              ))
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="max-w-56 text-xs text-muted-foreground">
                            {person.email ? <p className="truncate">{person.email}</p> : null}
                            {firstPhone(person) ? (
                              <p>{formatPhone(firstPhone(person) ?? '')}</p>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {person.addressCityName
                            ? `${person.addressCityName}${person.addressStateUf ? ` / ${person.addressStateUf}` : ''}`
                            : '—'}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={person.isActive}
                              onCheckedChange={() => void toggleStatus(person)}
                              disabled={!canManage || busyPersonId === person.id}
                              aria-label={`Alternar status de ${person.displayName}`}
                            />
                            <span className="text-xs text-muted-foreground">
                              {person.isActive ? 'Ativo' : 'Inativo'}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          <div className="flex justify-end gap-1">
                            {whatsapp ? (
                              <Button asChild variant="ghost" size="icon-sm">
                                <a
                                  href={whatsapp}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label="Abrir WhatsApp"
                                >
                                  <MessageCircle className="size-4" />
                                </a>
                              </Button>
                            ) : null}
                            {canManage ? (
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => void openEdit(person)}
                                disabled={loadingPersonId === person.id}
                                aria-label={`Editar ${person.displayName}`}
                              >
                                {loadingPersonId === person.id ? (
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
                                onClick={() => setPersonToDelete(person)}
                                aria-label={`Excluir ${person.displayName}`}
                                title="Excluir pessoa"
                                className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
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

      <PersonFormModal
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        person={editingPerson}
        categories={categories}
        onSaved={handleSaved}
        onOpenExistingPerson={(existing) => {
          void getPerson(existing.id)
            .then((fullPerson) => {
              setEditingPerson(fullPerson);
              setDialogOpen(true);
            })
            .catch((caughtError) => setError(getErrorMessage(caughtError)));
        }}
      />

      <ConfirmDeleteDialog
        open={Boolean(personToDelete)}
        onOpenChange={(open) => {
          if (!open) setPersonToDelete(null);
        }}
        entityLabel="pessoa"
        itemName={personToDelete?.displayName ?? ''}
        itemDetails={personToDelete ? documentLabel(personToDelete) : null}
        onConfirm={async () => {
          if (!personToDelete) return;
          await deletePerson(personToDelete.id);
          setNotice(`Pessoa ${personToDelete.displayName} excluída.`);
          await load();
        }}
      />
    </div>
  );
}
