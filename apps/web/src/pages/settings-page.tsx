import { useCallback, useEffect, useState } from 'react';
import type { PersonCategory, VenueType } from '@portalone/shared';
import {
  Kanban,
  Loader2,
  LockKeyhole,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useCanDeleteRecords, usePermission } from '@/auth/use-permission';
import { PageHeader } from '@/components/page-header';
import { CrmSettingsPanel } from '@/components/settings/crm-settings-panel';
import { SettingFormModal } from '@/components/settings/setting-form-modal';
import { SettingsDomainShell } from '@/components/settings/settings-domain-shell';
import { WarehousesSettingsPanel } from '@/components/settings/warehouses-settings-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { StudioSlidingTabs } from '@/components/ui/studio-primitives';
import { getErrorMessage } from '@/lib/format';
import {
  deletePersonCategory,
  deleteVenueType,
  listPersonCategories,
  listVenueTypes,
} from '@/lib/resources';

type DomainTabId = 'users' | 'locations' | 'warehouse' | 'crm';
type DeleteTarget =
  | { kind: 'person-category'; item: PersonCategory }
  | { kind: 'venue-type'; item: VenueType };

const LEGACY_TAB_ALIASES: Record<string, DomainTabId> = {
  'person-categories': 'users',
  classifications: 'users',
  classificacoes: 'users',
  users: 'users',
  usuarios: 'users',
  'venue-types': 'locations',
  'venue-types-locais': 'locations',
  'tipos-de-locais': 'locations',
  'tipos-de-local': 'locations',
  locations: 'locations',
  locais: 'locations',
  armazens: 'warehouse',
  warehouses: 'warehouse',
  warehouse: 'warehouse',
  armazem: 'warehouse',
  crm: 'crm',
  'crm-kanban': 'crm',
};

const DEFAULT_SUBTABS: Record<DomainTabId, string> = {
  users: 'classifications',
  locations: 'venue-types',
  warehouse: 'warehouses',
  crm: 'stages',
};

function normalizeTabKey(value: string | null): string {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_\s]+/g, '-');
}

function resolveSettingsLocation(value: string | null): {
  tab: DomainTabId;
  subTab: string;
} {
  const key = normalizeTabKey(value);
  const tab = LEGACY_TAB_ALIASES[key] ?? 'users';

  return { tab, subTab: DEFAULT_SUBTABS[tab] };
}

export function SettingsPage() {
  const canManage = usePermission('settings:manage');
  const canDeleteRecords = useCanDeleteRecords();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const { tab, subTab } = resolveSettingsLocation(requestedTab);
  const [categories, setCategories] = useState<PersonCategory[]>([]);
  const [venueTypes, setVenueTypes] = useState<VenueType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PersonCategory | VenueType | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  useEffect(() => {
    if (requestedTab && requestedTab !== tab) {
      setSearchParams({ tab }, { replace: true });
    }
  }, [requestedTab, tab, setSearchParams]);

  function selectTab(nextTab: DomainTabId) {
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

    if (deleteTarget.kind === 'person-category') {
      await deletePersonCategory(deleteTarget.item.id);
      setNotice(`Classificação ${deleteTarget.item.name} excluída.`);
    } else {
      await deleteVenueType(deleteTarget.item.id);
      setNotice(`Tipo de local ${deleteTarget.item.name} excluído.`);
    }

    setDeleteTarget(null);
    await load();
  }

  const items =
    tab === 'users' ? categories : tab === 'locations' ? venueTypes : [];
  const settingKind =
    tab === 'users'
      ? 'person-category'
      : tab === 'locations'
        ? 'venue-type'
        : null;
  const catalogDomain =
    tab === 'users'
      ? {
          icon: Users,
          title: 'Usuários',
          description:
            'Configure classificações e parâmetros utilizados nos cadastros de pessoas e usuários.',
          tabs: [{ id: subTab, label: 'Classificações' }],
          sectionTitle: 'Classificações',
          sectionDescription:
            'Cadastre as classificações disponíveis nos cadastros de pessoas e usuários.',
          createLabel: 'Nova classificação',
        }
      : tab === 'locations'
        ? {
            icon: MapPin,
            title: 'Locais',
            description:
              'Configure os tipos e parâmetros utilizados no cadastro de locais de eventos.',
            tabs: [{ id: subTab, label: 'Tipos de locais' }],
            sectionTitle: 'Tipos de locais',
            sectionDescription:
              'Cadastre os tipos de locais disponíveis no cadastro de eventos.',
            createLabel: 'Novo tipo',
          }
        : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="PARÂMETROS DO SISTEMA"
        title="Configurações de cadastros"
        description="Gerencie parâmetros de usuários, locais, armazém e opções do CRM."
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

      <StudioSlidingTabs
        ariaLabel="Seções de configurações"
        activeTab={tab}
        onChange={selectTab}
        tabs={[
          {
            id: 'users',
            label: 'Usuários',
            icon: <Users className="size-4" />,
          },
          {
            id: 'locations',
            label: 'Locais',
            icon: <MapPin className="size-4" />,
          },
          {
            id: 'warehouse',
            label: 'Armazém',
            icon: <WarehouseIcon className="size-4" />,
          },
          {
            id: 'crm',
            label: 'CRM / Kanban',
            icon: <Kanban className="size-4" />,
          },
        ]}
      />

      {tab === 'crm' ? (
        <CrmSettingsPanel canManage={canManage} />
      ) : tab === 'warehouse' ? (
        <WarehousesSettingsPanel canManage={canManage} />
      ) : catalogDomain ? (
        <SettingsDomainShell
          domainId={tab}
          icon={catalogDomain.icon}
          title={catalogDomain.title}
          description={catalogDomain.description}
          tabs={catalogDomain.tabs}
          activeTab={subTab}
          onTabChange={() => undefined}
          sectionTitle={catalogDomain.sectionTitle}
          sectionDescription={catalogDomain.sectionDescription}
          action={
            canManage ? (
              <Button onClick={openCreate} size="sm">
                <Plus className="size-4" />
                {catalogDomain.createLabel}
              </Button>
            ) : null
          }
        >
          {loading && items.length === 0 ? (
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
                const isCategory = tab === 'users';
                const isSystem =
                  isCategory && 'isSystem' in item ? Boolean(item.isSystem) : false;

                return (
                  <article
                    key={item.id}
                    className="sv-surface sv-surface-interactive rounded-3xl p-4"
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
                      {canManage || (canDeleteRecords && !isSystem) ? (
                        <div className="flex gap-1">
                          {canManage ? (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => openEdit(item)}
                              aria-label={`Editar ${item.name}`}
                            >
                              <Pencil className="size-4" />
                            </Button>
                          ) : null}
                          {canDeleteRecords && !isSystem ? (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              data-delete-record-button="true"
                              onClick={() =>
                                setDeleteTarget(
                                  isCategory
                                    ? {
                                        kind: 'person-category',
                                        item: item as PersonCategory,
                                      }
                                    : { kind: 'venue-type', item: item as VenueType },
                                )
                              }
                              className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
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
        </SettingsDomainShell>
      ) : null}

      {settingKind ? (
        <SettingFormModal
          kind={settingKind}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          item={editingItem}
          onSaved={handleSaved}
        />
      ) : null}

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        entityLabel={
          deleteTarget?.kind === 'person-category'
            ? 'classificação'
            : 'tipo de local'
        }
        itemName={deleteTarget?.item.name ?? ''}
        itemCode={deleteTarget?.item.slug}
        onConfirm={handleDelete}
      />
    </div>
  );
}
