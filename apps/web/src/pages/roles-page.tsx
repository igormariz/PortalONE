import { useCallback, useEffect, useState } from 'react';
import type { PermissionGroupsResponse, Role } from '@portalone/shared';
import {
  Loader2,
  LockKeyhole,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { usePermission } from '@/auth/use-permission';
import { PageHeader } from '@/components/page-header';
import { RoleFormDialog } from '@/components/roles/role-form-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getErrorMessage, moduleLabel } from '@/lib/format';
import { deleteRole, listPermissionGroups, listRoles } from '@/lib/resources';
import { ApiError } from '@/lib/api';

export function RolesPage({ embedded = false }: { embedded?: boolean }) {
  const canManage = usePermission('roles:manage');
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissionGroups, setPermissionGroups] = useState<
    PermissionGroupsResponse['groups']
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [roleToDelete, setRoleToDelete] = useState<Role | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const roleList = await listRoles();
      const permissionData = await listPermissionGroups();
      setRoles(roleList);
      setPermissionGroups(permissionData.groups);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreateDialog() {
    setEditingRole(null);
    setDialogOpen(true);
  }

  function openEditDialog(role: Role) {
    setEditingRole(role);
    setDialogOpen(true);
  }

  function handleSaved(message: string) {
    setNotice(message);
    setError(null);
    void load();
  }

  async function handleDelete() {
    if (!roleToDelete) {
      return;
    }

    setDeleting(true);
    setDeleteError(null);

    try {
      await deleteRole(roleToDelete.id);
      setNotice(`Perfil ${roleToDelete.name} excluído.`);
      setRoleToDelete(null);
      await load();
    } catch (caughtError) {
      setDeleteError(
        caughtError instanceof ApiError
          ? caughtError.message
          : getErrorMessage(caughtError),
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className={embedded ? 'space-y-5' : 'space-y-7'}>
      {embedded ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {roles.length} perfi{roles.length === 1 ? 'l' : 's'} cadastrado
            {roles.length === 1 ? '' : 's'}
          </p>
          {canManage ? (
            <Button onClick={openCreateDialog}>
              <Plus className="size-4" />
              Novo perfil
            </Button>
          ) : null}
        </div>
      ) : (
        <PageHeader
          eyebrow="CONTROLE DE ACESSO"
          title="Perfis e permissões"
          description="Combine permissões granulares em perfis. Alterações valem imediatamente para todas as sessões vinculadas."
          actions={
            canManage ? (
              <Button onClick={openCreateDialog}>
                <Plus className="size-4" />
                Novo perfil
              </Button>
            ) : null
          }
        />
      )}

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
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}

      {loading && roles.length === 0 ? (
        <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Carregando perfis...
        </div>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {roles.map((role) => (
            <Card
              key={role.id}
              className={
                role.slug === 'admin'
                  ? 'sv-warm-amber-glow gap-0 rounded-3xl py-0'
                  : 'gap-0 rounded-3xl py-0'
              }
            >
              <div className="flex items-start justify-between gap-4 p-5">
                <div className="flex min-w-0 gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-amber-200/70 bg-amber-50 text-amber-700">
                    {role.slug === 'admin' ? (
                      <LockKeyhole className="size-4" />
                    ) : (
                      <ShieldCheck className="size-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold">{role.name}</h2>
                      <Badge variant={role.isSystem ? 'outline' : 'secondary'}>
                        {role.isSystem ? 'Padrão' : 'Customizado'}
                      </Badge>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                      {role.slug}
                    </p>
                    <p className="mt-2 text-sm leading-5 text-muted-foreground">
                      {role.description || 'Sem descrição.'}
                    </p>
                  </div>
                </div>

                {canManage ? (
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => openEditDialog(role)}
                      aria-label={`Editar ${role.name}`}
                      title="Editar perfil"
                    >
                      <Pencil className="size-4" />
                    </Button>
                    {!role.isSystem ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => {
                          setDeleteError(null);
                          setRoleToDelete(role);
                        }}
                        aria-label={`Excluir ${role.name}`}
                        title="Excluir perfil"
                        className="text-muted-foreground hover:text-red-600"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="border-t border-border/70 px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    {role.permissions.length} permiss{role.permissions.length === 1 ? 'ão' : 'ões'}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {role.permissions.slice(0, 4).map((permission) => (
                      <Badge key={permission.id} variant="muted">
                        {permission.code}
                      </Badge>
                    ))}
                    {role.permissions.length > 4 ? (
                      <Badge variant="outline">+{role.permissions.length - 4}</Badge>
                    ) : null}
                    {role.permissions.length === 0 ? (
                      <span className="text-xs text-muted-foreground">
                        Nenhuma permissão
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            </Card>
          ))}
          </div>

          <div className="sv-table-surface hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-56 pl-4">Perfil</TableHead>
                  <TableHead className="min-w-64">Permissões</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead className="pr-4 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {roles.map((role) => (
                  <TableRow key={role.id}>
                    <TableCell className="pl-4 align-top">
                      <div className="flex items-center gap-2">
                        {role.slug === 'admin' ? (
                          <LockKeyhole className="size-4 text-muted-foreground" />
                        ) : (
                          <ShieldCheck className="size-4 text-muted-foreground" />
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold">{role.name}</p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {role.slug}
                          </p>
                        </div>
                      </div>
                      <p className="mt-1 max-w-80 text-xs text-muted-foreground">
                        {role.description || 'Sem descrição.'}
                      </p>
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-wrap gap-1">
                        {role.permissions.slice(0, 4).map((permission) => (
                          <Badge key={permission.id} variant="muted">
                            {permission.code}
                          </Badge>
                        ))}
                        {role.permissions.length > 4 ? (
                          <Badge variant="outline">
                            +{role.permissions.length - 4}
                          </Badge>
                        ) : null}
                        {role.permissions.length === 0 ? (
                          <span className="text-xs text-muted-foreground">
                            Nenhuma permissão
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="align-top">
                      <Badge variant={role.isSystem ? 'outline' : 'secondary'}>
                        {role.isSystem ? 'Padrão' : 'Customizado'}
                      </Badge>
                    </TableCell>
                    <TableCell className="pr-4 text-right align-top">
                      {canManage ? (
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => openEditDialog(role)}
                            aria-label={`Editar ${role.name}`}
                            title="Editar perfil"
                          >
                            <Pencil className="size-4" />
                          </Button>
                          {!role.isSystem ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => {
                                setDeleteError(null);
                                setRoleToDelete(role);
                              }}
                              aria-label={`Excluir ${role.name}`}
                              title="Excluir perfil"
                              className="text-muted-foreground hover:text-red-600"
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <section>
        <div className="mb-3">
          <div className="sv-eyebrow mb-1 text-zinc-500">
            <span className="size-1.5 rounded-full bg-amber-500" />
            MATRIZ RBAC
          </div>
          <h2 className="text-sm font-bold tracking-tight text-zinc-950">
            Catálogo de permissões
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            Permissões disponíveis, agrupadas por módulo. Novos módulos serão adicionados a
            este catálogo via seed versionado.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {permissionGroups.map((group) => (
            <div
              key={group.module}
              className="sv-surface rounded-2xl p-4"
            >
              <div className="flex items-center justify-between border-b border-zinc-200/70 pb-2">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
                  {moduleLabel(group.module)}
                </p>
                <span className="sv-stencil rounded-full border border-zinc-200/80 bg-[#faf9f6] px-2 py-0.5 text-[10px] font-semibold text-zinc-600">
                  {group.permissions.length}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {group.permissions.map((permission) => (
                  <Badge key={permission.id} variant="outline" title={permission.name}>
                    {permission.code}
                  </Badge>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <RoleFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        role={editingRole}
        permissionGroups={permissionGroups}
        onSaved={handleSaved}
      />

      <Dialog
        open={Boolean(roleToDelete)}
        onOpenChange={(open) => {
          if (!open) {
            setRoleToDelete(null);
            setDeleteError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir perfil</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir o perfil{' '}
              <strong className="text-foreground">{roleToDelete?.name}</strong>? Esta ação
              não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>

          <DialogBody>
            {deleteError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {deleteError}
              </div>
            ) : null}
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRoleToDelete(null)}
              disabled={deleting}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleDelete()}
              disabled={deleting}
            >
              {deleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
              {deleting ? 'Excluindo...' : 'Excluir perfil'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
