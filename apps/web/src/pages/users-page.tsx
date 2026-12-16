import { useCallback, useEffect, useState } from 'react';
import {
  formatJobFunctionShortLabel,
  type AdminUser,
  type Person,
  type PersonCategory,
  type Role,
  type UserJobFunction,
} from '@portalone/shared';
import {
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { useCanDeleteRecords, usePermission } from '@/auth/use-permission';
import { PageHeader } from '@/components/page-header';
import { PersonFormModal } from '@/components/people/person-form-modal';
import { ProfileBadges } from '@/components/people/profile-badge';
import { RolesPage } from '@/pages/roles-page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { Input } from '@/components/ui/input';
import { StudioSlidingTabs } from '@/components/ui/studio-primitives';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { UserFormDialog } from '@/components/users/user-form-dialog';
import {
  formatDateTime,
  getErrorMessage,
  initials,
  sortByPtBrName,
} from '@/lib/format';
import {
  deleteUser,
  getPerson,
  listPersonCategories,
  listRoles,
  listUserJobFunctions,
  listUsers,
  updateUser,
} from '@/lib/resources';

export function UsersPage() {
  const { user: currentUser, refreshProfile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const canReadUsers = usePermission('users:read');
  const canCreate = usePermission('users:create');
  const canUpdate = usePermission('users:update');
  const canReadRoles = usePermission('roles:read');
  const canManagePeople = usePermission('people:manage');
  const canDeleteRecords = useCanDeleteRecords();

  const tabs = [
    ...(canReadUsers
      ? [{ id: 'usuarios' as const, label: 'Usuários' }]
      : []),
    ...(canReadRoles
      ? [{ id: 'perfis' as const, label: 'Perfis e permissões' }]
      : []),
  ];
  const defaultTab: 'usuarios' | 'perfis' = canReadUsers ? 'usuarios' : 'perfis';
  const requestedTab = searchParams.get('tab');
  const activeTab =
    requestedTab === 'perfis' && canReadRoles
      ? 'perfis'
      : requestedTab === 'usuarios' && canReadUsers
        ? 'usuarios'
        : defaultTab;

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [jobFunctions, setJobFunctions] = useState<UserJobFunction[]>([]);
  const [personCategories, setPersonCategories] = useState<PersonCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [quickPerson, setQuickPerson] = useState<Person | null>(null);
  const [quickPersonOpen, setQuickPersonOpen] = useState(false);
  const [loadingPersonId, setLoadingPersonId] = useState<string | null>(null);
  const [userToDelete, setUserToDelete] = useState<AdminUser | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [userList, roleList, jobFunctionList, categoryList] = await Promise.all([
        canReadUsers ? listUsers() : Promise.resolve([]),
        canReadRoles ? listRoles() : Promise.resolve([]),
        canReadUsers ? listUserJobFunctions() : Promise.resolve([]),
        canManagePeople ? listPersonCategories() : Promise.resolve([]),
      ]);
      setUsers(userList);
      setRoles(roleList);
      setJobFunctions(jobFunctionList);
      setPersonCategories(sortByPtBrName(categoryList));
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoading(false);
    }
  }, [canReadUsers, canReadRoles, canManagePeople]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (requestedTab !== activeTab) {
      setSearchParams({ tab: activeTab }, { replace: true });
    }
  }, [activeTab, requestedTab, setSearchParams]);

  function switchTab(tab: 'usuarios' | 'perfis') {
    setSearchParams({ tab }, { replace: true });
  }

  function openCreateDialog() {
    setEditingUser(null);
    setDialogOpen(true);
  }

  function openEditDialog(user: AdminUser) {
    setEditingUser(user);
    setDialogOpen(true);
  }

  function handleSaved(message: string) {
    setNotice(message);
    setError(null);
    void load();
  }

  function handlePersonUpdated() {
    setNotice('Dados pessoais atualizados com sucesso.');
    setError(null);
    void load();
    void refreshProfile();
  }

  async function openPersonQuick(user: AdminUser) {
    setLoadingPersonId(user.id);
    setError(null);

    try {
      setQuickPerson(await getPerson(user.personId));
      setQuickPersonOpen(true);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoadingPersonId(null);
    }
  }

  async function handleToggleActive(user: AdminUser) {
    if (!canUpdate || user.id === currentUser?.id) {
      return;
    }

    setBusyUserId(user.id);
    setError(null);
    setNotice(null);

    try {
      await updateUser(user.id, { isActive: !user.isActive });
      setNotice(
        user.isActive
          ? `Usuário ${user.name} desativado.`
          : `Usuário ${user.name} reativado.`,
      );
      await load();
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setBusyUserId(null);
    }
  }

  const normalizedSearch = search.trim().toLocaleLowerCase('pt-BR');
  const filteredUsers = normalizedSearch
    ? users.filter(
        (user) =>
          user.name.toLocaleLowerCase('pt-BR').includes(normalizedSearch) ||
          user.email.toLocaleLowerCase('pt-BR').includes(normalizedSearch),
      )
    : users;

  if (!currentUser) {
    return null;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="CONTROLE DE ACESSO"
        title={activeTab === 'perfis' ? 'Perfis e permissões' : 'Usuários'}
        description={
          activeTab === 'perfis'
            ? 'Combine permissões granulares em perfis. Alterações valem imediatamente para todas as sessões vinculadas.'
            : 'Gerencie quem acessa o PortalONE, o status de cada conta e os perfis atribuídos.'
        }
        actions={
          activeTab === 'usuarios' && canCreate ? (
            <Button onClick={openCreateDialog}>
              <UserPlus className="size-4" />
              Novo usuário
            </Button>
          ) : null
        }
      />

      {tabs.length > 1 ? (
        <StudioSlidingTabs
          ariaLabel="Seções de usuários e permissões"
          activeTab={activeTab}
          onChange={switchTab}
          tabs={tabs.map((tab) => ({
            id: tab.id,
            label: tab.label,
            icon:
              tab.id === 'perfis' ? (
                <ShieldCheck className="size-4" />
              ) : (
                <UsersRound className="size-4" />
              ),
          }))}
        />
      ) : null}

      {activeTab === 'perfis' ? (
        <RolesPage embedded />
      ) : (
        <>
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
            <RefreshCw className="size-3.5" />
            Tentar novamente
          </Button>
        </div>
      ) : null}

      {notice ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded-sm p-1 hover:bg-emerald-100"
            aria-label="Fechar aviso"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}

      <Card className="gap-0 overflow-hidden rounded-3xl py-0">
        <div className="flex flex-col gap-3 border-b border-zinc-200/75 bg-[#faf9f6] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nome ou e-mail..."
              className="pl-9"
              aria-label="Buscar usuários"
            />
          </div>

          <div className="sv-stencil flex items-center gap-2 text-xs text-zinc-500">
            {loading ? <Loader2 className="size-3.5 animate-spin text-amber-600" /> : null}
            {filteredUsers.length} usuário{filteredUsers.length === 1 ? '' : 's'}
            {normalizedSearch ? ` de ${users.length}` : ''}
          </div>
        </div>

        {loading && users.length === 0 ? (
          <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Carregando usuários...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
            <div className="flex size-11 items-center justify-center rounded-full border border-border bg-muted/40 text-muted-foreground">
              <UsersRound className="size-5" />
            </div>
            <p className="mt-3 text-sm font-medium">
              {users.length === 0 ? 'Nenhum usuário cadastrado' : 'Nenhum resultado'}
            </p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              {users.length === 0
                ? 'Crie o primeiro usuário para liberar o acesso à plataforma.'
                : 'Ajuste a busca para encontrar outro usuário.'}
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-3 p-3 md:hidden">
              {filteredUsers.map((user) => {
                const self = user.id === currentUser.id;
                const busy = busyUserId === user.id;

                return (
                  <article
                    key={user.id}
                    className="sv-surface sv-surface-interactive rounded-2xl p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-zinc-900 font-mono text-xs font-bold text-amber-400 shadow-xs">
                          {initials(user.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">
                            {user.name}
                            {self ? (
                              <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                                (você)
                              </span>
                            ) : null}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {user.email}
                          </p>
                          <ProfileBadges
                            isPf={user.person.isPf}
                            isPj={user.person.isPj}
                            className="mt-1"
                          />
                        </div>
                      </div>
                      {!canUpdate ? (
                        <Badge variant={user.isActive ? 'success' : 'muted'}>
                          {user.isActive ? 'Ativo' : 'Inativo'}
                        </Badge>
                      ) : null}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1">
                      {user.roles.length > 0 ? (
                        user.roles.map((role) => (
                          <Badge key={role.id} variant="secondary">
                            {role.name}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground">Sem perfil</span>
                      )}
                    </div>

                    {user.jobFunctions.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {user.jobFunctions.map((jobFunction) => (
                          <Badge
                            key={jobFunction.id}
                            variant={jobFunction.isActive ? 'warning' : 'muted'}
                            title={jobFunction.label}
                          >
                            {formatJobFunctionShortLabel(
                              jobFunction.family,
                              jobFunction.level,
                            )}
                          </Badge>
                        ))}
                      </div>
                    ) : null}

                    <p className="mt-3 text-xs text-muted-foreground">
                      Último login: {formatDateTime(user.lastLoginAt)}
                    </p>

                    <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3">
                      {canUpdate ? (
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={user.isActive}
                            onCheckedChange={() => void handleToggleActive(user)}
                            disabled={self || busy}
                            aria-label={`Alternar status de ${user.name}`}
                          />
                          <span className="text-xs text-muted-foreground">
                            {busy ? 'Salvando...' : user.isActive ? 'Ativo' : 'Inativo'}
                          </span>
                        </div>
                      ) : (
                        <span />
                      )}

                      <div className="flex items-center gap-1">
                        {canManagePeople ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => void openPersonQuick(user)}
                            disabled={loadingPersonId === user.id}
                            aria-label={`Editar dados pessoais de ${user.name}`}
                            title="Editar dados pessoais"
                          >
                            {loadingPersonId === user.id ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <UserRound className="size-4" />
                            )}
                          </Button>
                        ) : null}
                        {canUpdate ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => openEditDialog(user)}
                            aria-label={`Editar ${user.name}`}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        ) : null}
                        {canDeleteRecords && !self ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            data-delete-record-button="true"
                            onClick={() => setUserToDelete(user)}
                            aria-label={`Excluir ${user.name}`}
                            title="Excluir usuário"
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
                <TableHead className="pl-4">Usuário</TableHead>
                <TableHead>Perfis</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Último login</TableHead>
                <TableHead className="pr-4 text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredUsers.map((user) => {
                const self = user.id === currentUser.id;
                const busy = busyUserId === user.id;

                return (
                  <TableRow key={user.id}>
                    <TableCell className="pl-4">
                      <div className="flex items-center gap-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-zinc-900 font-mono text-xs font-bold text-amber-400">
                          {initials(user.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {user.name}
                            {self ? (
                              <span className="ml-2 text-[10px] font-normal text-muted-foreground">
                                (você)
                              </span>
                            ) : null}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {user.email}
                          </p>
                          <ProfileBadges
                            isPf={user.person.isPf}
                            isPj={user.person.isPj}
                            className="mt-1"
                          />
                        </div>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {user.roles.length > 0 ? (
                          user.roles.map((role) => (
                            <Badge key={role.id} variant="secondary">
                              {role.name}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-xs text-muted-foreground">Sem perfil</span>
                        )}
                      </div>
                      {user.jobFunctions.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {user.jobFunctions.map((jobFunction) => (
                            <Badge
                              key={jobFunction.id}
                              variant={jobFunction.isActive ? 'warning' : 'muted'}
                              title={jobFunction.label}
                            >
                              {formatJobFunctionShortLabel(
                                jobFunction.family,
                                jobFunction.level,
                              )}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                    </TableCell>

                    <TableCell>
                      {canUpdate ? (
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={user.isActive}
                            onCheckedChange={() => void handleToggleActive(user)}
                            disabled={self || busy}
                            aria-label={`Alternar status de ${user.name}`}
                          />
                          <span className="text-xs text-muted-foreground">
                            {busy ? 'Salvando...' : user.isActive ? 'Ativo' : 'Inativo'}
                          </span>
                        </div>
                      ) : (
                        <Badge variant={user.isActive ? 'success' : 'muted'}>
                          {user.isActive ? 'Ativo' : 'Inativo'}
                        </Badge>
                      )}
                    </TableCell>

                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(user.lastLoginAt)}
                    </TableCell>

                    <TableCell className="pr-4 text-right">
                      <div className="flex justify-end gap-1">
                        {canManagePeople ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => void openPersonQuick(user)}
                            disabled={loadingPersonId === user.id}
                            aria-label={`Editar dados pessoais de ${user.name}`}
                            title="Editar dados pessoais"
                          >
                            {loadingPersonId === user.id ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <UserRound className="size-4" />
                            )}
                          </Button>
                        ) : null}
                        {canUpdate ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => openEditDialog(user)}
                            aria-label={`Editar ${user.name}`}
                            title="Editar usuário"
                          >
                            <Pencil className="size-4" />
                          </Button>
                        ) : null}
                        {canDeleteRecords && !self ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            data-delete-record-button="true"
                            onClick={() => setUserToDelete(user)}
                            aria-label={`Excluir ${user.name}`}
                            title="Excluir usuário"
                            className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        ) : null}
                        {!canManagePeople && !canUpdate && !(canDeleteRecords && !self) ? (
                          <span className="text-xs text-muted-foreground">—</span>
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
      </Card>

      <UserFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        user={editingUser}
        roles={roles}
        jobFunctions={jobFunctions}
        personCategories={personCategories}
        canAssignRoles={canReadRoles}
        canManagePeople={canManagePeople}
        currentUserId={currentUser.id}
        onSaved={handleSaved}
        onPersonUpdated={handlePersonUpdated}
      />

      <PersonFormModal
        open={quickPersonOpen}
        onOpenChange={setQuickPersonOpen}
        person={quickPerson}
        categories={personCategories}
        onSaved={(_message, savedPerson) => {
          setQuickPerson(savedPerson);
          setQuickPersonOpen(false);
          handlePersonUpdated();
        }}
      />

      <ConfirmDeleteDialog
        open={Boolean(userToDelete)}
        onOpenChange={(open) => {
          if (!open) setUserToDelete(null);
        }}
        entityLabel="usuário"
        itemName={userToDelete?.name ?? ''}
        itemDetails={userToDelete?.email}
        onConfirm={async () => {
          if (!userToDelete) return;
          await deleteUser(userToDelete.id);
          setNotice(`Usuário ${userToDelete.name} excluído.`);
          await load();
        }}
      />
        </>
      )}
    </div>
  );
}
