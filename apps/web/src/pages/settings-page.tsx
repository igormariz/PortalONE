import { useCallback, useEffect, useRef, useState } from 'react';
import type { PersonCategory, VenueType } from '@portalone/shared';
import {
  Building2,
  FileSpreadsheet,
  Kanban,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Settings2,
  Tag,
  Truck,
  UserCog,
  Users,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useCanDeleteRecords, usePermission } from '@/auth/use-permission';
import { PageHeader } from '@/components/page-header';
import { CrmSettingsPanel } from '@/components/settings/crm-settings-panel';
import { GeneralSettingsPanel } from '@/components/settings/general-settings-panel';
import { ImportsSettingsPanel } from '@/components/settings/imports/imports-settings-panel';
import { LogisticsSettingsPanel } from '@/components/settings/logistics-settings-panel';
import { ReferenceCatalogList } from '@/components/settings/reference-catalog-list';
import {
  SettingFormModal,
  type SettingKind,
} from '@/components/settings/setting-form-modal';
import { SettingsDomainShell } from '@/components/settings/settings-domain-shell';
import { UserJobFunctionsPanel } from '@/components/settings/user-job-functions-panel';
import { WarehousesSettingsPanel } from '@/components/settings/warehouses-settings-panel';
import { Button } from '@/components/ui/button';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { useValidationAlert } from '@/components/ui/floating-alert';
import { StudioSlidingTabs } from '@/components/ui/studio-primitives';
import { getErrorMessage, sortByPtBrName } from '@/lib/format';
import {
  deletePersonCategory,
  deleteVenueType,
  listPersonCategories,
  listVenueTypes,
  updatePersonCategory,
  updateVenueType,
} from '@/lib/resources';

type DomainTabId =
  | 'general'
  | 'people'
  | 'users'
  | 'locations'
  | 'warehouse'
  | 'crm'
  | 'logistics'
  | 'imports';
type SettingItem = PersonCategory | VenueType;
type DeleteTarget =
  | { kind: 'person-category'; item: PersonCategory }
  | { kind: 'venue-type'; item: VenueType };

const LEGACY_TAB_ALIASES: Record<string, DomainTabId> = {
  general: 'general',
  geral: 'general',
  operation: 'general',
  operacao: 'general',
  operacoes: 'general',
  'person-categories': 'people',
  classifications: 'people',
  classificacoes: 'people',
  people: 'people',
  pessoas: 'people',
  users: 'users',
  usuarios: 'users',
  usuario: 'users',
  user: 'users',
  'user-job-functions': 'users',
  'funcoes-e-niveis': 'users',
  funcoes: 'users',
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
  logistics: 'logistics',
  logistica: 'logistics',
  'equipe-sugerida': 'logistics',
  'team-templates': 'logistics',
  'logistics-team': 'logistics',
  equipes: 'logistics',
  imports: 'imports',
  'import-export': 'imports',
  'import/export': 'imports',
  importacoes: 'imports',
  importacao: 'imports',
  importar: 'imports',
  'central-de-importacoes': 'imports',
};

const DEFAULT_SUBTABS: Record<DomainTabId, string> = {
  general: 'operation',
  people: 'classifications',
  users: 'job-roles',
  locations: 'venue-types',
  warehouse: 'warehouses',
  crm: 'stages',
  logistics: 'team-templates',
  imports: 'warehouse',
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
  const tab = LEGACY_TAB_ALIASES[key] ?? 'general';

  return { tab, subTab: DEFAULT_SUBTABS[tab] };
}

function isPersonCategory(item: SettingItem): item is PersonCategory {
  return 'isSystem' in item;
}

