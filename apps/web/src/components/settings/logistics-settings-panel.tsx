import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  type LogisticsTeamTemplate,
  type LogisticsTeamTemplateItem,
  type LogisticsTeamTemplateScope,
  type LogisticsTeamTemplatesCatalogResponse,
} from '@portalone/shared';
import {
  AlertTriangle,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Truck,
  UsersRound,
  Wrench,
} from 'lucide-react';
import { useCanDeleteRecords } from '@/auth/use-permission';
import { SettingsDomainShell } from '@/components/settings/settings-domain-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useValidationAlert } from '@/components/ui/floating-alert';
import {
  getErrorMessage,
  sortByPtBrName,
} from '@/lib/format';
import { digitsOnly } from '@/lib/masks';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  deleteLogisticsTeamTemplate,
  getLogisticsTeamTemplatesCatalog,
  upsertLogisticsTeamTemplate,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type DraftTemplateItem = {
  key: string;
  scope: LogisticsTeamTemplateScope;
  jobRoleId: string | null;
  jobFunctionId: string | null;
  minLevel: number | null;
  quantity: number;
  label: string;
};

const LOGISTICS_TEMPLATE_SUBTABS = [{ id: 'team-templates', label: 'Equipe sugerida' }];

function ScopeBadge({ scope }: { scope: LogisticsTeamTemplateScope }) {
  const technical = scope === 'TECHNICAL_EXECUTION';
  return (
    <span
      data-template-scope-badge={scope}
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] leading-3 font-semibold whitespace-normal',
        technical
          ? 'border-blue-200/80 bg-blue-50 text-blue-700'
          : 'border-amber-200/80 bg-amber-50 text-amber-900',
      )}
    >
      {technical ? (
        <Wrench className="size-3 shrink-0" />
      ) : (
        <UsersRound className="size-3 shrink-0" />
      )}
      {technical ? 'Equipe de execução' : 'Definir equipe'}
    </span>
  );
}

function draftKeyFor(item: {
  scope: LogisticsTeamTemplateScope;
  jobRoleId: string | null;
  jobFunctionId: string | null;
  minLevel: number | null;
}): string {
  return item.scope === 'TECHNICAL_EXECUTION'
    ? `T:${item.jobRoleId ?? ''}:${item.minLevel ?? 0}`
    : `R:${item.jobFunctionId ?? ''}:${item.minLevel ?? 0}`;
}

function draftFromTemplateItem(item: LogisticsTeamTemplateItem): DraftTemplateItem {
  return {
    key: `saved:${item.id}`,
    scope: item.scope,
    jobRoleId: item.jobRoleId,
    jobFunctionId: item.jobFunctionId,
    minLevel: item.minLevel,
    quantity: item.quantity,
    label: item.label,
  };
}

function sortTemplates(templates: LogisticsTeamTemplate[]): LogisticsTeamTemplate[] {
  return [...templates].sort(
    (left, right) =>
      left.eventTypeName.localeCompare(right.eventTypeName, 'pt-BR', {
        sensitivity: 'base',
      }) ||
      left.eventComplexityName.localeCompare(
        right.eventComplexityName,
        'pt-BR',
        { sensitivity: 'base' },
      ),
  );
}

function formatTemplateItemSummary(item: DraftTemplateItem): string {
  return `${item.label} · ${item.quantity}un`;
}

