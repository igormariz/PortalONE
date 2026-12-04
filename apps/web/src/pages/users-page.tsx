import { useCallback, useEffect, useState } from 'react';
import type { AdminUser, Role } from '@portalone/shared';
import {
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react';
import { useAuth } from '@/auth/auth-context';
import { usePermission } from '@/auth/use-permission';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
import { getErrorMessage, formatDateTime, initials } from '@/lib/format';
import { listRoles, listUsers, updateUser } from '@/lib/resources';

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const canCreate = usePermission('users:create');
  const canUpdate = usePermission('users:update');
  const canReadRoles = usePermission('roles:read');

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const userList = await listUsers();
      const roleList = canReadRoles ? await listRoles() : [];
      setUsers(userList);
      setRoles(roleList);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoading(false);
    }
  }, [canReadRoles]);

  useEffect(() => {
    void load();
  }, [load]);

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
        title="Usuários"
        description="Gerencie quem acessa o PortalONE, o status de cada conta e os perfis atribuídos."
        actions={
          canCreate ? (
            <Button onClick={openCreateDialog}>
              <UserPlus className="size-4" />
              Novo usuário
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

      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nome ou e-mail..."
              className="pl-9"
              aria-label="Buscar usuários"
            />
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {loading ? <Loader2 className="size-3.5 animate-spin" /> : null}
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
                    className="rounded-xl border border-border/70 bg-background p-4 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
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
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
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
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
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
        canAssignRoles={canReadRoles}
        currentUserId={currentUser.id}
        onSaved={handleSaved}
      />
    </div>
  );
}