export function SettingsPage() {
  const canManage = usePermission('settings:manage');
  const canDeleteRecords = useCanDeleteRecords();
  const { showValidationAlert } = useValidationAlert();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const { tab, subTab } = resolveSettingsLocation(requestedTab);
  const [categories, setCategories] = useState<PersonCategory[]>([]);
  const [venueTypes, setVenueTypes] = useState<VenueType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogKind, setDialogKind] = useState<SettingKind | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const referenceInputRef = useRef<HTMLInputElement | null>(null);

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
      setCategories(sortByPtBrName(categoryList));
      setVenueTypes(sortByPtBrName(venueTypeList));
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!editingId) {
      return;
    }

    const input = referenceInputRef.current;

    if (!input) {
      return;
    }

    input.focus();
    input.select();
  }, [editingId]);

  useEffect(() => {
    setEditingId(null);
    setEditingName('');
  }, [tab]);

  function openCreate() {
    setDialogKind(tab === 'people' ? 'person-category' : 'venue-type');
    setDialogOpen(true);
  }

  function handleCreated(created: SettingItem) {
    if (isPersonCategory(created)) {
      setCategories((current) =>
        sortByPtBrName([
          ...current.filter((item) => item.id !== created.id),
          created,
        ]),
      );
      showValidationAlert({
        tone: 'success',
        title: 'Classificação criada',
        messages: [`"${created.name}" foi adicionada.`],
      });
    } else {
      setVenueTypes((current) =>
        sortByPtBrName([
          ...current.filter((item) => item.id !== created.id),
          created,
        ]),
      );
      showValidationAlert({
        tone: 'success',
        title: 'Tipo de local criado',
        messages: [`"${created.name}" foi adicionado.`],
      });
    }

    setEditingId(null);
    setEditingName('');
    setError(null);
    setNotice(null);
  }

  function startEditing(item: SettingItem) {
    if (!canManage) {
      return;
    }

    setEditingId(item.id);
    setEditingName(item.name);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditingName('');
  }

  async function saveEditing(item: SettingItem) {
    if (!canManage || savingId) {
      return;
    }

    const isCategory = isPersonCategory(item);
    const trimmed = editingName.trim();

    if (trimmed.length < 2) {
      showValidationAlert({
        tone: 'error',
        title: 'Nome inválido',
        messages: [
          isCategory
            ? 'O nome da classificação deve ter pelo menos 2 caracteres.'
            : 'O nome do tipo de local deve ter pelo menos 2 caracteres.',
        ],
      });
      return;
    }

    if (trimmed === item.name) {
      cancelEditing();
      return;
    }

    setSavingId(item.id);
    setError(null);

    try {
      if (isCategory) {
        const updated = await updatePersonCategory(item.id, { name: trimmed });
        setCategories((current) =>
          sortByPtBrName(
            current.map((category) =>
              category.id === updated.id ? updated : category,
            ),
          ),
        );
        showValidationAlert({
          tone: 'success',
          title: 'Classificação atualizada',
          messages: [`O nome foi alterado para "${updated.name}".`],
        });
      } else {
        const updated = await updateVenueType(item.id, { name: trimmed });
        setVenueTypes((current) =>
          sortByPtBrName(
            current.map((venueType) =>
              venueType.id === updated.id ? updated : venueType,
            ),
          ),
        );
        showValidationAlert({
          tone: 'success',
          title: 'Tipo de local atualizado',
          messages: [`O nome foi alterado para "${updated.name}".`],
        });
      }
      cancelEditing();
    } catch (caughtError) {
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível salvar o nome',
        messages: [getErrorMessage(caughtError)],
      });
    } finally {
      setSavingId(null);
    }
  }

  async function toggleItem(item: SettingItem, checked: boolean) {
    if (!canManage) {
      return;
    }

    const isCategory = isPersonCategory(item);

    if (isCategory && item.isSystem && !checked) {
      return;
    }

    const previousCategories = categories;
    const previousVenueTypes = venueTypes;
    setTogglingId(item.id);
    setError(null);

    if (isCategory) {
      setCategories((current) =>
        current.map((category) =>
          category.id === item.id
            ? { ...category, isActive: checked }
            : category,
        ),
      );
    } else {
      setVenueTypes((current) =>
        current.map((venueType) =>
          venueType.id === item.id
            ? { ...venueType, isActive: checked }
            : venueType,
        ),
      );
    }

    try {
      if (isCategory) {
        const updated = await updatePersonCategory(item.id, {
          isActive: checked,
        });
        setCategories((current) =>
          sortByPtBrName(
            current.map((category) =>
              category.id === updated.id ? updated : category,
            ),
          ),
        );
      } else {
        const updated = await updateVenueType(item.id, { isActive: checked });
        setVenueTypes((current) =>
          sortByPtBrName(
            current.map((venueType) =>
              venueType.id === updated.id ? updated : venueType,
            ),
          ),
        );
      }
    } catch (caughtError) {
      if (isCategory) {
        setCategories(previousCategories);
      } else {
        setVenueTypes(previousVenueTypes);
      }
      showValidationAlert({
        tone: 'error',
        title: isCategory
          ? 'Não foi possível atualizar a classificação'
          : 'Não foi possível atualizar o tipo de local',
        messages: [getErrorMessage(caughtError)],
      });
    } finally {
      setTogglingId(null);
    }
  }

  function requestDelete(item: SettingItem) {
    if (isPersonCategory(item)) {
      setDeleteTarget({ kind: 'person-category', item });
    } else {
      setDeleteTarget({ kind: 'venue-type', item });
    }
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

  const isCategoryTab = tab === 'people';
  const sortedItems: SettingItem[] = sortByPtBrName<SettingItem>(
    isCategoryTab
      ? categories
      : tab === 'locations'
        ? venueTypes
        : [],
  );
  const catalogDomain =
    tab === 'people'
      ? {
          icon: Users,
          title: 'Pessoas',
          description:
            'Configure classificações e parâmetros utilizados no cadastro de pessoas.',
          tabs: [{ id: subTab, label: 'Classificações' }],
          sectionTitle: 'Classificações',
          sectionDescription:
            'Cadastre as classificações disponíveis no cadastro de pessoas.',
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
        description="Gerencie parâmetros gerais, pessoas, usuários, locais, armazém, opções do CRM e import/export."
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
            id: 'general',
            label: 'Geral',
            icon: <Settings2 className="size-4" />,
          },
          {
            id: 'people',
            label: 'Pessoas',
            icon: <Users className="size-4" />,
          },
          {
            id: 'users',
            label: 'Usuários',
            icon: <UserCog className="size-4" />,
          },
          {
            id: 'locations',
            label: 'Locais',
            icon: <MapPin className="size-4" />,
          },
          {
            id: 'warehouse',
            label: 'Unidades, Matriz e Filiais',
            icon: <WarehouseIcon className="size-4" />,
          },
          {
            id: 'crm',
            label: 'CRM / Kanban',
            icon: <Kanban className="size-4" />,
          },
          {
            id: 'logistics',
            label: 'Logística',
            icon: <Truck className="size-4" />,
          },
          {
            id: 'imports',
            label: 'Import/Export',
            icon: <FileSpreadsheet className="size-4" />,
          },
        ]}
      />

      {tab === 'general' ? (
        <GeneralSettingsPanel canManage={canManage} />
      ) : tab === 'users' ? (
        <UserJobFunctionsPanel canManage={canManage} />
      ) : tab === 'crm' ? (
        <CrmSettingsPanel canManage={canManage} />
      ) : tab === 'logistics' ? (
        <LogisticsSettingsPanel canManage={canManage} />
      ) : tab === 'imports' ? (
        <ImportsSettingsPanel canManage={canManage} />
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
          {loading && sortedItems.length === 0 ? (
            <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Carregando configurações...
            </div>
          ) : (
            <ReferenceCatalogList
              kind={isCategoryTab ? 'person-categories' : 'venue-types'}
              icon={isCategoryTab ? Tag : Building2}
              items={sortedItems}
              emptyMessage={
                isCategoryTab
                  ? 'Nenhuma classificação cadastrada.'
                  : 'Nenhum tipo de local cadastrado.'
              }
              canManage={canManage}
              canDeleteRecords={canDeleteRecords}
              showSystemBadge={isCategoryTab}
              canToggle={(item) =>
                !(isPersonCategory(item) && item.isSystem)
              }
              canDelete={(item) =>
                !(isPersonCategory(item) && item.isSystem)
              }
              getToggleDisabledTitle={(item) =>
                isPersonCategory(item) && item.isSystem
                  ? 'Classificações padrão do sistema não podem ser desativadas.'
                  : undefined
              }
              editingId={editingId}
              editingName={editingName}
              savingId={savingId}
              togglingId={togglingId}
              inputRef={referenceInputRef}
              onEditingNameChange={setEditingName}
              onStartEdit={startEditing}
              onCancelEdit={cancelEditing}
              onSaveEdit={(item) => void saveEditing(item)}
              onToggle={(item, checked) => void toggleItem(item, checked)}
              onDelete={requestDelete}
            />
          )}
        </SettingsDomainShell>
      ) : null}

      {dialogKind ? (
        <SettingFormModal
          kind={dialogKind}
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) setDialogKind(null);
          }}
          onCreated={handleCreated}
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
