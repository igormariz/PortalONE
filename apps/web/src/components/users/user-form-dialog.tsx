import { useEffect, useState, type FormEvent } from 'react';
import type { AdminUser, Role } from '@portalone/shared';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ApiError } from '@/lib/api';
import { getErrorMessage } from '@/lib/format';
import { createUser, updateUser } from '@/lib/resources';

type UserFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: AdminUser | null;
  roles: Role[];
  canAssignRoles: boolean;
  currentUserId: string;
  onSaved: (message: string) => void;
};

export function UserFormDialog({
  open,
  onOpenChange,
  user,
  roles,
  canAssignRoles,
  currentUserId,
  onSaved,
}: UserFormDialogProps) {
  const isEditing = Boolean(user);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selfEditing = isEditing && user?.id === currentUserId;

  useEffect(() => {
    if (!open) {
      return;
    }

    setName(user?.name ?? '');
    setEmail(user?.email ?? '');
    setPassword('');
    setRoleIds(user?.roles.map((role) => role.id) ?? []);
    setIsActive(user?.isActive ?? true);
    setError(null);
    setSubmitting(false);
  }, [open, user]);

  function toggleRole(roleId: string, checked: boolean) {
    setRoleIds((current) =>
      checked ? [...new Set([...current, roleId])] : current.filter((id) => id !== roleId),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (user) {
        await updateUser(user.id, {
          name,
          email,
          isActive,
          ...(canAssignRoles ? { roleIds } : {}),
          ...(password ? { password } : {}),
        });
        onSaved('Usuário atualizado com sucesso.');
      } else {
        await createUser({
          name,
          email,
          password,
          roleIds: canAssignRoles ? roleIds : [],
          isActive,
        });
        onSaved('Usuário criado com sucesso.');
      }

      onOpenChange(false);
    } catch (caughtError) {
      setError(
        caughtError instanceof ApiError
          ? caughtError.message
          : getErrorMessage(caughtError),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Editar usuário' : 'Novo usuário'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Atualize os dados, o status e os perfis deste usuário.'
              : 'Cadastre um usuário e defina os perfis de acesso iniciais.'}
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <form className="space-y-5" onSubmit={handleSubmit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="user-name">Nome completo</Label>
              <Input
                id="user-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                minLength={2}
                maxLength={120}
                required
              />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="user-email">E-mail</Label>
              <Input
                id="user-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="off"
                required
              />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="user-password">
                {isEditing ? 'Redefinir senha (opcional)' : 'Senha inicial'}
              </Label>
              <Input
                id="user-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                minLength={8}
                required={!isEditing}
                placeholder={isEditing ? 'Deixe em branco para manter a senha atual' : 'Mínimo de 8 caracteres'}
              />
              {isEditing ? (
                <p className="text-xs text-muted-foreground">
                  Ao redefinir a senha, todas as sessões deste usuário serão encerradas.
                </p>
              ) : null}
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border/70 p-3 sm:col-span-2">
              <div>
                <p className="text-sm font-medium">Usuário ativo</p>
                <p className="text-xs text-muted-foreground">
                  Usuários inativos não conseguem autenticar nem manter sessões.
                </p>
              </div>
              <Switch
                checked={isActive}
                onCheckedChange={setIsActive}
                disabled={selfEditing}
                aria-label="Usuário ativo"
              />
            </div>

            {selfEditing ? (
              <p className="-mt-2 text-xs text-amber-700 sm:col-span-2">
                Você não pode desativar a própria conta.
              </p>
            ) : null}
          </div>

          {canAssignRoles ? (
            <div className="space-y-3">
              <div>
                <Label>Perfis de acesso</Label>
                <p className="mt-1 text-xs text-muted-foreground">
                  As permissões efetivas são a união dos perfis selecionados.
                </p>
              </div>

              <div className="grid gap-2 rounded-lg border border-border/70 p-3 sm:grid-cols-2">
                {roles.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum perfil disponível.</p>
                ) : (
                  roles.map((role) => (
                    <label
                      key={role.id}
                      htmlFor={`user-role-${role.id}`}
                      className="flex cursor-pointer items-start gap-2.5 rounded-md p-1.5 hover:bg-muted/50"
                    >
                      <Checkbox
                        id={`user-role-${role.id}`}
                        checked={roleIds.includes(role.id)}
                        onCheckedChange={(checked) =>
                          toggleRole(role.id, checked === true)
                        }
                        className="mt-0.5"
                      />
                      <span>
                        <span className="block text-sm font-medium">{role.name}</span>
                        <span className="block font-mono text-[11px] text-muted-foreground">
                          {role.slug}
                        </span>
                      </span>
                    </label>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-border/70 bg-muted/40 p-3 text-xs text-muted-foreground">
              Seu perfil não possui <code>roles:read</code>; os perfis atuais serão
              preservados.
            </div>
          )}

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
              {submitting ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Criar usuário'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
