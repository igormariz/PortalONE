import { useCallback, useEffect, useState } from 'react';
import type { PersonCategory, VenueType } from '@portalone/shared';
import {
  Building2,
  Kanban,
  Loader2,
  LockKeyhole,
  Pencil,
  Plus,
  RefreshCw,
  Tags,
  Trash2,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { usePermission } from '@/auth/use-permission';
import { PageHeader } from '@/components/page-header';
import { CrmSettingsPanel } from '@/components/settings/crm-settings-panel';
import { SettingFormModal } from '@/components/settings/setting-form-modal';
import { WarehousesSettingsPanel } from '@/components/settings/warehouses-settings-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
import {
  deletePersonCategory,
  deleteVenueType,
  listPersonCategories,
  listVenueTypes,
} from '@/lib/resources';

type TabId = 'person-categories' | 'venue-types' | 'armazens' | 'crm';
type DeleteTarget =
  | { kind: 'person-category'; item: PersonCategory }
  | { kind: 'venue-type'; item: VenueType };

const SETTINGS_TABS: readonly TabId[] = [
  'person-categories',
  'venue-types',
  'armazens',
  'crm',
];

function resolveSettingsTab(value: string | null): TabId {
  return SETTINGS_TABS.includes(value as TabId)
    ? (value as TabId)
    : 'person-categories';
}

export function SettingsPage() {
  const canManage = usePermission('settings:manage');
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tab = resolveSettingsTab(requestedTab);
  const [categories, setCategories] = useState<PersonCategory[]>([]);
  const [venueTypes, setVenueTypes] = useState<VenueType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PersonCategory | VenueType | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (requestedTab && requestedTab !== tab) {
      setSearchParams({ tab }, { replace: true });
    }
  }, [requestedTab, tab, setSearchParams]);

  function selectTab(nextTab: TabId) {
    setSearchParams({ tab: nextTab }, { replace: true });
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [categoryList, venueTypeList] = await Promise.all([
        listPersonCategories(),
        listVenueTypes(),
      ]);
      setCategories(categoryList);
      setVenueTypes(venueTypeList);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    setEditingItem(null);
    setDialogOpen(true);
  }

  function openEdit(item: PersonCategory | VenueType) {
    setEditingItem(item);
    setDialogOpen(true);
  }

  function handleSaved(message: string) {
    setNotice(message);
    setError(null);
    setDeleteTarget(null);
    void load();
  }

  async function handleDelete() {
    if (!deleteTarget) {
      return;
    }

    setDeleting(true);
    setDeleteError(null);

    try {
      if (deleteTarget.kind === 'person-category') {
        await deletePersonCategory(deleteTarget.item.id);
        setNotice(`Classificação ${deleteTarget.item.name} excluída.`);
      } else {
        await deleteVenueType(deleteTarget.item.id);
        setNotice(`Tipo de local ${deleteTarget.item.name} excluído.`);
      }

      setDeleteTarget(null);
      await load();
    } catch (caughtError) {
      setDeleteError(getErrorMessage(caughtError));
    } finally {
      setDeleting(false);
    }
  }

  const items = tab === 'person-categories' ? categories : venueTypes;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Configurações de cadastros"
        description="Gerencie classificações, tipos de locais, armazéns e opções do CRM."
        actions={
          canManage && (tab === 'person-categories' || tab === 'venue-types') ? (
            <Button onClick={openCreate}>
              <Plus className="size-4" />
              {tab === 'person-categories' ? 'Nova classificação' : 'Novo tipo'}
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

      <div className="grid grid-cols-2 gap-2 rounded-xl border border-border/70 bg-card p-2 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => selectTab('person-categories')}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors ${
            tab === 'person-categories'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-muted'
          }`}
        >
          <Tags className="size-4" />
          Classificações
        </button>
        <button
          type="button"
          onClick={() => selectTab('venue-types')}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors ${
            tab === 'venue-types'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-muted'
          }`}
        >
          <Building2 className="size-4" />
          Tipos de Locais
        </button>
        <button
          type="button"
          onClick={() => selectTab('armazens')}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors ${
            tab === 'armazens'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-muted'
          }`}
        >
          <WarehouseIcon className="size-4" />
          Armazéns
        </button>
        <button
          type="button"
          onClick={() => selectTab('crm')}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors ${
            tab === 'crm'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-muted'
          }`}
        >
          <Kanban className="size-4" />
          CRM / Kanban
        </button>
      </div>

      {tab === 'crm' ? (
        <CrmSettingsPanel canManage={canManage} />
      ) : tab === 'armazens' ? (
        <WarehousesSettingsPanel canManage={canManage} />
      ) : loading && items.length === 0 ? (
        <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Carregando configurações...
        </div>
      ) : items.length === 0 ? (
        <Card className="items-center justify-center py-12 text-center">
          <p className="text-sm font-medium">Nenhuma configuração cadastrada</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Adicione a primeira opção para usá-la nos formulários.
          </p>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => {
            const isCategory = tab === 'person-categories';
            const isSystem =
              isCategory && 'isSystem' in item ? Boolean(item.isSystem) : false;

            return (
              <article
                key={item.id}
                className="rounded-xl border border-border/70 bg-card p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold">{item.name}</p>
                      {isSystem ? (
                        <Badge variant="outline" className="gap-1">
                          <LockKeyhole className="size-3" />
                          Padrão
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                      {item.slug}
                    </p>
                  </div>
                  <Badge variant={item.isActive ? 'success' : 'muted'}>
                    {item.isActive ? 'Ativo' : 'Inativo'}
                  </Badge>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3">
                  <span className="text-xs text-muted-foreground">
                    Ordem: {item.sortOrder}
                  </span>
                  {canManage ? (
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => openEdit(item)}
                        aria-label={`Editar ${item.name}`}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      {!isSystem ? (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(
                              isCategory
                                ? {
                                    kind: 'person-category',
                                    item: item as PersonCategory,
                                  }
                                : { kind: 'venue-type', item: item as VenueType },
                            );
                          }}
                          className="text-muted-foreground hover:text-red-600"
                          aria-label={`Excluir ${item.name}`}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <SettingFormModal
        kind={tab === 'person-categories' ? 'person-category' : 'venue-type'}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        item={editingItem}
        onSaved={handleSaved}
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir configuração</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir{' '}
              <strong className="text-foreground">{deleteTarget?.item.name}</strong>? Esta
              ação não pode ser desfeita.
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
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleDelete()}
              disabled={deleting}
            >
              {deleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
              {deleting ? 'Excluindo...' : 'Excluir'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