export function LogisticsSettingsPanel({
  canManage,
}: {
  canManage: boolean;
}) {
  const canDeleteRecords = useCanDeleteRecords();
  const { showValidationAlert } = useValidationAlert();
  const [templates, setTemplates] = useState<LogisticsTeamTemplate[]>([]);
  const [eventTypes, setEventTypes] = useState<
    LogisticsTeamTemplatesCatalogResponse['eventTypes']
  >([]);
  const [eventComplexities, setEventComplexities] = useState<
    LogisticsTeamTemplatesCatalogResponse['eventComplexities']
  >([]);
  const [jobRoles, setJobRoles] = useState<
    LogisticsTeamTemplatesCatalogResponse['jobRoles']
  >([]);
  const [jobFunctions, setJobFunctions] = useState<
    LogisticsTeamTemplatesCatalogResponse['jobFunctions']
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedEventTypeId, setSelectedEventTypeId] = useState('');
  const [selectedComplexityId, setSelectedComplexityId] = useState('');
  const [draftItems, setDraftItems] = useState<DraftTemplateItem[]>([]);
  const [draftDirty, setDraftDirty] = useState(false);
  const [formRoleId, setFormRoleId] = useState('');
  const [formLevel, setFormLevel] = useState('');
  const [formQuantity, setFormQuantity] = useState('1');
  const [saving, setSaving] = useState(false);
  const [deletingTemplate, setDeletingTemplate] =
    useState<LogisticsTeamTemplate | null>(null);
  const draftDirtyRef = useRef(false);
  const selectedPairRef = useRef({ eventTypeId: '', complexityId: '' });

  function markDraftDirty(next: boolean) {
    draftDirtyRef.current = next;
    setDraftDirty(next);
  }

  const applyCatalog = useCallback(
    (data: LogisticsTeamTemplatesCatalogResponse) => {
      setTemplates(sortTemplates(data.templates));
      setEventTypes(data.eventTypes);
      setEventComplexities(data.eventComplexities);
      setJobRoles(sortByPtBrName(data.jobRoles));
      setJobFunctions(data.jobFunctions);
    },
    [],
  );

  const selectPair = useCallback(
    (
      eventTypeId: string,
      complexityId: string,
      sourceTemplates: LogisticsTeamTemplate[],
    ) => {
      selectedPairRef.current = {
        eventTypeId,
        complexityId,
      };
      setSelectedEventTypeId(eventTypeId);
      setSelectedComplexityId(complexityId);
      const template = sourceTemplates.find(
        (item) =>
          item.eventTypeId === eventTypeId &&
          item.eventComplexityId === complexityId,
      );
      setDraftItems(template ? template.items.map(draftFromTemplateItem) : []);
      markDraftDirty(false);
    },
    [],
  );

  useEffect(() => {
    let active = true;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getLogisticsTeamTemplatesCatalog();
        if (!active) return;
        applyCatalog(data);
        const initialEventType =
          data.eventTypes.find(
            (item) => item.isActive && item.name === 'Casamento',
          ) ??
          data.eventTypes.find((item) => item.isActive) ??
          data.eventTypes[0];
        const initialComplexity =
          data.eventComplexities.find(
            (item) => item.isActive && item.name === 'Média',
          ) ??
          data.eventComplexities.find((item) => item.isActive) ??
          data.eventComplexities[0];
        if (initialEventType && initialComplexity) {
          selectPair(
            initialEventType.id,
            initialComplexity.id,
            data.templates,
          );
        }
      } catch (caught) {
        if (!active) return;
        setError(getErrorMessage(caught));
      } finally {
        if (active) setLoading(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [applyCatalog, selectPair]);

  const refreshSilently = useCallback(async () => {
    try {
      const data = await getLogisticsTeamTemplatesCatalog();
      applyCatalog(data);
      const pair = selectedPairRef.current;
      if (!draftDirtyRef.current && pair.eventTypeId && pair.complexityId) {
        const template = data.templates.find(
          (item) =>
            item.eventTypeId === pair.eventTypeId &&
            item.eventComplexityId === pair.complexityId,
        );
        setDraftItems(
          template ? template.items.map(draftFromTemplateItem) : [],
        );
      }
    } catch {
      // SSE refresh is best effort; next action retries.
    }
  }, [applyCatalog]);

  useRealtimeSubscription({
    domains: ['settings'],
    debounceMs: 200,
    onEvent: () => {
      void refreshSilently();
    },
  });

  const activeEventTypes = useMemo(
    () => eventTypes.filter((item) => item.isActive || item.id === selectedEventTypeId),
    [eventTypes, selectedEventTypeId],
  );
  const activeComplexities = useMemo(
    () =>
      eventComplexities.filter(
        (item) => item.isActive || item.id === selectedComplexityId,
      ),
    [eventComplexities, selectedComplexityId],
  );
  const selectableRoles = useMemo(
    () =>
      jobRoles.filter(
        (role) => role.isActive || role.id === formRoleId,
      ),
    [jobRoles, formRoleId],
  );
  const selectedRole = useMemo(
    () => jobRoles.find((role) => role.id === formRoleId) ?? null,
    [jobRoles, formRoleId],
  );
  const selectedRoleFunctions = useMemo(
    () =>
      jobFunctions
        .filter(
          (fn) =>
            fn.roleId === formRoleId &&
            fn.isActive &&
            fn.roleIsActive,
        )
        .sort((left, right) => left.level - right.level),
    [jobFunctions, formRoleId],
  );
  const availableLevels = useMemo(() => {
    const levels = new Set<number>();
    for (const fn of selectedRoleFunctions) {
      levels.add(fn.level);
    }
    return [...levels].sort((left, right) => left - right);
  }, [selectedRoleFunctions]);

  const selectedTemplate = useMemo(
    () =>
      templates.find(
        (item) =>
          item.eventTypeId === selectedEventTypeId &&
          item.eventComplexityId === selectedComplexityId,
      ) ?? null,
    [templates, selectedEventTypeId, selectedComplexityId],
  );

  function handleEventTypeChange(eventTypeId: string) {
    selectPair(eventTypeId, selectedComplexityId, templates);
  }

  function handleComplexityChange(complexityId: string) {
    selectPair(selectedEventTypeId, complexityId, templates);
  }

  function handleRoleChange(roleId: string) {
    setFormRoleId(roleId);
    setError(null);
    const role = jobRoles.find((item) => item.id === roleId) ?? null;
    if (!role) {
      setFormLevel('');
      return;
    }
    const functions = jobFunctions
      .filter(
        (fn) =>
          fn.roleId === roleId && fn.isActive && fn.roleIsActive,
      )
      .sort((left, right) => left.level - right.level);
    setFormLevel(
      role.isTechnicalExecution
        ? ''
        : functions[0]
          ? String(functions[0].level)
          : '',
    );
  }

  function handleAddItem() {
    if (!canManage) return;
    setError(null);
    const role = selectedRole;
    if (!role) {
      setError('Selecione um cargo / função para adicionar à equipe sugerida.');
      return;
    }
    const quantity = Number(digitsOnly(formQuantity) || '0');
    if (!Number.isInteger(quantity) || quantity < 1) {
      setError('Informe uma quantidade maior ou igual a 1.');
      return;
    }

    if (role.isTechnicalExecution) {
      const minLevel = formLevel ? Number(formLevel) : null;
      if (
        minLevel !== null &&
        !availableLevels.includes(minLevel)
      ) {
        setError('Selecione um nível válido para o cargo técnico.');
        return;
      }
      const key = draftKeyFor({
        scope: 'TECHNICAL_EXECUTION',
        jobRoleId: role.id,
        jobFunctionId: null,
        minLevel,
      });
      if (
        draftItems.some(
          (item) =>
            item.scope === 'TECHNICAL_EXECUTION' &&
            item.jobRoleId === role.id &&
            (item.minLevel ?? 0) === (minLevel ?? 0),
        )
      ) {
        setError('Este cargo técnico e nível já foram adicionados.');
        return;
      }
      const label =
        minLevel !== null ? `${role.name} Nível ${minLevel}+` : role.name;
      setDraftItems((current) => [
        ...current,
        {
          key: `new:${key}`,
          scope: 'TECHNICAL_EXECUTION',
          jobRoleId: role.id,
          jobFunctionId: null,
          minLevel,
          quantity,
          label,
        },
      ]);
      markDraftDirty(true);
      setFormQuantity('1');
      setNotice(null);
      return;
    }

    const level = formLevel ? Number(formLevel) : null;
    if (level === null) {
      setError('Selecione o nível da função.');
      return;
    }
    const jobFunction =
      selectedRoleFunctions.find((fn) => fn.level === level) ?? null;
    if (!jobFunction) {
      setError('A função selecionada não possui este nível ativo.');
      return;
    }
    if (
      draftItems.some(
        (item) =>
          item.scope === 'REGULAR' &&
          item.jobFunctionId === jobFunction.id,
      )
    ) {
      setError('Esta função e nível já foram adicionados.');
      return;
    }
    const label = `${role.name} Nível ${jobFunction.level}`;
    setDraftItems((current) => [
      ...current,
      {
        key: `new:${draftKeyFor({
          scope: 'REGULAR',
          jobRoleId: null,
          jobFunctionId: jobFunction.id,
          minLevel: jobFunction.level,
        })}`,
        scope: 'REGULAR',
        jobRoleId: null,
        jobFunctionId: jobFunction.id,
        minLevel: jobFunction.level,
        quantity,
        label,
      },
    ]);
    markDraftDirty(true);
    setFormQuantity('1');
    setNotice(null);
  }

  function handleDraftQuantityChange(key: string, value: string) {
    if (!canManage) return;
    const digits = digitsOnly(value).slice(0, 3);
    const quantity = Math.max(1, Number(digits || '1'));
    setDraftItems((current) =>
      current.map((item) =>
        item.key === key ? { ...item, quantity } : item,
      ),
    );
    markDraftDirty(true);
  }

  function handleRemoveDraftItem(key: string) {
    if (!canManage) return;
    setDraftItems((current) => current.filter((item) => item.key !== key));
    markDraftDirty(true);
  }

  async function handleSave() {
    if (
      !canManage ||
      saving ||
      !selectedEventTypeId ||
      !selectedComplexityId
    ) {
      return;
    }
    if (draftItems.length === 0) {
      setError('Adicione ao menos um cargo ou função à equipe sugerida.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const template = await upsertLogisticsTeamTemplate({
        eventTypeId: selectedEventTypeId,
        eventComplexityId: selectedComplexityId,
        items: draftItems.map((item) =>
          item.scope === 'TECHNICAL_EXECUTION'
            ? {
                jobRoleId: item.jobRoleId,
                minLevel: item.minLevel,
                quantity: item.quantity,
              }
            : {
                jobFunctionId: item.jobFunctionId,
                minLevel: item.minLevel,
                quantity: item.quantity,
              },
        ),
      });
      setTemplates((current) =>
        sortTemplates([
          ...current.filter((item) => item.id !== template.id),
          template,
        ]),
      );
      setDraftItems(template.items.map(draftFromTemplateItem));
      markDraftDirty(false);
      setNotice(
        `Equipe sugerida de ${template.eventTypeName} · ${template.eventComplexityName} salva.`,
      );
      showValidationAlert({
        tone: 'success',
        title: 'Equipe sugerida salva',
        messages: [
          `${template.eventTypeName} · ${template.eventComplexityName} atualizada com ${template.items.length} item(ns).`,
        ],
      });
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteTemplate() {
    if (!deletingTemplate) return;
    const target = deletingTemplate;
    await deleteLogisticsTeamTemplate(target.id);
    setTemplates((current) =>
      current.filter((item) => item.id !== target.id),
    );
    if (
      selectedPairRef.current.eventTypeId === target.eventTypeId &&
      selectedPairRef.current.complexityId === target.eventComplexityId
    ) {
      setDraftItems([]);
      markDraftDirty(false);
    }
    setDeletingTemplate(null);
    setNotice(
      `Equipe sugerida de ${target.eventTypeName} · ${target.eventComplexityName} excluída.`,
    );
  }

  const selectedEventTypeName =
    eventTypes.find((item) => item.id === selectedEventTypeId)?.name ?? '';
  const selectedComplexityName =
    eventComplexities.find((item) => item.id === selectedComplexityId)?.name ??
    '';

  return (
    <SettingsDomainShell
      domainId="logistics"
      icon={Truck}
      title="Logística"
      description="Configure a equipe sugerida por tipo e complexidade para orientar o dimensionamento nas equipes dos eventos."
      tabs={LOGISTICS_TEMPLATE_SUBTABS}
      activeTab="team-templates"
      onTabChange={() => undefined}
      sectionTitle="Equipe sugerida por Tipo e Complexidade"
      sectionDescription="Defina cargos, funções, níveis e quantidades planejadas para cada combinação de evento."
      beforeTabs={
        error ? (
          <div className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              {error}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="border-red-200 bg-white/70"
              onClick={() => void refreshSilently()}
            >
              <RefreshCw className="size-3.5" />
              Tentar novamente
            </Button>
          </div>
        ) : null
      }
    >
      {loading ? (
        <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin text-amber-600" />
          Carregando configurações de logística...
        </div>
      ) : (
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
          <section className="sv-surface min-w-0 space-y-4 rounded-3xl p-4 sm:p-5">
            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <Label
                  htmlFor="logistics-template-event-type"
                  className="text-xs text-zinc-600"
                >
                  Tipo de evento
                </Label>
                <Select
                  id="logistics-template-event-type"
                  data-logistics-template-event-type="true"
                  aria-label="Tipo de evento"
                  value={selectedEventTypeId}
                  onChange={(event) =>
                    handleEventTypeChange(event.target.value)
                  }
                  disabled={!canManage || saving || activeEventTypes.length === 0}
                >
                  {activeEventTypes.length === 0 ? (
                    <option value="">Nenhum tipo de evento cadastrado</option>
                  ) : null}
                  {activeEventTypes.map((eventType) => (
                    <option key={eventType.id} value={eventType.id}>
                      {eventType.name}
                      {eventType.isActive ? '' : ' (inativo)'}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label
                  htmlFor="logistics-template-complexity"
                  className="text-xs text-zinc-600"
                >
                  Complexidade do evento
                </Label>
                <Select
                  id="logistics-template-complexity"
                  data-logistics-template-complexity="true"
                  aria-label="Complexidade do evento"
                  value={selectedComplexityId}
                  onChange={(event) =>
                    handleComplexityChange(event.target.value)
                  }
                  disabled={
                    !canManage || saving || activeComplexities.length === 0
                  }
                >
                  {activeComplexities.length === 0 ? (
                    <option value="">Nenhuma complexidade cadastrada</option>
                  ) : null}
                  {activeComplexities.map((complexity) => (
                    <option key={complexity.id} value={complexity.id}>
                      {complexity.name}
                      {complexity.isActive ? '' : ' (inativa)'}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200/70 bg-[#faf9f6] px-3.5 py-2.5 text-xs text-zinc-600">
              <span className="font-semibold text-zinc-800">
                {selectedTemplate
                  ? 'Editando configuração existente'
                  : 'Nova configuração para esta combinação'}
              </span>
              {selectedEventTypeName && selectedComplexityName ? (
                <span className="text-zinc-500">
                  · {selectedEventTypeName} · {selectedComplexityName}
                </span>
              ) : null}
              {draftDirty ? (
                <span className="ml-auto inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                  Alterações não salvas
                </span>
              ) : null}
            </div>

            {canManage ? (
              <div className="min-w-0 space-y-3 rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-2xs">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-zinc-900">
                      Adicionar linha sugerida
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      O escopo é definido automaticamente pelo cargo escolhido.
                    </p>
                  </div>
                  {selectedRole ? (
                    <ScopeBadge
                      scope={
                        selectedRole.isTechnicalExecution
                          ? 'TECHNICAL_EXECUTION'
                          : 'REGULAR'
                      }
                    />
                  ) : null}
                </div>

                <div className="grid min-w-0 gap-2.5 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,0.8fr)_110px]">
                  <div className="min-w-0 space-y-1">
                    <Label
                      htmlFor="logistics-template-role"
                      className="text-[11px] text-zinc-600"
                    >
                      Cargo / Função
                    </Label>
                    <Select
                      id="logistics-template-role"
                      data-logistics-template-role="true"
                      aria-label="Cargo / Função"
                      value={formRoleId}
                      onChange={(event) =>
                        handleRoleChange(event.target.value)
                      }
                      disabled={!canManage || saving}
                    >
                      <option value="">Selecione cargo / função</option>
                      {selectableRoles.map((role) => (
                        <option key={role.id} value={role.id}>
                          {role.name}
                          {role.isTechnicalExecution
                            ? ' · Equipe de execução'
                            : ' · Definir equipe'}
                          {role.isActive ? '' : ' (inativo)'}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="min-w-0 space-y-1">
                    <Label
                      htmlFor="logistics-template-level"
                      className="text-[11px] text-zinc-600"
                    >
                      Nível
                      {selectedRole?.isTechnicalExecution
                        ? ' (opcional)'
                        : ''}
                    </Label>
                    <Select
                      id="logistics-template-level"
                      data-logistics-template-level="true"
                      aria-label="Nível"
                      value={formLevel}
                      onChange={(event) => setFormLevel(event.target.value)}
                      disabled={
                        !canManage ||
                        saving ||
                        !selectedRole ||
                        (selectedRoleFunctions.length === 0 &&
                          !selectedRole.isTechnicalExecution)
                      }
                    >
                      {selectedRole?.isTechnicalExecution ? (
                        <option value="">Sem nível mínimo</option>
                      ) : (
                        <option value="">Selecione o nível</option>
                      )}
                      {availableLevels.map((level) => (
                        <option key={level} value={String(level)}>
                          Nível {level}
                        </option>
                      ))}
                    </Select>
                    {selectedRole && !selectedRole.isTechnicalExecution && availableLevels.length === 0 ? (
                      <p className="text-[10px] text-amber-800">
                        Cadastre uma função ativa para este cargo antes de usá-lo.
                      </p>
                    ) : null}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <Label
                      htmlFor="logistics-template-quantity"
                      className="text-[11px] text-zinc-600"
                    >
                      Quantidade
                    </Label>
                    <Input
                      id="logistics-template-quantity"
                      data-logistics-template-quantity="true"
                      aria-label="Quantidade"
                      value={formQuantity}
                      onChange={(event) =>
                        setFormQuantity(digitsOnly(event.target.value).slice(0, 3))
                      }
                      inputMode="numeric"
                      min={1}
                      max={999}
                      disabled={!canManage || saving}
                      className="h-11 text-sm md:h-9"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 text-[11px] leading-4 text-zinc-500">
                    {selectedRole?.isTechnicalExecution
                      ? 'Cargos técnicos aparecem somente no popup Equipe de execução.'
                      : 'Funções regulares aparecem somente no popup Definir equipe.'}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    data-logistics-template-add="true"
                    className="min-h-11 rounded-xl sm:min-h-9"
                    onClick={handleAddItem}
                    disabled={!canManage || saving || !formRoleId}
                  >
                    <Plus className="size-4" />
                    Adicionar item
                  </Button>
                </div>
              </div>
            ) : null}

            <div className="min-w-0 space-y-2.5">
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-zinc-900">
                  Itens da equipe sugerida
                </h4>
                <Badge variant="secondary">
                  {draftItems.length}{' '}
                  {draftItems.length === 1 ? 'item' : 'itens'}
                </Badge>
              </div>

              {draftItems.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-5 text-center text-xs leading-5 text-zinc-500">
                  Nenhum item configurado para esta combinação. Adicione cargos
                  técnicos ou funções regulares com quantidade planejada.
                </p>
              ) : (
                <div
                  data-logistics-template-items="true"
                  className="space-y-2"
                >
                  {draftItems.map((item) => (
                    <div
                      key={item.key}
                      data-logistics-template-row="true"
                      data-template-row-scope={item.scope}
                      data-template-row-label={item.label}
                      className="flex min-w-0 flex-wrap items-center gap-2.5 rounded-2xl border border-zinc-200/80 bg-white p-2.5 shadow-2xs sm:flex-nowrap"
                    >
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                        <ScopeBadge scope={item.scope} />
                        <span className="min-w-0 text-sm font-semibold break-words text-zinc-900">
                          {item.label}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Label
                          htmlFor={`logistics-template-qty-${item.key}`}
                          className="sr-only"
                        >
                          Quantidade de {item.label}
                        </Label>
                        <Input
                          id={`logistics-template-qty-${item.key}`}
                          data-logistics-template-item-quantity="true"
                          aria-label={`Quantidade de ${item.label}`}
                          value={String(item.quantity)}
                          onChange={(event) =>
                            handleDraftQuantityChange(
                              item.key,
                              event.target.value,
                            )
                          }
                          inputMode="numeric"
                          min={1}
                          disabled={!canManage || saving}
                          className="h-9 w-16 text-center text-xs font-semibold tabular-nums"
                        />
                        <span className="text-[11px] font-semibold text-zinc-500">
                          un
                        </span>
                        {canManage ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            data-logistics-template-remove="true"
                            aria-label={`Remover ${item.label} da equipe sugerida`}
                            onClick={() => handleRemoveDraftItem(item.key)}
                            className="text-zinc-500 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {canManage ? (
              <div className="flex min-w-0 flex-wrap items-center justify-end gap-2 border-t border-zinc-100 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 rounded-xl"
                  onClick={() => {
                    const template = templates.find(
                      (item) =>
                        item.eventTypeId === selectedEventTypeId &&
                        item.eventComplexityId === selectedComplexityId,
                    );
                    setDraftItems(
                      template
                        ? template.items.map(draftFromTemplateItem)
                        : [],
                    );
                    markDraftDirty(false);
                    setError(null);
                  }}
                  disabled={saving}
                >
                  Descartar alterações
                </Button>
                <Button
                  type="button"
                  data-logistics-template-save="true"
                  className="min-h-11 rounded-xl bg-amber-500 text-amber-950 hover:bg-amber-400"
                  onClick={() => void handleSave()}
                  disabled={saving || draftItems.length === 0}
                >
                  {saving ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : null}
                  Salvar configuração
                </Button>
              </div>
            ) : null}
          </section>

          <aside className="sv-surface min-w-0 space-y-3 rounded-3xl p-4 sm:p-5">
            <div className="flex min-w-0 items-start justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-zinc-900">
                  Configurações salvas
                </h4>
                <p className="mt-0.5 text-[11px] leading-4 text-zinc-500">
                  Clique em uma combinação para carregar e editar.
                </p>
              </div>
              <Badge variant="secondary" className="shrink-0">
                {templates.length}
              </Badge>
            </div>

            {templates.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-4 text-center text-xs leading-5 text-zinc-500">
                Nenhuma combinação configurada ainda.
              </p>
            ) : (
              <div className="min-w-0 space-y-2">
                {templates.map((template) => {
                  const active =
                    template.eventTypeId === selectedEventTypeId &&
                    template.eventComplexityId === selectedComplexityId;
                  return (
                    <div
                      key={template.id}
                      data-logistics-template-row={template.id}
                      data-logistics-template-template-id={template.id}
                      className={cn(
                        'flex min-w-0 items-start gap-1.5 rounded-2xl border p-2 transition-colors',
                        active
                          ? 'border-amber-300 bg-amber-50/70'
                          : 'border-zinc-200/80 bg-white',
                      )}
                    >
                      <button
                        type="button"
                        data-logistics-template-summary-row="true"
                        onClick={() =>
                          selectPair(
                            template.eventTypeId,
                            template.eventComplexityId,
                            templates,
                          )
                        }
                        aria-label={`Editar equipe sugerida de ${template.eventTypeName} com ${template.eventComplexityName}`}
                        className="min-w-0 flex-1 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-white/70 focus-visible:ring-2 focus-visible:ring-amber-400/50 focus-visible:outline-none"
                      >
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold break-words text-zinc-900">
                            {template.eventTypeName}
                          </span>
                          <span className="inline-flex items-center rounded-full border border-zinc-200 bg-[#faf9f6] px-2 py-0.5 text-[10px] font-semibold text-zinc-700">
                            {template.eventComplexityName}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-4 text-zinc-500">
                          {template.items.length}{' '}
                          {template.items.length === 1 ? 'item' : 'itens'}
                          {template.items.length > 0
                            ? ` · ${template.items
                                .slice(0, 2)
                                .map((item) =>
                                  formatTemplateItemSummary(
                                    draftFromTemplateItem(item),
                                  ),
                                )
                                .join(' · ')}${
                                template.items.length > 2 ? ' …' : ''
                              }`
                            : ''}
                        </p>
                      </button>
                      {canDeleteRecords ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          data-delete-record-button="true"
                          aria-label={`Excluir configuração ${template.eventTypeName} - ${template.eventComplexityName}`}
                          title="Excluir configuração"
                          onClick={() => setDeletingTemplate(template)}
                          className="shrink-0 text-zinc-500 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}

            {notice ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
                {notice}
              </div>
            ) : null}
          </aside>
        </div>
      )}

      <ConfirmDeleteDialog
        open={Boolean(deletingTemplate)}
        onOpenChange={(open) => {
          if (!open) setDeletingTemplate(null);
        }}
        entityLabel="equipe sugerida"
        itemName={
          deletingTemplate
            ? `${deletingTemplate.eventTypeName} · ${deletingTemplate.eventComplexityName}`
            : ''
        }
        onConfirm={handleDeleteTemplate}
      />
    </SettingsDomainShell>
  );
}
