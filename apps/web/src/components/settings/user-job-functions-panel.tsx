import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  JOB_FUNCTION_FAMILIES,
  JOB_FUNCTION_FAMILY_LABELS,
  formatJobFunctionLabel,
  type JobFunctionFamily,
  type UserJobFunction,
  type UserJobFunctionCreateRequest,
} from '@portalone/shared';
import {
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserCog,
} from 'lucide-react';
import { useCanDeleteRecords } from '@/auth/use-permission';
import { SettingsDomainShell } from '@/components/settings/settings-domain-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { useValidationAlert } from '@/components/ui/floating-alert';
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
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { formatCurrencyCents, getErrorMessage } from '@/lib/format';
import {
  centsFromCurrencyInput,
  currencyInputFromCents,
  digitsOnly,
} from '@/lib/masks';
import {
  createUserJobFunction,
  deleteUserJobFunction,
  listUserJobFunctions,
  updateUserJobFunction,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type JobFunctionFormState = {
  family: JobFunctionFamily;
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

function emptyJobFunctionForm(): JobFunctionFormState {
  return {
    family: 'COORDENADOR',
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
): JobFunctionFormState {
  if (!jobFunction) {
    return emptyJobFunctionForm();
  }

  return {
    family: jobFunction.family,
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

function JobFunctionFormDialog({
  open,
  onOpenChange,
  jobFunction,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobFunction: UserJobFunction | null;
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

    setForm(toJobFunctionForm(jobFunction));
    setError(null);
    setSubmitting(false);
  }, [open, jobFunction]);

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
        family: form.family,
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

  const title = jobFunction ? 'Editar função' : 'Nova função';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[92dvh] max-w-2xl sm:h-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {jobFunction
              ? `Atualize os dados de ${formatJobFunctionLabel(
                  jobFunction.family,
                  jobFunction.level,
                )}.`
              : 'Defina família, nível, valores e requisitos da função de usuário.'}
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
                  <Label htmlFor="job-function-family">Família *</Label>
                  <Select
                    id="job-function-family"
                    value={form.family}
                    onChange={(event) =>
                      patch({ family: event.target.value as JobFunctionFamily })
                    }
                    disabled={submitting}
                  >
                    {JOB_FUNCTION_FAMILIES.map((family) => (
                      <option key={family} value={family}>
                        {JOB_FUNCTION_FAMILY_LABELS[family]}
                      </option>
                    ))}
                  </Select>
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
  const [jobFunctions, setJobFunctions] = useState<UserJobFunction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<UserJobFunction | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserJobFunction | null>(
    null,
  );
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      setJobFunctions(await listUserJobFunctions());
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    setEditing(null);
    setDialogOpen(true);
  }

  function openEdit(jobFunction: UserJobFunction) {
    setEditing(jobFunction);
    setDialogOpen(true);
  }

  async function handleSaved(message: string) {
    setError(null);
    await load();
    showValidationAlert({
      tone: 'success',
      title: 'Função de usuário salva',
      messages: [message],
    });
  }

  async function handleToggle(
    jobFunction: UserJobFunction,
    checked: boolean,
  ) {
    if (!canManage || togglingId) {
      return;
    }

    const previous = jobFunctions;
    setTogglingId(jobFunction.id);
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
      setTogglingId(null);
    }
  }

  const groupedFamilies = JOB_FUNCTION_FAMILIES.map((family) => ({
    family,
    label: JOB_FUNCTION_FAMILY_LABELS[family],
    items: jobFunctions
      .filter((jobFunction) => jobFunction.family === family)
      .sort((left, right) => left.level - right.level),
  })).filter((group) => group.items.length > 0);

  return (
    <SettingsDomainShell
      domainId="users"
      icon={UserCog}
      title="Usuários"
      description="Configure funções, níveis e valores utilizados nos usuários da operação."
      tabs={[{ id: 'job-functions', label: 'Funções e níveis' }]}
      activeTab="job-functions"
      onTabChange={() => undefined}
      sectionTitle="Funções de usuários"
      sectionDescription="Organize as funções por família e nível, com cachê fixo, adicional de viagem e requisitos."
      action={
        canManage ? (
          <Button type="button" onClick={openCreate} size="sm">
            <Plus className="size-4" />
            Nova função
          </Button>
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
      {loading && jobFunctions.length === 0 ? (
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
          {groupedFamilies.map((group) => (
            <section
              key={group.family}
              data-job-function-group={group.family}
              className="min-w-0 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold tracking-tight text-zinc-900">
                  {group.label}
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
                    data-job-function-family={jobFunction.family}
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
                            void handleToggle(jobFunction, checked)
                          }
                          disabled={!canManage || togglingId === jobFunction.id}
                          aria-label={`Alternar status de ${jobFunction.label}`}
                        />
                        {canManage ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => openEdit(jobFunction)}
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
                            onClick={() => setDeleteTarget(jobFunction)}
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

      <JobFunctionFormDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditing(null);
        }}
        jobFunction={editing}
        onSaved={(message) => void handleSaved(message)}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        entityLabel="função de usuário"
        itemName={deleteTarget?.label ?? ''}
        itemDetails={
          deleteTarget
            ? `${formatCurrencyCents(deleteTarget.fixedFeeCents)} · adicional viagem ${formatCurrencyCents(deleteTarget.travelExtraCents)}`
            : null
        }
        onConfirm={async () => {
          if (!deleteTarget) return;
          const label = deleteTarget.label;
          await deleteUserJobFunction(deleteTarget.id);
          setDeleteTarget(null);
          setError(null);
          await load();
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
