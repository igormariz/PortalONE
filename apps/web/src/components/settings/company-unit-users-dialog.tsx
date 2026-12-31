import { useCallback, useEffect, useState } from 'react';
import type {
  CompanyUnitUsersResponse,
  CompanyUnitUsersUpdateRequest,
  WarehouseLocation,
} from '@portalone/shared';
import { Loader2, Save, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  getCompanyUnitUsers,
  setCompanyUnitUsers,
} from '@/lib/resources';

type UserDraft = {
  userId: string;
  name: string;
  email: string;
  isActive: boolean;
  canAccessWarehouse: boolean;
  canManageWarehouse: boolean;
};

function toDraft(response: CompanyUnitUsersResponse): UserDraft[] {
  return response.users.map((user) => ({
    userId: user.userId,
    name: user.name,
    email: user.email,
    isActive: user.isActive,
    canAccessWarehouse: user.linked ? user.canAccessWarehouse : false,
    canManageWarehouse: user.linked
      ? user.modulePermissions.warehouse === 'manage'
      : false,
  }));
}

export function CompanyUnitUsersDialog({
  unit,
  open,
  onOpenChange,
  canManage,
}: {
  unit: WarehouseLocation | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
}) {
  const [drafts, setDrafts] = useState<UserDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!unit) return;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const response = await getCompanyUnitUsers(unit.id);
        setDrafts(toDraft(response));
      } catch (caught) {
        if (!silent) setError(getErrorMessage(caught));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [unit],
  );

  useEffect(() => {
    if (!open || !unit) return;
    setDrafts([]);
    void load();
  }, [open, unit, load]);

  useRealtimeSubscription({
    domains: ['users', 'settings', 'warehouse'],
    enabled: open,
    onEvent: () => {
      void load(true);
    },
  });

  function updateDraft(
    userId: string,
    patchValue: Partial<Pick<UserDraft, 'canAccessWarehouse' | 'canManageWarehouse'>>,
  ) {
    setDrafts((current) =>
      current.map((item) => {
        if (item.userId !== userId) return item;
        const next = { ...item, ...patchValue };
        if (next.canManageWarehouse) next.canAccessWarehouse = true;
        return next;
      }),
    );
  }

  async function handleSave() {
    if (!unit) return;
    setSaving(true);
    setError(null);
    try {
      const input: CompanyUnitUsersUpdateRequest = {
        users: drafts
          .filter((item) => item.canAccessWarehouse)
          .map((item) => ({
            userId: item.userId,
            canAccessWarehouse: true,
            modulePermissions: item.canManageWarehouse
              ? { warehouse: 'manage' }
              : {},
          })),
      };
      await setCompanyUnitUsers(unit.id, input);
      onOpenChange(false);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[92dvh] max-w-2xl sm:h-auto sm:max-h-[90dvh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="size-4 text-amber-600" />
            Usuários e permissões
          </DialogTitle>
          <DialogDescription>
            Defina quem pode acessar a unidade{' '}
            <span className="font-medium text-foreground">{unit?.name ?? ''}</span>{' '}
            e quem pode gerenciar o armazém.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="min-h-0 space-y-3 overflow-y-auto">
          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="flex min-h-32 items-center justify-center gap-2 text-sm text-zinc-500">
              <Loader2 className="size-4 animate-spin text-amber-600" />
              Carregando usuários...
            </div>
          ) : drafts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border/70 p-4 text-sm text-muted-foreground">
              Nenhum usuário cadastrado.
            </p>
          ) : (
            <div className="space-y-2">
              {drafts.map((user) => (
                <article
                  key={user.userId}
                  className="min-w-0 rounded-2xl border border-zinc-200/80 bg-white p-3"
                >
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-zinc-950">
                        {user.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {user.email}
                      </p>
                    </div>
                    <Badge variant={user.isActive ? 'success' : 'muted'}>
                      {user.isActive ? 'Ativo' : 'Inativo'}
                    </Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={user.canAccessWarehouse}
                        onChange={(event) =>
                          updateDraft(user.userId, {
                            canAccessWarehouse: event.target.checked,
                            canManageWarehouse: event.target.checked
                              ? user.canManageWarehouse
                              : false,
                          })
                        }
                        className="size-4 accent-amber-600"
                        disabled={!canManage}
                      />
                      Acessa o Armazém
                    </label>
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={user.canManageWarehouse}
                        onChange={(event) =>
                          updateDraft(user.userId, {
                            canManageWarehouse: event.target.checked,
                          })
                        }
                        className="size-4 accent-amber-600"
                        disabled={!canManage || !user.canAccessWarehouse}
                      />
                      Gerencia o Armazém
                    </label>
                  </div>
                </article>
              ))}
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Fechar
          </Button>
          {canManage ? (
            <Button type="button" onClick={() => void handleSave()} disabled={saving || loading}>
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {saving ? 'Salvando...' : 'Salvar permissões'}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
