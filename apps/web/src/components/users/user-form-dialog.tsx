import { useEffect, useState, type FormEvent } from 'react';
import {
  COMPANY_UNIT_TYPE_LABELS,
  type AdminUser,
  type Person,
  type PersonCategory,
  type Role,
  type UserJobFunction,
  type WarehouseLocation,
} from '@portalone/shared';
import { Building2, Loader2, Pencil, Phone, UserRound } from 'lucide-react';
import { useAuth } from '@/auth/auth-context';
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import { PersonFormModal } from '@/components/people/person-form-modal';
import { ProfileBadges } from '@/components/people/profile-badge';
import { PersonPicker, type PersonPickerValue } from '@/components/users/person-picker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Switch } from '@/components/ui/switch';
import { ApiError } from '@/lib/api';
import { formatCurrencyCents, getErrorMessage } from '@/lib/format';
import { formatCnpj, formatCpf, formatPhone } from '@/lib/masks';
import {
  createUser,
  getPerson,
  getUserCompanyUnits,
  listCompanyUnits,
  setUserCompanyUnits,
  updateUser,
} from '@/lib/resources';

type UserFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: AdminUser | null;
  roles: Role[];
  jobFunctions: UserJobFunction[];
  personCategories: PersonCategory[];
  canAssignRoles: boolean;
  canManagePeople: boolean;
  currentUserId: string;
  onSaved: (message: string) => void;
  onPersonUpdated?: (person: Person) => void;
};

function personDocument(person: PersonPickerValue): string {
  if (person.cpf) return `CPF ${formatCpf(person.cpf)}`;
  if (person.cnpj) return `CNPJ ${formatCnpj(person.cnpj)}`;
  return 'Documento não informado';
}

type JobFunctionGroup = {
  roleId: string;
  roleName: string;
  items: UserJobFunction[];
};

function compareRoleNamesPtBr(left: string, right: string): number {
  const primary = left.localeCompare(right, 'pt-BR', { sensitivity: 'base' });
  if (primary !== 0) {
    return primary;
  }
  return left.localeCompare(right, 'pt-BR');
}

function selectedJobFunctionIdsFromUser(user: AdminUser | null): string[] {
  return user?.jobFunctions.map((jobFunction) => jobFunction.id) ?? [];
}

