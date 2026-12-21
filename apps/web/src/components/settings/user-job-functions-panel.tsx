import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  formatJobFunctionLabel,
  type UserJobFunction,
  type UserJobFunctionCreateRequest,
  type UserJobRole,
} from '@portalone/shared';
import {
  Briefcase,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserCog,
  Wrench,
} from 'lucide-react';
import { useCanDeleteRecords } from '@/auth/use-permission';
import { ReferenceCatalogList } from '@/components/settings/reference-catalog-list';
import { SettingsDomainShell } from '@/components/settings/settings-domain-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useValidationAlert } from '@/components/ui/floating-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  formatCurrencyCents,
  getErrorMessage,
  sortByPtBrName,
} from '@/lib/format';
import {
  centsFromCurrencyInput,
  currencyInputFromCents,
  digitsOnly,
} from '@/lib/masks';
import {
  createUserJobFunction,
  createUserJobRole,
  deleteUserJobFunction,
  deleteUserJobRole,
  listUserJobFunctions,
  listUserJobRoles,
  updateUserJobFunction,
  updateUserJobRole,
} from '@/lib/resources';
import { useRealtimeSubscription } from '@/lib/realtime';
import { cn } from '@/lib/utils';

type UsersSettingsTab = 'job-roles' | 'job-functions';

type JobFunctionFormState = {
  roleId: string;
  level: string;
  fixedFee: string;
  travelExtra: string;
  fixedDatesPerMonth: string;
  mission: string;
  technicalRequirements: string;
  mainResponsibilities: string;
  behavioralCompetencies: string;
  isActive: boolean;
};

function emptyJobFunctionForm(roleId = ''): JobFunctionFormState {
  return {
    roleId,
    level: '1',
    fixedFee: '',
    travelExtra: '',
    fixedDatesPerMonth: '0',
    mission: '',
    technicalRequirements: '',
    mainResponsibilities: '',
    behavioralCompetencies: '',
    isActive: true,
  };
}

function toJobFunctionForm(
  jobFunction: UserJobFunction | null,
  defaultRoleId = '',
): JobFunctionFormState {
  if (!jobFunction) {
    return emptyJobFunctionForm(defaultRoleId);
  }

  return {
    roleId: jobFunction.roleId,
    level: String(jobFunction.level),
    fixedFee: currencyInputFromCents(jobFunction.fixedFeeCents),
    travelExtra: currencyInputFromCents(jobFunction.travelExtraCents),
    fixedDatesPerMonth: String(jobFunction.fixedDatesPerMonth),
    mission: jobFunction.mission,
    technicalRequirements: jobFunction.technicalRequirements,
    mainResponsibilities: jobFunction.mainResponsibilities,
    behavioralCompetencies: jobFunction.behavioralCompetencies,
    isActive: jobFunction.isActive,
  };
}

function JobRoleFormDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (role: UserJobRole) => void;
}) {
  const [name, setName] = useState('');
  const [isTechnicalExecution, setIsTechnicalExecution] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setName('');
    setIsTechnicalExecution(false);
    setError(null);
    setSubmitting(false);
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const trimmed = name.trim();

    if (trimmed.length < 2) {
      setError('O nome do cargo deve ter pelo menos 2 caracteres.');
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const created = await createUserJobRole({
        name: trimmed,
        isTechnicalExecution,
      });
      onCreated(created);
      onOpenChange(false);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Novo cargo</DialogTitle>
          <DialogDescription>
            Informe o nome e defina se o cargo compõe a Equipe de execução. O
            cadastro será criado ativo e organizado em ordem alfabética.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
          noValidate
        >
          <DialogBody className="space-y-4">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="job-role-name">Nome *</Label>
              <Input
                id="job-role-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ex.: Técnico de LED"
                maxLength={120}
                required
                autoFocus
                disabled={submitting}
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
              <div className="min-w-0">
                <Label
                  htmlFor="job-role-technical"
                  className="text-sm font-medium"
                >
                  Técnico de execução
                </Label>
                <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                  Habilita este cargo para ser vinculado na Equipe de execução
                  dos eventos.
                </p>
              </div>
              <Switch
                id="job-role-technical"
                checked={isTechnicalExecution}
                onCheckedChange={setIsTechnicalExecution}
                disabled={submitting}
                data-job-role-technical-switch="true"
                aria-label="Técnico de execução"
              />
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
              {submitting ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function JobFunctionFormDialog({
  open,
  onOpenChange,
  jobFunction,
  roles,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobFunction: UserJobFunction | null;
  roles: UserJobRole[];
  onSaved: (message: string) => void;
}) {
  const { showValidationAlert } = useValidationAlert();
  const [form, setForm] = useState<JobFunctionFormState>(() =>
    toJobFunctionForm(jobFunction),
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    const defaultRoleId = roles.find((role) => role.isActive)?.id ?? '';
    setForm(toJobFunctionForm(jobFunction, defaultRoleId));
    setError(null);
    setSubmitting(false);
  }, [open, jobFunction, roles]);

  function patch(patchValue: Partial<JobFunctionFormState>) {
    setForm((current) => ({ ...current, ...patchValue }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const level = Number(digitsOnly(form.level));
    const fixedDatesPerMonth = Number(digitsOnly(form.fixedDatesPerMonth) || 0);
    const fixedFeeCents = centsFromCurrencyInput(form.fixedFee) ?? 0;
    const travelExtraCents = centsFromCurrencyInput(form.travelExtra) ?? 0;
    const issues: string[] = [];

    if (!form.roleId) {
      issues.push('Selecione o cargo da função.');
    }
    if (!Number.isInteger(level) || level < 1) {
      issues.push('Informe um nível maior ou igual a 1.');
    }
    if (fixedFeeCents < 0) {
      issues.push('O cachê fixo não pode ser negativo.');
    }
    if (travelExtraCents < 0) {
      issues.push('O adicional de viagem não pode ser negativo.');
    }
    if (!Number.isInteger(fixedDatesPerMonth) || fixedDatesPerMonth < 0) {
      issues.push('As datas fixas por mês não podem ser negativas.');
    }

    if (issues.length > 0) {
      showValidationAlert({
        tone: 'error',
        title: 'Revise os dados da função',
        messages: issues,
      });
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const payload: UserJobFunctionCreateRequest = {
        roleId: form.roleId,
        level,
        fixedFeeCents,
        travelExtraCents,
        fixedDatesPerMonth,
        mission: form.mission.trim(),
        technicalRequirements: form.technicalRequirements.trim(),
        mainResponsibilities: form.mainResponsibilities.trim(),
        behavioralCompetencies: form.behavioralCompetencies.trim(),
        isActive: form.isActive,
      };

      if (jobFunction) {
        await updateUserJobFunction(jobFunction.id, payload);
        onSaved('Função atualizada com sucesso.');
      } else {
        await createUserJobFunction(payload);
        onSaved('Função criada com sucesso.');
      }

      onOpenChange(false);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  const selectableRoles = roles.filter(
    (role) => role.isActive || role.id === jobFunction?.roleId,
  );
  const roleOptions = selectableRoles.map((role) => ({
    value: role.id,
    label: `${role.name}${role.isActive ? '' : ' (inativo)'}`,
    searchText: `${role.name} ${role.slug}`,
  }));

  if (
    jobFunction &&
    !roleOptions.some((option) => option.value === jobFunction.roleId)
  ) {
    roleOptions.push({
      value: jobFunction.roleId,
      label: `${jobFunction.roleName}${
        jobFunction.roleIsActive ? '' : ' (inativo)'
      }`,
      searchText: `${jobFunction.roleName} ${jobFunction.roleSlug}`,
    });
  }

  const title = jobFunction ? 'Editar função' : 'Nova função';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[92dvh] max-w-2xl sm:h-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Defina cargo, nível, valores e requisitos da função de usuário.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
          noValidate
        >
          <DialogBody className="space-y-5">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}

            <section className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="job-function-role">Cargo *</Label>
                  <SearchableSelect
                    id="job-function-role"
                    value={form.roleId || null}
                    onChange={(value) => patch({ roleId: value ?? '' })}
                    options={roleOptions}
                    placeholder="Selecione o cargo"
                    searchPlaceholder="Buscar cargo..."
                    emptyMessage="Nenhum cargo ativo disponível."
                    disabled={submitting}
                    aria-label="Cargo *"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="job-function-level">Nível *</Label>
                  <Input
                    id="job-function-level"
                    value={form.level}
                    onChange={(event) =>
                      patch({ level: digitsOnly(event.target.value).slice(0, 4) })
                    }
                    inputMode="numeric"
                    placeholder="Ex.: 1"
                    disabled={submitting}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="job-function-fixed-fee">
                    Cachê fixo por data
                  </Label>
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                      R$
                    </span>
                    <Input
                      id="job-function-fixed-fee"
                      value={form.fixedFee}
                      onChange={(event) =>
                        patch({ fixedFee: event.target.value })
                      }
                      inputMode="numeric"
                      placeholder="0,00"
                      className="pl-10"
                      disabled={submitting}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="job-function-travel-extra">
                    Adicional viagem
                  </Label>
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                      R$
                    </span>
                    <Input
                      id="job-function-travel-extra"
                      value={form.travelExtra}
                      onChange={(event) =>
                        patch({ travelExtra: event.target.value })
                      }
                      inputMode="numeric"
                      placeholder="0,00"
                      className="pl-10"
                      disabled={submitting}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="job-function-fixed-dates">
                    Datas fixas/mês
                  </Label>
                  <Input
                    id="job-function-fixed-dates"
                    value={form.fixedDatesPerMonth}
                    onChange={(event) =>
                      patch({
                        fixedDatesPerMonth: digitsOnly(
                          event.target.value,
                        ).slice(0, 3),
                      })
                    }
                    inputMode="numeric"
                    placeholder="0"
                    disabled={submitting}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3 sm:col-span-2">
                  <div>
                    <p className="text-sm font-medium">Função ativa</p>
                    <p className="text-xs text-muted-foreground">
                      Funções inativas não podem ser atribuídas a novos
                      usuários, mas permanecem nos vínculos existentes.
                    </p>
                  </div>
                  <Switch
                    checked={form.isActive}
                    onCheckedChange={(checked) => patch({ isActive: checked })}
                    disabled={submitting}
                    aria-label="Função ativa"
                  />
                </div>
              </div>
            </section>

            <section className="space-y-4 border-t border-border/70 pt-4">
              <div className="space-y-2">
                <Label htmlFor="job-function-mission">Missão</Label>
                <Textarea
                  id="job-function-mission"
                  rows={3}
                  maxLength={5000}
                  value={form.mission}
                  onChange={(event) => patch({ mission: event.target.value })}
                  disabled={submitting}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="job-function-technical">
                  Requisitos técnicos
                </Label>
                <Textarea
                  id="job-function-technical"
                  rows={3}
                  maxLength={5000}
                  value={form.technicalRequirements}
                  onChange={(event) =>
                    patch({ technicalRequirements: event.target.value })
                  }
                  disabled={submitting}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="job-function-responsibilities">
                  Responsabilidades principais
                </Label>
                <Textarea
                  id="job-function-responsibilities"
                  rows={3}
                  maxLength={5000}
                  value={form.mainResponsibilities}
                  onChange={(event) =>
                    patch({ mainResponsibilities: event.target.value })
                  }
                  disabled={submitting}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="job-function-behavioral">
                  Competências comportamentais
                </Label>
                <Textarea
                  id="job-function-behavioral"
                  rows={3}
                  maxLength={5000}
                  value={form.behavioralCompetencies}
                  onChange={(event) =>
                    patch({ behavioralCompetencies: event.target.value })
                  }
                  disabled={submitting}
                />
              </div>
            </section>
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
              {submitting ? 'Salvando...' : 'Salvar função'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UserJobFunctionsPanel({
  canManage,
}: {
  canManage: boolean;
}) {
  const canDeleteRecords = useCanDeleteRecords();
  const { showValidationAlert } = useValidationAlert();
  const [activeTab, setActiveTab] = useState<UsersSettingsTab>('job-roles');
  const [roles, setRoles] = useState<UserJobRole[]>([]);
  const [jobFunctions, setJobFunctions] = useState<UserJobFunction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [roleDialogOpen, setRoleDialogOpen] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [editingRoleName, setEditingRoleName] = useState('');
  const [editingRoleTechnical, setEditingRoleTechnical] = useState(false);
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);
  const [togglingRoleId, setTogglingRoleId] = useState<string | null>(null);
  const [roleDeleteTarget, setRoleDeleteTarget] = useState<UserJobRole | null>(
    null,
  );
  const roleInputRef = useRef<HTMLInputElement | null>(null);

  const [functionDialogOpen, setFunctionDialogOpen] = useState(false);
  const [editingFunction, setEditingFunction] =
    useState<UserJobFunction | null>(null);
  const [deleteFunctionTarget, setDeleteFunctionTarget] =
    useState<UserJobFunction | null>(null);
  const [togglingFunctionId, setTogglingFunctionId] = useState<string | null>(
    null,
  );

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);

    try {
      const [roleList, functionList] = await Promise.all([
        listUserJobRoles(),
        listUserJobFunctions(),
      ]);
      setRoles(sortByPtBrName(roleList));
      setJobFunctions(functionList);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useRealtimeSubscription({
    domains: ['settings'],
    debounceMs: 200,
    onEvent: () => {
      void load(true);
    },
  });

  useEffect(() => {
    if (!editingRoleId) {
      return;
    }

    const input = roleInputRef.current;
    if (!input) {
      return;
    }

    input.focus();
    input.select();
  }, [editingRoleId]);

  useEffect(() => {
    setEditingRoleId(null);
    setEditingRoleName('');
    setEditingRoleTechnical(false);
  }, [activeTab]);

  async function refreshFunctions() {
    try {
      setJobFunctions(await listUserJobFunctions());
    } catch (caught) {
      setError(getErrorMessage(caught));
    }
  }

  function handleRoleCreated(created: UserJobRole) {
    setRoles((current) =>
      sortByPtBrName([
        ...current.filter((item) => item.id !== created.id),
        created,
      ]),
    );
    setError(null);
    showValidationAlert({
      tone: 'success',
      title: 'Cargo criado',
      messages: [`"${created.name}" foi adicionado.`],
    });
  }

  function startEditingRole(role: UserJobRole) {
    if (!canManage) {
      return;
    }

    setEditingRoleId(role.id);
    setEditingRoleName(role.name);
    setEditingRoleTechnical(role.isTechnicalExecution);
  }

  function cancelEditingRole() {
    setEditingRoleId(null);
    setEditingRoleName('');
    setEditingRoleTechnical(false);
  }

  async function saveRoleEditing(role: UserJobRole) {
    if (!canManage || savingRoleId) {
      return;
    }

    const trimmed = editingRoleName.trim();
    const nameChanged = trimmed !== role.name;
    const technicalChanged =
      editingRoleTechnical !== role.isTechnicalExecution;

    if (trimmed.length < 2) {
      showValidationAlert({
        tone: 'error',
        title: 'Nome inválido',
        messages: ['O nome do cargo deve ter pelo menos 2 caracteres.'],
      });
      return;
    }

    if (!nameChanged && !technicalChanged) {
      cancelEditingRole();
      return;
    }

    setSavingRoleId(role.id);
    setError(null);

    try {
      const updated = await updateUserJobRole(role.id, {
        ...(nameChanged ? { name: trimmed } : {}),
        ...(technicalChanged
          ? { isTechnicalExecution: editingRoleTechnical }
          : {}),
      });
      setRoles((current) =>
        sortByPtBrName(
          current.map((item) => (item.id === updated.id ? updated : item)),
        ),
      );
      setJobFunctions((current) =>
        current.map((jobFunction) =>
          jobFunction.roleId === updated.id
            ? {
                ...jobFunction,
                roleName: updated.name,
                roleSlug: updated.slug,
                roleIsActive: updated.isActive,
                roleIsSystem: updated.isSystem,
                label: formatJobFunctionLabel(updated.name, jobFunction.level),
              }
            : jobFunction,
        ),
      );
      cancelEditingRole();
      showValidationAlert({
        tone: 'success',
        title: 'Cargo atualizado',
        messages: [
          nameChanged
            ? `O nome foi alterado para "${updated.name}".`
            : updated.isTechnicalExecution
              ? `"${updated.name}" foi marcado como Técnico de execução.`
              : `"${updated.name}" deixou de ser Técnico de execução.`,
        ],
      });
    } catch (caught) {
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível salvar o cargo',
        messages: [getErrorMessage(caught)],
      });
    } finally {
      setSavingRoleId(null);
    }
  }

  async function toggleRole(role: UserJobRole, checked: boolean) {
    if (!canManage || togglingRoleId) {
      return;
    }

    if (role.isSystem && !checked) {
      return;
    }

    const previousRoles = roles;
    const previousFunctions = jobFunctions;
    setTogglingRoleId(role.id);
    setError(null);
    setRoles((current) =>
      current.map((item) =>
        item.id === role.id ? { ...item, isActive: checked } : item,
      ),
    );
    setJobFunctions((current) =>
      current.map((jobFunction) =>
        jobFunction.roleId === role.id
          ? { ...jobFunction, roleIsActive: checked }
          : jobFunction,
      ),
    );

    try {
      const updated = await updateUserJobRole(role.id, { isActive: checked });
      setRoles((current) =>
        sortByPtBrName(
          current.map((item) => (item.id === updated.id ? updated : item)),
        ),
      );
      showValidationAlert({
        tone: 'success',
        title: 'Status atualizado',
        messages: [
          checked
            ? `"${updated.name}" foi reativado.`
            : `"${updated.name}" foi desativado.`,
        ],
      });
    } catch (caught) {
      setRoles(previousRoles);
      setJobFunctions(previousFunctions);
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível atualizar o cargo',
        messages: [getErrorMessage(caught)],
      });
    } finally {
      setTogglingRoleId(null);
    }
  }

  function openCreateFunction() {
    setEditingFunction(null);
    setFunctionDialogOpen(true);
  }

  function openEditFunction(jobFunction: UserJobFunction) {
    setEditingFunction(jobFunction);
    setFunctionDialogOpen(true);
  }

  async function handleFunctionSaved(message: string) {
    setError(null);
    await refreshFunctions();
    showValidationAlert({
      tone: 'success',
      title: 'Função de usuário salva',
      messages: [message],
    });
  }

  async function handleToggleFunction(
    jobFunction: UserJobFunction,
    checked: boolean,
  ) {
    if (!canManage || togglingFunctionId) {
      return;
    }

    const previous = jobFunctions;
    setTogglingFunctionId(jobFunction.id);
    setError(null);
    setJobFunctions((current) =>
      current.map((item) =>
        item.id === jobFunction.id ? { ...item, isActive: checked } : item,
      ),
    );

    try {
      const updated = await updateUserJobFunction(jobFunction.id, {
        isActive: checked,
      });
      setJobFunctions((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      showValidationAlert({
        tone: 'success',
        title: 'Status atualizado',
        messages: [
          checked
            ? `"${updated.label}" foi reativada.`
            : `"${updated.label}" foi desativada. Os vínculos existentes foram preservados.`,
        ],
      });
    } catch (caught) {
      setJobFunctions(previous);
      const message = getErrorMessage(caught);
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível atualizar a função',
        messages: [message],
      });
    } finally {
      setTogglingFunctionId(null);
    }
  }

  const groupedRoles = sortByPtBrName(
    Array.from(
      jobFunctions
        .reduce((map, jobFunction) => {
          const existing = map.get(jobFunction.roleId) ?? {
            id: jobFunction.roleId,
            name: jobFunction.roleName,
            items: [] as UserJobFunction[],
          };
          existing.items.push(jobFunction);
          map.set(jobFunction.roleId, existing);
          return map;
        }, new Map<string, { id: string; name: string; items: UserJobFunction[] }>())
        .values(),
    ).map((group) => ({
      ...group,
      items: [...group.items].sort((left, right) => left.level - right.level),
    })),
  );

  const sortedRoles = sortByPtBrName(roles);
  const isRolesTab = activeTab === 'job-roles';

  return (
    <SettingsDomainShell
      domainId="users"
      icon={UserCog}
      title="Usuários"
      description="Configure cargos, funções, níveis e valores utilizados nos usuários da operação."
      tabs={[
        { id: 'job-roles', label: 'Cargos' },
        { id: 'job-functions', label: 'Funções e níveis' },
      ]}
      activeTab={activeTab}
      onTabChange={(nextTab) => setActiveTab(nextTab as UsersSettingsTab)}
      sectionTitle={isRolesTab ? 'Cargos' : 'Funções de usuários'}
      sectionDescription={
        isRolesTab
          ? 'Cadastre os cargos utilizados nas funções e níveis de usuários.'
          : 'Organize as funções por cargo e nível, com cachê fixo, adicional de viagem e requisitos.'
      }
      action={
        canManage ? (
          isRolesTab ? (
            <Button
              type="button"
              onClick={() => setRoleDialogOpen(true)}
              size="sm"
            >
              <Plus className="size-4" />
              Novo cargo
            </Button>
          ) : (
            <Button type="button" onClick={openCreateFunction} size="sm">
              <Plus className="size-4" />
              Nova função
            </Button>
          )
        ) : null
      }
      beforeTabs={
        error ? (
          <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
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
        ) : null
      }
    >
      {isRolesTab ? (
        loading && sortedRoles.length === 0 ? (
          <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Carregando cargos...
          </div>
        ) : (
          <ReferenceCatalogList
            kind="user-job-roles"
            icon={Briefcase}
            items={sortedRoles}
            emptyMessage="Nenhum cargo cadastrado."
            canManage={canManage}
            canDeleteRecords={canDeleteRecords}
            showSystemBadge
            systemBadgeTitle="Cargo padrão do sistema"
            canToggle={(role) => !role.isSystem}
            canDelete={(role) => !role.isSystem}
            getToggleDisabledTitle={(role) =>
              role.isSystem
                ? 'Cargos padrão do sistema não podem ser desativados.'
                : undefined
            }
            editingId={editingRoleId}
            editingName={editingRoleName}
            savingId={savingRoleId}
            togglingId={togglingRoleId}
            inputRef={roleInputRef}
            onEditingNameChange={setEditingRoleName}
            onStartEdit={startEditingRole}
            onCancelEdit={cancelEditingRole}
            onSaveEdit={(role) => void saveRoleEditing(role)}
            onToggle={(role, checked) => void toggleRole(role, checked)}
            onDelete={setRoleDeleteTarget}
            renderBadge={(role) =>
              role.isTechnicalExecution ? (
                <span
                  data-job-role-technical-badge="true"
                  className="inline-flex max-w-full items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] leading-4 font-semibold whitespace-normal text-sky-900"
                >
                  <Wrench className="size-3 shrink-0" />
                  Técnico de execução
                </span>
              ) : null
            }
            renderEditExtra={(role) => (
              <div className="flex shrink-0 items-center gap-2 rounded-xl border border-sky-200/80 bg-sky-50/70 px-2.5 py-1.5">
                <span className="text-[11px] font-medium text-sky-950">
                  Técnico de execução
                </span>
                <Switch
                  checked={editingRoleTechnical}
                  onCheckedChange={setEditingRoleTechnical}
                  disabled={savingRoleId === role.id}
                  data-job-role-technical-switch="true"
                  aria-label="Técnico de execução"
                />
              </div>
            )}
          />
        )
      ) : loading && jobFunctions.length === 0 ? (
        <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Carregando funções de usuários...
        </div>
      ) : jobFunctions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/[0.08] bg-white p-8 text-center text-sm text-muted-foreground shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          Nenhuma função de usuário cadastrada.
        </div>
      ) : (
        <div className="min-w-0 space-y-5" data-job-functions-list="true">
          {groupedRoles.map((group) => (
            <section
              key={group.id}
              data-job-function-group={group.id}
              data-job-function-role-name={group.name}
              className="min-w-0 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold tracking-tight text-zinc-900">
                  {group.name}
                </h3>
                <Badge variant="secondary">
                  {group.items.length} função
                  {group.items.length === 1 ? '' : 'ões'}
                </Badge>
              </div>

              <div className="min-w-0 space-y-2.5">
                {group.items.map((jobFunction) => (
                  <article
                    key={jobFunction.id}
                    data-job-function-row="true"
                    data-job-function-id={jobFunction.id}
                    data-job-function-role-id={jobFunction.roleId}
                    data-job-function-role-name={jobFunction.roleName}
                    data-job-function-level={jobFunction.level}
                    className={cn(
                      'sv-surface sv-surface-interactive min-w-0 rounded-2xl p-4',
                      !jobFunction.isActive && 'opacity-70',
                    )}
                  >
                    <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-bold text-zinc-900">
                            {jobFunction.label}
                          </h4>
                          <Badge
                            variant={jobFunction.isActive ? 'success' : 'muted'}
                          >
                            {jobFunction.isActive ? 'Ativa' : 'Inativa'}
                          </Badge>
                        </div>

                        {jobFunction.mission ? (
                          <p className="line-clamp-2 text-xs leading-5 text-zinc-600">
                            {jobFunction.mission}
                          </p>
                        ) : null}

                        <div className="grid gap-2 text-xs text-zinc-600 sm:grid-cols-3">
                          <div className="min-w-0 rounded-xl border border-zinc-200/80 bg-[#faf9f6] px-3 py-2">
                            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                              Cachê fixo por data
                            </p>
                            <p className="sv-stencil mt-0.5 font-bold text-zinc-900">
                              {formatCurrencyCents(jobFunction.fixedFeeCents)}
                            </p>
                          </div>
                          <div className="min-w-0 rounded-xl border border-zinc-200/80 bg-[#faf9f6] px-3 py-2">
                            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                              Adicional viagem
                            </p>
                            <p className="sv-stencil mt-0.5 font-bold text-zinc-900">
                              {formatCurrencyCents(
                                jobFunction.travelExtraCents,
                              )}
                            </p>
                          </div>
                          <div className="min-w-0 rounded-xl border border-zinc-200/80 bg-[#faf9f6] px-3 py-2">
                            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                              Datas fixas/mês
                            </p>
                            <p className="sv-stencil mt-0.5 font-bold text-zinc-900">
                              {jobFunction.fixedDatesPerMonth}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <Switch
                          checked={jobFunction.isActive}
                          onCheckedChange={(checked) =>
                            void handleToggleFunction(jobFunction, checked)
                          }
                          disabled={
                            !canManage || togglingFunctionId === jobFunction.id
                          }
                          aria-label={`Alternar status de ${jobFunction.label}`}
                        />
                        {canManage ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => openEditFunction(jobFunction)}
                            aria-label={`Editar ${jobFunction.label}`}
                            className="text-zinc-500 hover:text-zinc-900"
                          >
                            <Pencil className="size-4" />
                          </Button>
                        ) : null}
                        {canDeleteRecords ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            data-delete-record-button="true"
                            onClick={() => setDeleteFunctionTarget(jobFunction)}
                            aria-label={`Excluir ${jobFunction.label}`}
                            className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <JobRoleFormDialog
        open={roleDialogOpen}
        onOpenChange={setRoleDialogOpen}
        onCreated={handleRoleCreated}
      />

      <JobFunctionFormDialog
        open={functionDialogOpen}
        onOpenChange={(open) => {
          setFunctionDialogOpen(open);
          if (!open) setEditingFunction(null);
        }}
        jobFunction={editingFunction}
        roles={sortedRoles}
        onSaved={(message) => void handleFunctionSaved(message)}
      />

      <ConfirmDeleteDialog
        open={Boolean(roleDeleteTarget)}
        onOpenChange={(open) => {
          if (!open) setRoleDeleteTarget(null);
        }}
        entityLabel="cargo"
        itemName={roleDeleteTarget?.name ?? ''}
        itemCode={roleDeleteTarget?.slug}
        onConfirm={async () => {
          if (!roleDeleteTarget) return;
          const target = roleDeleteTarget;
          await deleteUserJobRole(target.id);
          setRoles((current) =>
            sortByPtBrName(current.filter((item) => item.id !== target.id)),
          );
          setRoleDeleteTarget(null);
          setError(null);
          showValidationAlert({
            tone: 'success',
            title: 'Cargo excluído',
            messages: [`"${target.name}" foi excluído.`],
          });
        }}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteFunctionTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteFunctionTarget(null);
        }}
        entityLabel="função de usuário"
        itemName={deleteFunctionTarget?.label ?? ''}
        itemDetails={
          deleteFunctionTarget
            ? `${formatCurrencyCents(deleteFunctionTarget.fixedFeeCents)} · adicional viagem ${formatCurrencyCents(deleteFunctionTarget.travelExtraCents)}`
            : null
        }
        onConfirm={async () => {
          if (!deleteFunctionTarget) return;
          const label = deleteFunctionTarget.label;
          await deleteUserJobFunction(deleteFunctionTarget.id);
          setDeleteFunctionTarget(null);
          setError(null);
          await refreshFunctions();
          showValidationAlert({
            tone: 'success',
            title: 'Função excluída',
            messages: [`"${label}" foi excluída.`],
          });
        }}
      />
    </SettingsDomainShell>
  );
}
