import { useEffect, useState, type FormEvent } from 'react';
import {
  RECORDS_DELETE_PERMISSION,
  type PermissionGroupsResponse,
  type Role,
} from '@portalone/shared';
import { Loader2, LockKeyhole, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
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
import { ApiError } from '@/lib/api';
import { getErrorMessage, moduleLabel, slugify } from '@/lib/format';
import { collectFormIssues } from '@/lib/form-validation';
import { useFormValidation } from '@/hooks/use-form-validation';
import { createRole, updateRole } from '@/lib/resources';

type RoleFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: Role | null;
  permissionGroups: PermissionGroupsResponse['groups'];
  onSaved: (message: string) => void;
};

export function RoleFormDialog({
  open,
  onOpenChange,
  role,
  permissionGroups,
  onSaved,
}: RoleFormDialogProps) {
  const isEditing = Boolean(role);
  const isAdminRole = role?.slug === 'admin';
  const validation = useFormValidation();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [selectedPermissionIds, setSelectedPermissionIds] = useState<Set<string>>(
    new Set(),
  );
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setName(role?.name ?? '');
    setSlug(role?.slug ?? '');
    setDescription(role?.description ?? '');
    setSelectedPermissionIds(
      new Set(role?.permissions.map((permission) => permission.id) ?? []),
    );
    setSlugTouched(Boolean(role));
    setError(null);
    setSubmitting(false);
  }, [open, role]);

  const allPermissions = permissionGroups.flatMap((group) => group.permissions);
  const recordsDeletePermission =
    allPermissions.find(
      (permission) => permission.code === RECORDS_DELETE_PERMISSION,
    ) ?? null;
  const mandatoryAdminPermissionIds = allPermissions
    .filter((permission) => permission.code !== RECORDS_DELETE_PERMISSION)
    .map((permission) => permission.id);
  const regularPermissionGroups = permissionGroups
    .map((group) => ({
      ...group,
      permissions: group.permissions.filter(
        (permission) => permission.code !== RECORDS_DELETE_PERMISSION,
      ),
    }))
    .filter((group) => group.permissions.length > 0);

  const recordsDeleteEnabled = recordsDeletePermission
    ? selectedPermissionIds.has(recordsDeletePermission.id)
    : false;

  const effectiveSelectedIds = isAdminRole
    ? new Set([
        ...mandatoryAdminPermissionIds,
        ...(recordsDeletePermission && recordsDeleteEnabled
          ? [recordsDeletePermission.id]
          : []),
      ])
    : selectedPermissionIds;

  function handleNameChange(value: string) {
    setName(value);
    if (!isEditing && !slugTouched) {
      setSlug(slugify(value));
    }
  }

  function togglePermission(permissionId: string, checked: boolean) {
    setSelectedPermissionIds((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(permissionId);
      } else {
        next.delete(permissionId);
      }
      return next;
    });
  }

  function toggleModule(permissionIds: string[], checked: boolean) {
    setSelectedPermissionIds((current) => {
      const next = new Set(current);
      for (const permissionId of permissionIds) {
        if (checked) {
          next.add(permissionId);
        } else {
          next.delete(permissionId);
        }
      }
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'role-name': 'Nome do perfil',
        'role-slug': 'Identificador',
      },
    });

    if (validation.showIssues(issues, { form })) {
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      if (role) {
        const finalPermissionIds = isAdminRole
          ? [
              ...mandatoryAdminPermissionIds,
              ...(recordsDeletePermission && recordsDeleteEnabled
                ? [recordsDeletePermission.id]
                : []),
            ]
          : [...selectedPermissionIds];
        await updateRole(role.id, {
          name,
          description,
          permissionIds: finalPermissionIds,
        });
        onSaved('Perfil atualizado com sucesso.');
      } else {
        await createRole({
          name,
          slug,
          description,
          permissionIds: [...selectedPermissionIds],
        });
        onSaved('Perfil criado com sucesso.');
      }

      onOpenChange(false);
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError, {
        form,
        fieldLabels: {
          name: 'Nome do perfil',
          slug: 'Identificador',
        },
      });
      setError(
        validationShown
          ? null
          : caughtError instanceof ApiError
            ? caughtError.message
            : getErrorMessage(caughtError),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Editar perfil' : 'Novo perfil'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Ajuste o nome, a descrição e as permissões deste perfil.'
              : 'Crie um perfil customizado e escolha as permissões que ele concede.'}
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
          onSubmit={handleSubmit}
          noValidate
        >
          <DialogBody className="space-y-5">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="role-name">Nome do perfil</Label>
                <Input
                  id="role-name"
                  value={name}
                  onChange={(event) => handleNameChange(event.target.value)}
                  minLength={2}
                  maxLength={120}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="role-slug">Identificador</Label>
                <Input
                  id="role-slug"
                  value={slug}
                  onChange={(event) => {
                    setSlug(event.target.value);
                    setSlugTouched(true);
                  }}
                  placeholder="ex.: financeiro"
                  pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                  disabled={isEditing}
                  required
                />
                <p className="text-xs text-muted-foreground">
                  {isEditing
                    ? 'O identificador não pode ser alterado.'
                    : 'Gerado a partir do nome. Use minúsculas, números e hífens.'}
                </p>
              </div>

              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="role-description">Descrição</Label>
                <Input
                  id="role-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={500}
                  placeholder="Objetivo deste perfil (opcional)"
                />
              </div>
            </div>

            {recordsDeletePermission ? (
              <div className="rounded-2xl border border-amber-300/80 bg-gradient-to-br from-amber-50/80 via-white to-red-50/40 p-4 shadow-xs">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-100/80 text-amber-800">
                      <ShieldAlert className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-zinc-950">
                          {recordsDeletePermission.name}
                        </p>
                        <Badge
                          variant={recordsDeleteEnabled ? 'destructive' : 'muted'}
                        >
                          {recordsDeleteEnabled ? 'Habilitada' : 'Desabilitada'}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs leading-5 text-zinc-600">
                        {recordsDeletePermission.description}
                      </p>
                      {isAdminRole ? (
                        <p className="mt-1.5 text-[11px] font-medium text-amber-800">
                          Esta chave de segurança é editável inclusive no perfil
                          Administrador e vale imediatamente sem precisar sair da
                          sessão.
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5 self-end sm:self-center">
                    <Label
                      htmlFor="role-records-delete-toggle"
                      className="cursor-pointer text-xs font-semibold text-zinc-700"
                    >
                      {recordsDeleteEnabled ? 'Ativo' : 'Bloqueado'}
                    </Label>
                    <Switch
                      id="role-records-delete-toggle"
                      checked={recordsDeleteEnabled}
                      onCheckedChange={(checked) =>
                        togglePermission(
                          recordsDeletePermission.id,
                          checked === true,
                        )
                      }
                      aria-label={recordsDeletePermission.name}
                    />
                  </div>
                </div>
              </div>
            ) : null}

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Label>Permissões por módulo</Label>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {isAdminRole
                      ? 'As demais permissões do perfil Administrador permanecem protegidas; apenas a exclusão de registros acima pode ser ligada ou desligada.'
                      : `${effectiveSelectedIds.size} de ${allPermissions.length} selecionadas`}
                  </p>
                </div>

                {isAdminRole ? (
                  <Badge variant="warning" className="gap-1">
                    <LockKeyhole className="size-3" />
                    Protegido
                  </Badge>
                ) : null}
              </div>

              <div className="max-h-80 space-y-4 overflow-y-auto rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-4">
                {regularPermissionGroups.map((group) => {
                  const groupIds = group.permissions.map((permission) => permission.id);
                  const allSelected = groupIds.every((id) => effectiveSelectedIds.has(id));

                  return (
                    <div key={group.module}>
                      <div className="flex items-center justify-between gap-3 border-b border-zinc-200/75 pb-2">
                        <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
                          {moduleLabel(group.module)}
                        </p>
                        {isAdminRole ? null : (
                          <button
                            type="button"
                            onClick={() => toggleModule(groupIds, !allSelected)}
                            className="text-[11px] font-semibold text-amber-700 hover:underline"
                          >
                            {allSelected ? 'Desmarcar módulo' : 'Marcar módulo'}
                          </button>
                        )}
                      </div>

                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {group.permissions.map((permission) => (
                          <label
                            key={permission.id}
                            htmlFor={`permission-${permission.id}`}
                            className="flex cursor-pointer items-start gap-2.5 rounded-md p-1.5 hover:bg-muted/50"
                          >
                            <Checkbox
                              id={`permission-${permission.id}`}
                              checked={effectiveSelectedIds.has(permission.id)}
                              onCheckedChange={(checked) =>
                                togglePermission(permission.id, checked === true)
                              }
                              disabled={isAdminRole}
                              className="mt-0.5"
                            />
                            <span>
                              <span className="block text-sm font-medium">
                                {permission.name}
                              </span>
                              {permission.description ? (
                                <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">
                                  {permission.description}
                                </span>
                              ) : null}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              {submitting ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Criar perfil'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