export function UserFormDialog({
  open,
  onOpenChange,
  user,
  roles,
  jobFunctions,
  personCategories,
  canAssignRoles,
  canManagePeople,
  currentUserId,
  onSaved,
  onPersonUpdated,
}: UserFormDialogProps) {
  const { refreshProfile } = useAuth();
  const validation = useFormValidation();
  const isEditing = Boolean(user);
  const [linkedPerson, setLinkedPerson] = useState<PersonPickerValue | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [selectedJobFunctionIds, setSelectedJobFunctionIds] = useState<string[]>(
    () => selectedJobFunctionIdsFromUser(user),
  );
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [personEditorOpen, setPersonEditorOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<Person | null>(null);
  const [loadingPerson, setLoadingPerson] = useState(false);
  const [companyUnits, setCompanyUnits] = useState<WarehouseLocation[]>([]);
  const [unitDrafts, setUnitDrafts] = useState<
    Record<
      string,
      { canAccessWarehouse: boolean; canManageWarehouse: boolean }
    >
  >({});
  const [loadingUnits, setLoadingUnits] = useState(false);
  const [unitsError, setUnitsError] = useState<string | null>(null);

  const selfEditing = isEditing && user?.id === currentUserId;
  const collaboratorCategoryId = personCategories.find(
    (category) => category.slug === 'colaborador',
  )?.id;
  const personEditorCreating = !editingPerson;
  const primaryPhone = linkedPerson?.phones[0]?.number;

  useEffect(() => {
    if (!open) {
      return;
    }

    setLinkedPerson(user?.person ?? null);
    setEmail(user?.email ?? '');
    setPassword('');
    setRoleIds(user?.roles.map((role) => role.id) ?? []);
    setSelectedJobFunctionIds(selectedJobFunctionIdsFromUser(user));
    setIsActive(user?.isActive ?? true);
    setError(null);
    setSubmitting(false);
    setPersonEditorOpen(false);
    setEditingPerson(null);
    setLoadingPerson(false);
    setCompanyUnits([]);
    setUnitDrafts({});
    setUnitsError(null);
    if (!open) return;

    let cancelled = false;
    setLoadingUnits(true);
    void (async () => {
      try {
        const [units, userUnits] = await Promise.all([
          listCompanyUnits({ isActive: 'all', limit: 100 }),
          user
            ? getUserCompanyUnits(user.id).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setCompanyUnits(units);
        const drafts: Record<
          string,
          { canAccessWarehouse: boolean; canManageWarehouse: boolean }
        > = {};
        for (const unit of units) {
          const link = userUnits?.units.find((item) => item.unitId === unit.id);
          drafts[unit.id] = {
            canAccessWarehouse: link
              ? link.canAccessWarehouse
              : user?.companyUnits.some(
                  (item) =>
                    item.unitId === unit.id && item.canAccessWarehouse,
                ) ?? false,
            canManageWarehouse:
              link?.modulePermissions.warehouse === 'manage',
          };
        }
        setUnitDrafts(drafts);
      } catch (caughtError) {
        if (!cancelled) setUnitsError(getErrorMessage(caughtError));
      } finally {
        if (!cancelled) setLoadingUnits(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, user]);

  function updateUnitDraft(
    unitId: string,
    patchValue: Partial<{
      canAccessWarehouse: boolean;
      canManageWarehouse: boolean;
    }>,
  ) {
    setUnitDrafts((current) => {
      const previous = current[unitId] ?? {
        canAccessWarehouse: false,
        canManageWarehouse: false,
      };
      const next = { ...previous, ...patchValue };
      if (next.canManageWarehouse) next.canAccessWarehouse = true;
      return { ...current, [unitId]: next };
    });
  }

  function buildUnitsPayload() {
    const units = companyUnits
      .filter((unit) => unitDrafts[unit.id]?.canAccessWarehouse)
      .map((unit) => ({
        unitId: unit.id,
        canAccessWarehouse: true,
        modulePermissions: unitDrafts[unit.id]?.canManageWarehouse
          ? { warehouse: 'manage' }
          : {},
      }));
    return { units };
  }

  function toggleRole(roleId: string, checked: boolean) {
    setRoleIds((current) =>
      checked ? [...new Set([...current, roleId])] : current.filter((id) => id !== roleId),
    );
  }

  const knownJobFunctions = (() => {
    const byId = new Map<string, UserJobFunction>();

    for (const jobFunction of jobFunctions) {
      byId.set(jobFunction.id, jobFunction);
    }

    for (const jobFunction of user?.jobFunctions ?? []) {
      byId.set(jobFunction.id, jobFunction);
    }

    return Array.from(byId.values());
  })();

  const linkedJobFunctionIds = new Set(
    user?.jobFunctions.map((jobFunction) => jobFunction.id) ?? [],
  );

  const jobFunctionGroups: JobFunctionGroup[] = (() => {
    const groups = new Map<string, JobFunctionGroup>();

    for (const jobFunction of knownJobFunctions) {
      if (
        !((jobFunction.isActive && jobFunction.roleIsActive) ||
          linkedJobFunctionIds.has(jobFunction.id))
      ) {
        continue;
      }

      const group = groups.get(jobFunction.roleId) ?? {
        roleId: jobFunction.roleId,
        roleName: jobFunction.roleName,
        items: [],
      };
      group.items.push(jobFunction);
      groups.set(jobFunction.roleId, group);
    }

    return Array.from(groups.values())
      .sort((left, right) => compareRoleNamesPtBr(left.roleName, right.roleName))
      .map((group) => ({
        ...group,
        items: [...group.items].sort((left, right) => left.level - right.level),
      }));
  })();

  function toggleJobFunction(jobFunction: UserJobFunction, checked: boolean) {
    setSelectedJobFunctionIds((current) => {
      if (!checked) {
        return current.filter((id) => id !== jobFunction.id);
      }

      const sameRoleIds = new Set(
        knownJobFunctions
          .filter((item) => item.roleId === jobFunction.roleId)
          .map((item) => item.id),
      );

      return [
        ...current.filter((id) => !sameRoleIds.has(id)),
        jobFunction.id,
      ];
    });
  }

  function selectPerson(person: PersonPickerValue | null) {
    setLinkedPerson(person);

    if (!isEditing) {
      setEmail((current) => (current.trim() ? current : (person?.email ?? '')));
    }
  }

  function openNewPerson() {
    setEditingPerson(null);
    setPersonEditorOpen(true);
  }

  async function openPersonEditor() {
    if (!linkedPerson) {
      return;
    }

    setLoadingPerson(true);
    setError(null);

    try {
      setEditingPerson(await getPerson(linkedPerson.id));
      setPersonEditorOpen(true);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoadingPerson(false);
    }
  }

  function handlePersonSaved(_message: string, savedPerson: Person) {
    setLinkedPerson(savedPerson);
    setEditingPerson(savedPerson);
    setEmail((current) => (current.trim() ? current : (savedPerson.email ?? '')));
    setPersonEditorOpen(false);
    onPersonUpdated?.(savedPerson);
    void refreshProfile();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'user-email': 'E-mail de acesso',
        'user-password': 'Senha',
      },
      custom: [
        ...(!isEditing && !linkedPerson
          ? [
              {
                message: 'Selecione a pessoa vinculada a este usuário.',
              },
            ]
          : []),
        ...(canAssignRoles && roles.length > 0 && roleIds.length === 0
          ? [
              {
                fieldId: 'user-roles',
                message: 'Selecione pelo menos um perfil de acesso.',
              },
            ]
          : []),
      ],
    });

    if (validation.showIssues(issues, { form })) {
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      let savedUserId: string;
      if (user) {
        const updated = await updateUser(user.id, {
          email,
          isActive,
          jobFunctionIds: selectedJobFunctionIds,
          ...(canAssignRoles ? { roleIds } : {}),
          ...(password ? { password } : {}),
        });
        savedUserId = updated.id;
      } else {
        const created = await createUser({
          personId: linkedPerson!.id,
          email,
          password,
          roleIds: canAssignRoles ? roleIds : [],
          jobFunctionIds: selectedJobFunctionIds,
          isActive,
        });
        savedUserId = created.id;
      }

      if (companyUnits.length > 0) {
        await setUserCompanyUnits(savedUserId, buildUnitsPayload());
      }
      onSaved(
        user
          ? 'Usuário atualizado com sucesso.'
          : 'Usuário criado com sucesso.',
      );
      onOpenChange(false);
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError, {
        form,
        fieldLabels: {
          email: 'E-mail de acesso',
          password: 'Senha',
          personId: 'Pessoa vinculada',
          roleIds: 'Perfis de acesso',
          jobFunctionIds: 'Funções do usuário',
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
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="h-[92dvh] max-w-2xl sm:h-auto">
          <DialogHeader>
            <DialogTitle>{isEditing ? 'Editar usuário' : 'Novo usuário'}</DialogTitle>
            <DialogDescription>
              {isEditing
                ? 'Os dados pessoais pertencem à Pessoa vinculada. Aqui você gerencia apenas o acesso ao sistema.'
                : 'Vincule uma Pessoa existente e defina os dados de acesso ao sistema.'}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
            noValidate
          >
            <DialogBody className="space-y-6">
              {error ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              ) : null}

                <section className="space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold">
                      Pessoa vinculada <span className="text-destructive">*</span>
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Nome, documentos, contatos e endereço ficam no cadastro da Pessoa.
                    </p>
                  </div>

                  {isEditing ? (
                    linkedPerson ? (
                      <div className="rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 gap-3">
                            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-amber-50 text-amber-700">
                              <UserRound className="size-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold">
                                {linkedPerson.displayName}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {personDocument(linkedPerson)}
                              </p>
                              <ProfileBadges
                                isPf={linkedPerson.isPf}
                                isPj={linkedPerson.isPj}
                                className="mt-1.5"
                              />
                              {primaryPhone ? (
                                <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                                  <Phone className="size-3.5" />
                                  {formatPhone(primaryPhone)}
                                </p>
                              ) : null}
                            </div>
                          </div>

                          {canManagePeople ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => void openPersonEditor()}
                              disabled={loadingPerson}
                            >
                              {loadingPerson ? (
                                <Loader2 className="size-4 animate-spin" />
                              ) : (
                                <Pencil className="size-4" />
                              )}
                              <span className="hidden sm:inline">Editar dados pessoais</span>
                              <span className="sm:hidden">Editar</span>
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Pessoa vinculada não encontrada.
                      </p>
                    )
                  ) : (
                    <PersonPicker
                      selected={linkedPerson}
                      onSelect={(person) => selectPerson(person)}
                      onCreatePerson={canManagePeople ? openNewPerson : undefined}
                      disabled={submitting}
                    />
                  )}
                </section>

                <section className="space-y-4 border-t border-border/70 pt-5">
                  <div>
                    <h3 className="text-sm font-semibold">Acesso ao sistema</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Dados exclusivos de autenticação e autorização.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2 sm:col-span-2">
                      <Label htmlFor="user-email">E-mail de acesso (login)</Label>
                      <Input
                        id="user-email"
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        autoComplete="off"
                        required
                      />
                      <p className="text-xs text-muted-foreground">
                        Pode ser diferente do e-mail de contato da Pessoa.
                      </p>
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
                        placeholder={
                          isEditing
                            ? 'Deixe em branco para manter a senha atual'
                            : 'Mínimo de 8 caracteres'
                        }
                      />
                      {isEditing ? (
                        <p className="text-xs text-muted-foreground">
                          Ao redefinir a senha, todas as sessões deste usuário serão encerradas.
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5 sm:col-span-2">
                      <div>
                        <p className="text-sm font-medium">Usuário ativo</p>
                        <p className="text-xs text-muted-foreground">
                          Usuários inativos não autenticam nem mantêm sessões.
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
                      <p className="text-xs text-amber-700 sm:col-span-2">
                        Você não pode desativar a própria conta.
                      </p>
                    ) : null}
                  </div>
                </section>

                <section className="space-y-4 border-t border-border/70 pt-5">
                  <div>
                    <h3 className="text-sm font-semibold">Funções do usuário</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Marque as funções do usuário (no máximo um nível por cargo).
                      Funções inativas já vinculadas são preservadas, mas não podem
                      ser atribuídas a novos usuários.
                    </p>
                  </div>

                  {jobFunctionGroups.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-4 text-xs leading-5 text-muted-foreground">
                      Nenhuma função cadastrada ainda. Cadastre em Configurações →
                      Usuários → Funções e níveis.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {jobFunctionGroups.map((group) => (
                        <div
                          key={group.roleId}
                          data-user-job-function-group={group.roleId}
                          data-role-name={group.roleName}
                          className="space-y-2"
                        >
                          <h4 className="text-xs font-bold tracking-wider text-zinc-500 uppercase">
                            {group.roleName}
                          </h4>
                          <div className="divide-y divide-zinc-200/70 overflow-hidden rounded-2xl border border-zinc-200/80 bg-[#faf9f6]">
                            {group.items.map((jobFunction) => {
                              const checked = selectedJobFunctionIds.includes(
                                jobFunction.id,
                              );

                              return (
                                <label
                                  key={jobFunction.id}
                                  htmlFor={`user-job-function-${jobFunction.id}`}
                                  data-user-job-function-option="true"
                                  data-job-function-id={jobFunction.id}
                                  data-job-role-id={jobFunction.roleId}
                                  data-job-function-level={jobFunction.level}
                                  className="flex min-h-14 cursor-pointer items-start gap-3 px-3.5 py-3 transition-colors hover:bg-white/70"
                                >
                                  <Checkbox
                                    id={`user-job-function-${jobFunction.id}`}
                                    checked={checked}
                                    onCheckedChange={(value) =>
                                      toggleJobFunction(
                                        jobFunction,
                                        value === true,
                                      )
                                    }
                                    disabled={submitting}
                                    className="mt-0.5"
                                  />
                                  <span className="min-w-0 flex-1">
                                    <span className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-sm font-medium text-zinc-900">
                                        {jobFunction.roleName} · Nível{' '}
                                        {jobFunction.level}
                                      </span>
                                      {!jobFunction.isActive ? (
                                        <Badge
                                          variant="muted"
                                          className="px-2 py-0 text-[10px]"
                                        >
                                          Inativa
                                        </Badge>
                                      ) : null}
                                      {jobFunction.isActive &&
                                      !jobFunction.roleIsActive ? (
                                        <Badge
                                          variant="muted"
                                          className="px-2 py-0 text-[10px]"
                                        >
                                          Cargo inativo
                                        </Badge>
                                      ) : null}
                                    </span>
                                    <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">
                                      Cachê fixo{' '}
                                      {formatCurrencyCents(
                                        jobFunction.fixedFeeCents,
                                      )}{' '}
                                      · Adicional viagem{' '}
                                      {formatCurrencyCents(
                                        jobFunction.travelExtraCents,
                                      )}
                                    </span>
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="space-y-4 border-t border-border/70 pt-5">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                      <Building2 className="size-4 text-amber-600" />
                      Unidades, Matriz e Filiais (permissões por local)
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Escolha em quais unidades este usuário pode entrar e quais
                      pode gerenciar no Armazém.
                    </p>
                  </div>

                  {unitsError ? (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                      {unitsError}
                    </div>
                  ) : null}

                  {loadingUnits ? (
                    <div className="flex min-h-20 items-center justify-center gap-2 text-xs text-muted-foreground">
                      <Loader2 className="size-4 animate-spin text-amber-600" />
                      Carregando unidades...
                    </div>
                  ) : companyUnits.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-4 text-xs leading-5 text-muted-foreground">
                      Nenhuma unidade cadastrada. Cadastre em Configurações →
                      Unidades, Matriz e Filiais.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {companyUnits.map((unit) => {
                        const draft = unitDrafts[unit.id] ?? {
                          canAccessWarehouse: false,
                          canManageWarehouse: false,
                        };
                        return (
                          <article
                            key={unit.id}
                            className="min-w-0 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3"
                          >
                            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-zinc-900">
                                  {unit.name}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {COMPANY_UNIT_TYPE_LABELS[unit.unitType]} ·{' '}
                                  {unit.addressSummary}
                                </p>
                              </div>
                              <div className="flex flex-wrap gap-1">
                                <Badge variant="outline">
                                  {COMPANY_UNIT_TYPE_LABELS[unit.unitType]}
                                </Badge>
                                {unit.hasWarehouse ? (
                                  <Badge variant="success">Armazém</Badge>
                                ) : (
                                  <Badge variant="muted">Sem armazém</Badge>
                                )}
                                {!unit.isActive ? (
                                  <Badge variant="muted">Inativa</Badge>
                                ) : null}
                              </div>
                            </div>
                            {unit.hasWarehouse ? (
                              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                                  <Checkbox
                                    checked={draft.canAccessWarehouse}
                                    onCheckedChange={(checked) =>
                                      updateUnitDraft(unit.id, {
                                        canAccessWarehouse: checked === true,
                                        canManageWarehouse:
                                          checked === true
                                            ? draft.canManageWarehouse
                                            : false,
                                      })
                                    }
                                    disabled={submitting}
                                  />
                                  Acessa o Armazém
                                </label>
                                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                                  <Checkbox
                                    checked={draft.canManageWarehouse}
                                    onCheckedChange={(checked) =>
                                      updateUnitDraft(unit.id, {
                                        canManageWarehouse: checked === true,
                                      })
                                    }
                                    disabled={
                                      submitting || !draft.canAccessWarehouse
                                    }
                                  />
                                  Gerencia o Armazém
                                </label>
                              </div>
                            ) : (
                              <p className="mt-2 text-xs text-muted-foreground">
                                Esta unidade não opera como armazém.
                              </p>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>

                {canAssignRoles ? (
                  <section className="space-y-3 border-t border-border/70 pt-5">
                    <div>
                      <h3 className="text-sm font-semibold">Perfis de acesso</h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        As permissões efetivas são a união dos perfis selecionados.
                      </p>
                    </div>

                    <div
                      id="user-roles"
                      tabIndex={-1}
                      className="grid gap-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3 outline-none sm:grid-cols-2"
                    >
                      {roles.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          Nenhum perfil disponível.
                        </p>
                      ) : (
                        roles.map((role) => (
                          <label
                            key={role.id}
                            htmlFor={`user-role-${role.id}`}
                            className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-md p-1.5 hover:bg-muted/50"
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
                  </section>
                ) : (
                  <div className="rounded-lg border border-border/70 bg-muted/40 p-3 text-xs text-muted-foreground">
                    Seu perfil não possui <code>roles:read</code>; os perfis atuais serão
                    preservados.
                  </div>
                )}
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
                {submitting
                  ? 'Salvando...'
                  : isEditing
                    ? 'Salvar alterações'
                    : 'Criar usuário'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <PersonFormModal
        open={personEditorOpen}
        onOpenChange={setPersonEditorOpen}
        person={editingPerson}
        categories={personCategories}
        suggestedCategoryId={
          personEditorCreating ? collaboratorCategoryId : undefined
        }
        onSaved={handlePersonSaved}
      />
    </>
  );
}
