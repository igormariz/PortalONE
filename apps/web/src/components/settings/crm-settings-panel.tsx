import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react';
import type {
  CrmReferenceCreateRequest,
  CrmReferenceItem,
  CrmReferenceUpdateRequest,
  CrmStage,
  CrmStageCreateRequest,
  CrmStageUpdateRequest,
} from '@portalone/shared';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Kanban,
  Layers,
  Loader2,
  LockKeyhole,
  Megaphone,
  Pencil,
  Plus,
  Tag,
  Trash2,
  TrendingDown,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useCanDeleteRecords } from '@/auth/use-permission';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useValidationAlert } from '@/components/ui/floating-alert';
import { getErrorMessage, slugify, sortByPtBrName } from '@/lib/format';
import { cn } from '@/lib/utils';
import { collectFormIssues } from '@/lib/form-validation';
import { useFormValidation } from '@/hooks/use-form-validation';
import {
  createCrmEventLine,
  createCrmEventType,
  createCrmLeadSource,
  createCrmLossReason,
  createCrmStage,
  deleteCrmEventLine,
  deleteCrmEventType,
  deleteCrmLeadSource,
  deleteCrmLossReason,
  deleteCrmStage,
  listCrmEventLinesSettings,
  listCrmEventTypesSettings,
  listCrmLeadSourcesSettings,
  listCrmLossReasonsSettings,
  listCrmStagesSettings,
  reorderCrmStages,
  updateCrmEventLine,
  updateCrmEventType,
  updateCrmLeadSource,
  updateCrmLossReason,
  updateCrmStage,
} from '@/lib/resources';

type RefKind = 'lead-sources' | 'event-lines' | 'event-types' | 'loss-reasons';
type SectionId = 'stages' | RefKind;

const SECTION_CONFIG: Record<
  RefKind,
  {
    title: string;
    singular: string;
    plural: string;
    createLabel: string;
    createTitle: string;
    createdTitle: string;
    createdMessage: (name: string) => string;
    updatedTitle: string;
    updateErrorTitle: string;
    toggleErrorTitle: string;
    invalidNameMessage: string;
    emptyMessage: string;
    placeholder: string;
    icon: LucideIcon;
  }
> = {
  'lead-sources': {
    title: 'Origens do Lead',
    singular: 'origem',
    plural: 'origens',
    createLabel: 'Nova origem',
    createTitle: 'Nova origem',
    createdTitle: 'Origem criada',
    createdMessage: (name) => `"${name}" foi adicionada.`,
    updatedTitle: 'Origem atualizada',
    updateErrorTitle: 'Não foi possível salvar o nome',
    toggleErrorTitle: 'Não foi possível atualizar a origem',
    invalidNameMessage: 'O nome da origem deve ter pelo menos 2 caracteres.',
    emptyMessage: 'Nenhuma origem cadastrada.',
    placeholder: 'Ex.: Indicação',
    icon: Megaphone,
  },
  'event-lines': {
    title: 'Linhas do Evento',
    singular: 'linha',
    plural: 'linhas',
    createLabel: 'Nova linha',
    createTitle: 'Nova linha',
    createdTitle: 'Linha criada',
    createdMessage: (name) => `"${name}" foi adicionada.`,
    updatedTitle: 'Linha atualizada',
    updateErrorTitle: 'Não foi possível salvar o nome',
    toggleErrorTitle: 'Não foi possível atualizar a linha',
    invalidNameMessage: 'O nome da linha deve ter pelo menos 2 caracteres.',
    emptyMessage: 'Nenhuma linha de evento cadastrada.',
    placeholder: 'Ex.: Casamento',
    icon: Layers,
  },
  'event-types': {
    title: 'Tipos de Evento',
    singular: 'tipo',
    plural: 'tipos',
    createLabel: 'Novo tipo',
    createTitle: 'Novo tipo de evento',
    createdTitle: 'Tipo de evento criado',
    createdMessage: (name) => `"${name}" foi adicionado.`,
    updatedTitle: 'Tipo de evento atualizado',
    updateErrorTitle: 'Não foi possível salvar o nome',
    toggleErrorTitle: 'Não foi possível atualizar o tipo de evento',
    invalidNameMessage:
      'O nome do tipo de evento deve ter pelo menos 2 caracteres.',
    emptyMessage: 'Nenhum tipo de evento cadastrado.',
    placeholder: 'Ex.: Workshop Técnico',
    icon: Tag,
  },
  'loss-reasons': {
    title: 'Motivos de Perda',
    singular: 'motivo',
    plural: 'motivos',
    createLabel: 'Novo motivo',
    createTitle: 'Novo motivo',
    createdTitle: 'Motivo criado',
    createdMessage: (name) => `"${name}" foi adicionado.`,
    updatedTitle: 'Motivo atualizado',
    updateErrorTitle: 'Não foi possível salvar o nome',
    toggleErrorTitle: 'Não foi possível atualizar o motivo',
    invalidNameMessage: 'O nome do motivo deve ter pelo menos 2 caracteres.',
    emptyMessage: 'Nenhum motivo de perda cadastrado.',
    placeholder: 'Ex.: Orçamento acima do previsto',
    icon: TrendingDown,
  },
};

const SECTIONS: Array<{ id: SectionId; label: string }> = [
  { id: 'stages', label: 'Etapas e tarefas' },
  { id: 'lead-sources', label: 'Origens' },
  { id: 'event-lines', label: 'Linhas do evento' },
  { id: 'event-types', label: 'Tipos de evento' },
  { id: 'loss-reasons', label: 'Motivos de perda' },
];

type StageFormState = {
  slug: string;
  name: string;
  color: string;
  sortOrder: string;
  stageKind: 'TRIAGE' | 'NORMAL' | 'CLOSING' | 'WON' | 'LOST';
  isActive: boolean;
  autoAdvanceOnComplete: boolean;
  autoAdvanceTrigger:
    | 'ON_OWNER_ASSIGNED'
    | 'MANUAL_COMPLETE'
    | 'ON_BUDGET_UPLOAD'
    | 'ON_BUDGET_APPROVED'
    | 'ON_SIGNED_CONTRACT_UPLOAD'
    | 'NONE';
  autoTaskEnabled: boolean;
  autoTaskTitle: string;
  autoTaskInstructions: string;
  autoTaskDeadlineDays: string;
  requireObservationToComplete: boolean;
  requireBudgetToAdvance: boolean;
  requireApprovedBudgetToAdvance: boolean;
};

function emptyStageForm(nextOrder: number): StageFormState {
  return {
    slug: '',
    name: '',
    color: '#334155',
    sortOrder: String(nextOrder),
    stageKind: 'NORMAL',
    isActive: true,
    autoAdvanceOnComplete: true,
    autoAdvanceTrigger: 'MANUAL_COMPLETE',
    autoTaskEnabled: true,
    autoTaskTitle: 'FOLLOW-UP DA ETAPA',
    autoTaskInstructions: '',
    autoTaskDeadlineDays: '4',
    requireObservationToComplete: false,
    requireBudgetToAdvance: false,
    requireApprovedBudgetToAdvance: false,
  };
}

function stageToForm(stage: CrmStage): StageFormState {
  return {
    slug: stage.slug,
    name: stage.name,
    color: stage.color,
    sortOrder: String(stage.sortOrder),
    stageKind: stage.stageKind,
    isActive: stage.isActive,
    autoAdvanceOnComplete: stage.autoAdvanceOnComplete,
    autoAdvanceTrigger: stage.autoAdvanceTrigger,
    autoTaskEnabled: stage.autoTaskEnabled,
    autoTaskTitle: stage.autoTaskTitle,
    autoTaskInstructions: stage.autoTaskInstructions ?? '',
    autoTaskDeadlineDays: String(stage.autoTaskDeadlineDays),
    requireObservationToComplete: stage.requireObservationToComplete,
    requireBudgetToAdvance: stage.requireBudgetToAdvance,
    requireApprovedBudgetToAdvance: stage.requireApprovedBudgetToAdvance,
  };
}

function StageFormDialog({
  open,
  onOpenChange,
  stage,
  nextOrder,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stage: CrmStage | null;
  nextOrder: number;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const [form, setForm] = useState<StageFormState>(() =>
    stage ? stageToForm(stage) : emptyStageForm(nextOrder),
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(stage ? stageToForm(stage) : emptyStageForm(nextOrder));
    setError(null);
    setSubmitting(false);
  }, [open, stage, nextOrder]);

  function patch(patchValue: Partial<StageFormState>) {
    setForm((current) => ({ ...current, ...patchValue }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const issues = collectFormIssues(formElement, {
      fieldLabels: {
        'stage-name': 'Nome da etapa',
        'stage-slug': 'Identificador da etapa',
        'stage-task-title': 'Título da tarefa automática',
        'stage-task-days': 'Prazo da tarefa automática',
      },
      custom: [
        ...(form.name.trim().length > 0 && form.name.trim().length < 2
          ? [
              {
                fieldId: 'stage-name',
                message: 'O nome da etapa deve ter pelo menos 2 caracteres.',
              },
            ]
          : []),
        ...(!stage &&
        form.slug.trim() &&
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim())
          ? [
              {
                fieldId: 'stage-slug',
                message:
                  'O identificador da etapa deve conter apenas letras minúsculas, números e hífens.',
              },
            ]
          : []),
        ...(form.autoTaskEnabled && !form.autoTaskTitle.trim()
          ? [
              {
                fieldId: 'stage-task-title',
                message: 'Informe o título da tarefa automática.',
              },
            ]
          : []),
        ...(form.autoTaskEnabled &&
        (Number(form.autoTaskDeadlineDays) < 1 ||
          Number(form.autoTaskDeadlineDays) > 365)
          ? [
              {
                fieldId: 'stage-task-days',
                message: 'O prazo da tarefa deve estar entre 1 e 365 dias.',
              },
            ]
          : []),
      ],
    });

    if (validation.showIssues(issues, { form: formElement })) {
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const base: CrmStageUpdateRequest = {
        name: form.name.trim(),
        color: form.color,
        sortOrder: Number(form.sortOrder || 0),
        stageKind: form.stageKind,
        isActive: form.isActive,
        autoAdvanceOnComplete: form.autoAdvanceOnComplete,
        autoAdvanceTrigger: form.autoAdvanceTrigger,
        autoTaskEnabled: form.autoTaskEnabled,
        autoTaskTitle: form.autoTaskTitle.trim(),
        autoTaskInstructions: form.autoTaskInstructions.trim() || null,
        autoTaskDeadlineDays: Number(form.autoTaskDeadlineDays || 4),
        requireObservationToComplete: form.requireObservationToComplete,
        requireBudgetToAdvance: form.requireBudgetToAdvance,
        requireApprovedBudgetToAdvance: form.requireApprovedBudgetToAdvance,
      };

      if (stage) {
        await updateCrmStage(stage.id, base);
        onSaved('Etapa atualizada.');
      } else {
        const payload: CrmStageCreateRequest = {
          slug: form.slug.trim(),
          name: form.name.trim(),
          color: form.color,
          sortOrder: Number(form.sortOrder || 0),
          stageKind: form.stageKind,
          isActive: form.isActive,
          autoAdvanceOnComplete: form.autoAdvanceOnComplete,
          autoAdvanceTrigger: form.autoAdvanceTrigger,
          autoTaskEnabled: form.autoTaskEnabled,
          autoTaskTitle: form.autoTaskTitle.trim(),
          autoTaskInstructions: form.autoTaskInstructions.trim() || null,
          autoTaskDeadlineDays: Number(form.autoTaskDeadlineDays || 4),
          requireObservationToComplete: form.requireObservationToComplete,
          requireBudgetToAdvance: form.requireBudgetToAdvance,
          requireApprovedBudgetToAdvance: form.requireApprovedBudgetToAdvance,
        };
        await createCrmStage(payload);
        onSaved('Etapa criada.');
      }

      onOpenChange(false);
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError, {
        form: formElement,
        fieldLabels: {
          name: 'Nome da etapa',
          slug: 'Identificador da etapa',
          autoTaskTitle: 'Título da tarefa automática',
          autoTaskDeadlineDays: 'Prazo da tarefa automática',
        },
      });
      setError(
        validationShown ? null : getErrorMessage(caughtError),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[92dvh] max-w-2xl sm:h-auto">
        <DialogHeader>
          <DialogTitle>{stage ? 'Editar etapa' : 'Nova etapa'}</DialogTitle>
          <DialogDescription>
            Configure tarefa automática, travas e gatilho de avanço desta etapa.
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

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="stage-name">Nome da etapa *</Label>
                <Input
                  id="stage-name"
                  value={form.name}
                  onChange={(event) => {
                    const name = event.target.value;
                    patch({
                      name,
                      ...(stage ? {} : { slug: slugify(name) }),
                    });
                  }}
                  required
                />
              </div>

              {!stage ? (
                <div className="space-y-2">
                  <Label htmlFor="stage-slug">Identificador *</Label>
                  <Input
                    id="stage-slug"
                    value={form.slug}
                    onChange={(event) => patch({ slug: event.target.value })}
                    required
                  />
                </div>
              ) : null}

              <div className="space-y-2">
                <Label htmlFor="stage-kind">Tipo da etapa</Label>
                <Select
                  id="stage-kind"
                  value={form.stageKind}
                  onChange={(event) =>
                    patch({
                      stageKind: event.target.value as StageFormState['stageKind'],
                    })
                  }
                >
                  <option value="TRIAGE">Triagem</option>
                  <option value="NORMAL">Normal</option>
                  <option value="CLOSING">Fechamento</option>
                  <option value="WON">Ganho</option>
                  <option value="LOST">Perda</option>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="stage-order">Ordem</Label>
                <Input
                  id="stage-order"
                  type="number"
                  min={0}
                  value={form.sortOrder}
                  onChange={(event) => patch({ sortOrder: event.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="stage-color">Cor</Label>
                <div className="flex gap-2">
                  <Input
                    id="stage-color"
                    type="color"
                    value={form.color}
                    onChange={(event) => patch({ color: event.target.value })}
                    className="w-16 p-1"
                  />
                  <Input
                    value={form.color}
                    onChange={(event) => patch({ color: event.target.value })}
                    className="flex-1"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border/70 p-3">
                <span className="text-sm font-medium">Etapa ativa</span>
                <Switch
                  checked={form.isActive}
                  onCheckedChange={(checked) => patch({ isActive: checked })}
                  aria-label="Etapa ativa"
                />
              </div>
            </div>

            <section className="space-y-4 rounded-xl border border-border/70 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Avanço automático</p>
                  <p className="text-xs text-muted-foreground">
                    Move o lead para a próxima etapa quando o gatilho acontecer.
                  </p>
                </div>
                <Switch
                  checked={form.autoAdvanceOnComplete}
                  onCheckedChange={(checked) =>
                    patch({ autoAdvanceOnComplete: checked })
                  }
                  aria-label="Avanço automático habilitado"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="stage-auto-trigger">Gatilho de avanço</Label>
                <Select
                  id="stage-auto-trigger"
                  value={form.autoAdvanceTrigger}
                  onChange={(event) =>
                    patch({
                      autoAdvanceTrigger: event.target
                        .value as StageFormState['autoAdvanceTrigger'],
                    })
                  }
                  disabled={!form.autoAdvanceOnComplete}
                >
                  <option value="NONE">Nenhum</option>
                  <option value="ON_OWNER_ASSIGNED">Produtor atribuído</option>
                  <option value="MANUAL_COMPLETE">Concluir tarefa da etapa</option>
                  <option value="ON_BUDGET_UPLOAD">Orçamento anexado</option>
                  <option value="ON_BUDGET_APPROVED">Orçamento aprovado</option>
                  <option value="ON_SIGNED_CONTRACT_UPLOAD">
                    PDF do contrato assinado enviado
                  </option>
                </Select>
              </div>
            </section>

            <section className="space-y-4 rounded-xl border border-border/70 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold">Tarefa automática</p>
                  <p className="text-xs text-muted-foreground">
                    Criada ao entrar na etapa e obrigatória para avançar.
                  </p>
                </div>
                <Switch
                  checked={form.autoTaskEnabled}
                  onCheckedChange={(checked) => patch({ autoTaskEnabled: checked })}
                  aria-label="Tarefa automática habilitada"
                />
              </div>

              {form.autoTaskEnabled ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
                    <div className="space-y-2">
                      <Label htmlFor="stage-task-title">Título da tarefa</Label>
                      <Input
                        id="stage-task-title"
                        value={form.autoTaskTitle}
                        onChange={(event) =>
                          patch({ autoTaskTitle: event.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="stage-task-days">Prazo (dias)</Label>
                      <Input
                        id="stage-task-days"
                        type="number"
                        min={1}
                        max={365}
                        value={form.autoTaskDeadlineDays}
                        onChange={(event) =>
                          patch({ autoTaskDeadlineDays: event.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="stage-task-instructions">
                      Instruções / texto guia
                    </Label>
                    <Textarea
                      id="stage-task-instructions"
                      value={form.autoTaskInstructions}
                      onChange={(event) =>
                        patch({ autoTaskInstructions: event.target.value })
                      }
                      rows={5}
                      maxLength={5000}
                    />
                  </div>

                  <div className="space-y-3">
                    {[
                      {
                        key: 'requireObservationToComplete' as const,
                        label: 'Exigir observação para concluir a tarefa',
                      },
                      {
                        key: 'requireBudgetToAdvance' as const,
                        label: 'Exigir ao menos 1 orçamento anexado',
                      },
                      {
                        key: 'requireApprovedBudgetToAdvance' as const,
                        label: 'Exigir orçamento aprovado',
                      },
                    ].map((rule) => (
                      <label
                        key={rule.key}
                        className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border/70 px-3"
                      >
                        <span className="text-sm">{rule.label}</span>
                        <Switch
                          checked={form[rule.key]}
                          onCheckedChange={(checked) =>
                            patch({ [rule.key]: checked })
                          }
                          aria-label={rule.label}
                        />
                      </label>
                    ))}
                  </div>
                </>
              ) : null}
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
              {submitting ? 'Salvando...' : stage ? 'Salvar alterações' : 'Criar etapa'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ReferenceCreateDialog({
  open,
  onOpenChange,
  kind,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: RefKind;
  onCreated: (item: CrmReferenceItem) => void;
}) {
  const config = SECTION_CONFIG[kind];
  const nameInputId =
    kind === 'event-types' ? 'event-type-name' : 'reference-name';
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName('');
    setError(null);
    setSubmitting(false);
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();

    if (trimmed.length < 2) {
      setError(config.invalidNameMessage);
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const created = await createReference(kind, { name: trimmed });
      onCreated(created);
      onOpenChange(false);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{config.createTitle}</DialogTitle>
          <DialogDescription>
            Informe apenas o nome. O cadastro será criado ativo e organizado em
            ordem alfabética.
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
              <Label htmlFor={nameInputId}>Nome *</Label>
              <Input
                id={nameInputId}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={config.placeholder}
                maxLength={120}
                required
                autoFocus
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

function ReferenceCatalogList({
  kind,
  items,
  canManage,
  canDeleteRecords,
  editingId,
  editingName,
  savingId,
  togglingId,
  inputRef,
  onEditingNameChange,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onToggle,
  onDelete,
}: {
  kind: RefKind;
  items: CrmReferenceItem[];
  canManage: boolean;
  canDeleteRecords: boolean;
  editingId: string | null;
  editingName: string;
  savingId: string | null;
  togglingId: string | null;
  inputRef: RefObject<HTMLInputElement | null>;
  onEditingNameChange: (value: string) => void;
  onStartEdit: (item: CrmReferenceItem) => void;
  onCancelEdit: () => void;
  onSaveEdit: (item: CrmReferenceItem) => void;
  onToggle: (item: CrmReferenceItem, checked: boolean) => void;
  onDelete: (item: CrmReferenceItem) => void;
}) {
  const config = SECTION_CONFIG[kind];
  const Icon = config.icon;
  const isEventTypes = kind === 'event-types';

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-black/[0.08] bg-white p-8 text-center text-sm text-muted-foreground shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        {config.emptyMessage}
      </div>
    );
  }

  return (
    <div
      data-reference-list={kind}
      data-event-types-list={isEventTypes ? 'true' : undefined}
      className="rounded-2xl border border-black/[0.07] bg-white divide-y divide-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
    >
      {items.map((item) => {
        const isEditing = editingId === item.id;
        const isSaving = savingId === item.id;
        const isToggling = togglingId === item.id;

        return (
          <div
            key={item.id}
            data-reference-row="true"
            data-reference-kind={kind}
            data-reference-id={item.id}
            data-reference-name={item.name}
            data-event-type-row={isEventTypes ? 'true' : undefined}
            data-event-type-id={isEventTypes ? item.id : undefined}
            data-event-type-name={isEventTypes ? item.name : undefined}
            className={cn(
              'flex min-h-16 items-center justify-between gap-3 px-4 py-3 transition-colors',
              item.isActive ? 'bg-white' : 'bg-zinc-50/70',
            )}
          >
            {isEditing ? (
              <>
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-xl border shadow-[0_1px_2px_rgba(0,0,0,0.02)]',
                      item.isActive
                        ? 'border-amber-200/70 bg-amber-50 text-amber-700'
                        : 'border-zinc-200 bg-zinc-100 text-neutral-400',
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <Input
                    ref={inputRef}
                    id={
                      isEventTypes
                        ? `event-type-inline-${item.id}`
                        : `reference-inline-${item.id}`
                    }
                    data-reference-inline="true"
                    value={editingName}
                    onChange={(event) =>
                      onEditingNameChange(event.target.value)
                    }
                    onFocus={(event) => event.currentTarget.select()}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        event.stopPropagation();
                        onSaveEdit(item);
                      } else if (event.key === 'Escape') {
                        event.preventDefault();
                        event.stopPropagation();
                        onCancelEdit();
                      }
                    }}
                    autoFocus
                    maxLength={120}
                    disabled={isSaving}
                    aria-label={`Nome de ${item.name}`}
                    className="min-w-0 flex-1"
                  />
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    size="icon-sm"
                    onClick={() => onSaveEdit(item)}
                    disabled={isSaving}
                    aria-label={`Salvar novo nome de ${item.name}`}
                  >
                    {isSaving ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Check className="size-4" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={onCancelEdit}
                    disabled={isSaving}
                    aria-label={`Cancelar edição de ${item.name}`}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-xl border shadow-[0_1px_2px_rgba(0,0,0,0.02)]',
                      item.isActive
                        ? 'border-amber-200/70 bg-amber-50 text-amber-700'
                        : 'border-zinc-200 bg-zinc-100 text-neutral-400',
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span
                    data-reference-label="true"
                    data-event-type-label={isEventTypes ? 'true' : undefined}
                    className={cn(
                      'min-w-0 text-sm leading-5 font-semibold break-words',
                      item.isActive ? 'text-zinc-900' : 'text-neutral-400',
                    )}
                  >
                    {item.name}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Switch
                    checked={item.isActive}
                    onCheckedChange={(checked) => onToggle(item, checked)}
                    disabled={!canManage || isToggling}
                    aria-label={`Alternar status de ${item.name}`}
                    className="data-[state=checked]:bg-zinc-900 data-[state=unchecked]:bg-zinc-200"
                  />
                  {canManage ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => onStartEdit(item)}
                      aria-label={`Editar ${item.name}`}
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
                      onClick={() => onDelete(item)}
                      className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
                      aria-label={`Excluir ${item.name}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  ) : null}
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

async function createReference(
  kind: RefKind,
  input: CrmReferenceCreateRequest,
): Promise<CrmReferenceItem> {
  switch (kind) {
    case 'lead-sources':
      return createCrmLeadSource(input);
    case 'event-lines':
      return createCrmEventLine(input);
    case 'event-types':
      return createCrmEventType(input);
    case 'loss-reasons':
      return createCrmLossReason(input);
  }
}

async function updateReference(
  kind: RefKind,
  id: string,
  input: CrmReferenceUpdateRequest,
): Promise<CrmReferenceItem> {
  switch (kind) {
    case 'lead-sources':
      return updateCrmLeadSource(id, input);
    case 'event-lines':
      return updateCrmEventLine(id, input);
    case 'event-types':
      return updateCrmEventType(id, input);
    case 'loss-reasons':
      return updateCrmLossReason(id, input);
  }
}

async function deleteReference(kind: RefKind, id: string): Promise<void> {
  switch (kind) {
    case 'lead-sources':
      await deleteCrmLeadSource(id);
      return;
    case 'event-lines':
      await deleteCrmEventLine(id);
      return;
    case 'event-types':
      await deleteCrmEventType(id);
      return;
    case 'loss-reasons':
      await deleteCrmLossReason(id);
      return;
  }
}

export function CrmSettingsPanel({ canManage }: { canManage: boolean }) {
  const canDeleteRecords = useCanDeleteRecords();
  const { showValidationAlert } = useValidationAlert();
  const [section, setSection] = useState<SectionId>('stages');
  const [stages, setStages] = useState<CrmStage[]>([]);
  const [leadSources, setLeadSources] = useState<CrmReferenceItem[]>([]);
  const [eventLines, setEventLines] = useState<CrmReferenceItem[]>([]);
  const [eventTypes, setEventTypes] = useState<CrmReferenceItem[]>([]);
  const [lossReasons, setLossReasons] = useState<CrmReferenceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [stageDialogOpen, setStageDialogOpen] = useState(false);
  const [editingStage, setEditingStage] = useState<CrmStage | null>(null);
  const [refDialogOpen, setRefDialogOpen] = useState(false);
  const [editingReferenceId, setEditingReferenceId] = useState<string | null>(
    null,
  );
  const [editingReferenceName, setEditingReferenceName] = useState('');
  const [savingReferenceId, setSavingReferenceId] = useState<string | null>(
    null,
  );
  const [togglingReferenceId, setTogglingReferenceId] = useState<string | null>(
    null,
  );
  const referenceInputRef = useRef<HTMLInputElement | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { type: 'stage'; stage: CrmStage }
    | { type: 'reference'; kind: RefKind; item: CrmReferenceItem }
    | null
  >(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [stageList, sourceList, lineList, typeList, reasonList] =
        await Promise.all([
          listCrmStagesSettings(),
          listCrmLeadSourcesSettings(),
          listCrmEventLinesSettings(),
          listCrmEventTypesSettings(),
          listCrmLossReasonsSettings(),
        ]);
      setStages(stageList);
      setLeadSources(sortByPtBrName(sourceList));
      setEventLines(sortByPtBrName(lineList));
      setEventTypes(sortByPtBrName(typeList));
      setLossReasons(sortByPtBrName(reasonList));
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
    if (!editingReferenceId) {
      return;
    }

    const input = referenceInputRef.current;

    if (!input) {
      return;
    }

    input.focus();
    input.select();
  }, [editingReferenceId]);

  useEffect(() => {
    setEditingReferenceId(null);
    setEditingReferenceName('');
  }, [section]);

  function handleSaved(message: string) {
    setNotice(message);
    setError(null);
    void load();
  }

  function openCreate() {
    if (section === 'stages') {
      setEditingStage(null);
      setStageDialogOpen(true);
      return;
    }

    setRefDialogOpen(true);
  }

  function openEditStage(stage: CrmStage) {
    setEditingStage(stage);
    setStageDialogOpen(true);
  }

  async function moveStage(stage: CrmStage, direction: -1 | 1) {
    const sorted = [...stages].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'pt-BR'),
    );
    const index = sorted.findIndex((item) => item.id === stage.id);
    const target = index + direction;

    if (index < 0 || target < 0 || target >= sorted.length) {
      return;
    }

    const reordered = [...sorted];
    const [moved] = reordered.splice(index, 1);

    if (!moved) {
      return;
    }

    reordered.splice(target, 0, moved);
    setError(null);

    try {
      const updated = await reorderCrmStages({
        items: reordered.map((item, itemIndex) => ({
          id: item.id,
          sortOrder: (itemIndex + 1) * 10,
        })),
      });
      setStages(updated);
      setNotice('Ordem das etapas atualizada.');
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    }
  }

  function getReferenceItems(kind: RefKind): CrmReferenceItem[] {
    switch (kind) {
      case 'lead-sources':
        return leadSources;
      case 'event-lines':
        return eventLines;
      case 'event-types':
        return eventTypes;
      case 'loss-reasons':
        return lossReasons;
    }
  }

  function updateReferenceItems(
    kind: RefKind,
    updater: (current: CrmReferenceItem[]) => CrmReferenceItem[],
  ) {
    const apply = (current: CrmReferenceItem[]) =>
      sortByPtBrName(updater(current));

    switch (kind) {
      case 'lead-sources':
        setLeadSources(apply);
        break;
      case 'event-lines':
        setEventLines(apply);
        break;
      case 'event-types':
        setEventTypes(apply);
        break;
      case 'loss-reasons':
        setLossReasons(apply);
        break;
    }
  }

  function replaceReferenceItems(kind: RefKind, items: CrmReferenceItem[]) {
    updateReferenceItems(kind, () => items);
  }

  function handleReferenceCreated(kind: RefKind, created: CrmReferenceItem) {
    const config = SECTION_CONFIG[kind];
    updateReferenceItems(kind, (current) => [
      ...current.filter((item) => item.id !== created.id),
      created,
    ]);
    setEditingReferenceId(null);
    setEditingReferenceName('');
    setError(null);
    setNotice(null);
    showValidationAlert({
      tone: 'success',
      title: config.createdTitle,
      messages: [config.createdMessage(created.name)],
    });
  }

  async function handleToggleReference(
    kind: RefKind,
    item: CrmReferenceItem,
    checked: boolean,
  ) {
    if (!canManage) {
      return;
    }

    const config = SECTION_CONFIG[kind];
    const previous = getReferenceItems(kind);
    setTogglingReferenceId(item.id);
    setError(null);
    updateReferenceItems(kind, (current) =>
      current.map((reference) =>
        reference.id === item.id
          ? { ...reference, isActive: checked }
          : reference,
      ),
    );

    try {
      const updated = await updateReference(kind, item.id, {
        isActive: checked,
      });
      updateReferenceItems(kind, (current) =>
        current.map((reference) =>
          reference.id === updated.id ? updated : reference,
        ),
      );
    } catch (caughtError) {
      replaceReferenceItems(kind, previous);
      showValidationAlert({
        tone: 'error',
        title: config.toggleErrorTitle,
        messages: [getErrorMessage(caughtError)],
      });
    } finally {
      setTogglingReferenceId(null);
    }
  }

  function startEditingReference(item: CrmReferenceItem) {
    if (!canManage) {
      return;
    }

    setEditingReferenceId(item.id);
    setEditingReferenceName(item.name);
  }

  function cancelEditingReference() {
    setEditingReferenceId(null);
    setEditingReferenceName('');
  }

  async function saveEditingReference(kind: RefKind, item: CrmReferenceItem) {
    if (!canManage || savingReferenceId) {
      return;
    }

    const config = SECTION_CONFIG[kind];
    const trimmed = editingReferenceName.trim();

    if (trimmed.length < 2) {
      showValidationAlert({
        tone: 'error',
        title: 'Nome inválido',
        messages: [config.invalidNameMessage],
      });
      return;
    }

    if (trimmed === item.name) {
      cancelEditingReference();
      return;
    }

    setSavingReferenceId(item.id);
    setError(null);

    try {
      const updated = await updateReference(kind, item.id, { name: trimmed });
      updateReferenceItems(kind, (current) =>
        current.map((reference) =>
          reference.id === updated.id ? updated : reference,
        ),
      );
      cancelEditingReference();
      showValidationAlert({
        tone: 'success',
        title: config.updatedTitle,
        messages: [`O nome foi alterado para "${updated.name}".`],
      });
    } catch (caughtError) {
      showValidationAlert({
        tone: 'error',
        title: config.updateErrorTitle,
        messages: [getErrorMessage(caughtError)],
      });
    } finally {
      setSavingReferenceId(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) {
      return;
    }

    if (deleteTarget.type === 'stage') {
      await deleteCrmStage(deleteTarget.stage.id);
      setNotice('Etapa excluída.');
    } else {
      await deleteReference(deleteTarget.kind, deleteTarget.item.id);
      setNotice('Item excluído.');
    }

    setDeleteTarget(null);
    await load();
  }

  const activeRefKind: RefKind | null =
    section === 'stages' ? null : section;
  const refs = activeRefKind ? getReferenceItems(activeRefKind) : [];
  const sortedRefs = sortByPtBrName(refs);
  const refConfig = activeRefKind ? SECTION_CONFIG[activeRefKind] : null;
  const nextStageOrder =
    stages.reduce((max, stage) => Math.max(max, stage.sortOrder), 0) + 10;

  return (
    <div className="space-y-4">
      <div className="sv-surface sv-spotlight-cone rounded-3xl p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-amber-200/80 bg-amber-50 text-amber-700">
            <Kanban className="size-5" />
          </div>
          <div>
            <h2 className="text-base font-bold tracking-tight text-zinc-950">CRM / Kanban</h2>
            <p className="mt-0.5 text-sm text-zinc-600">
              Configure etapas, tarefas automáticas, travas de avanço e catálogos
              usados nos leads. Alterações não sobrescrevem leads existentes.
            </p>
          </div>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}

      <div className="flex gap-2 overflow-x-auto pb-1">
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            className={`min-h-11 shrink-0 rounded-full border px-3.5 text-sm font-medium transition-colors ${
              section === item.id
                ? 'border-zinc-900 bg-zinc-900 text-white shadow-xs'
                : 'border-zinc-200/80 bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">
            {section === 'stages' ? 'Etapas do funil' : refConfig?.title}
          </h3>
          <p className="text-xs text-muted-foreground">
            {section === 'stages'
              ? 'A ordem define a sequência de avanço. A etapa de perda fica ao final.'
              : `Cadastre as ${refConfig?.plural} disponíveis nos formulários do CRM.`}
          </p>
        </div>
        {canManage ? (
          <Button onClick={openCreate} size="sm">
            <Plus className="size-4" />
            {section === 'stages'
              ? 'Nova etapa'
              : (refConfig?.createLabel ?? 'Novo item')}
          </Button>
        ) : null}
      </div>

      {loading ? (
        <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Carregando configurações do CRM...
        </div>
      ) : section === 'stages' ? (
        <div className="space-y-3">
          {stages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Nenhuma etapa cadastrada.
            </div>
          ) : (
            [...stages]
              .sort(
                (a, b) =>
                  a.sortOrder - b.sortOrder ||
                  a.name.localeCompare(b.name, 'pt-BR'),
              )
              .map((stage, index, sorted) => (
                <article
                  key={stage.id}
                  className="sv-surface sv-surface-interactive rounded-2xl p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="size-3 rounded-full"
                          style={{ backgroundColor: stage.color }}
                        />
                        <p className="text-sm font-semibold">{stage.name}</p>
                        <Badge variant={stage.isActive ? 'success' : 'muted'}>
                          {stage.isActive ? 'Ativa' : 'Inativa'}
                        </Badge>
                        {stage.stageKind !== 'NORMAL' ? (
                          <Badge variant="outline">
                            {stage.stageKind === 'CLOSING' ? 'Fechamento' : 'Perda'}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                        {stage.slug} · ordem {stage.sortOrder}
                      </p>
                    </div>

                    {canManage || canDeleteRecords ? (
                      <div className="flex items-center gap-1">
                        {canManage ? (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => void moveStage(stage, -1)}
                              disabled={index === 0}
                              aria-label={`Mover ${stage.name} para cima`}
                            >
                              <ArrowUp className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => void moveStage(stage, 1)}
                              disabled={index === sorted.length - 1}
                              aria-label={`Mover ${stage.name} para baixo`}
                            >
                              <ArrowDown className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => openEditStage(stage)}
                              aria-label={`Editar ${stage.name}`}
                            >
                              <Pencil className="size-4" />
                            </Button>
                          </>
                        ) : null}
                        {canDeleteRecords ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            data-delete-record-button="true"
                            onClick={() => setDeleteTarget({ type: 'stage', stage })}
                            className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
                            aria-label={`Excluir ${stage.name}`}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {stage.autoTaskEnabled ? (
                      <Badge variant="outline" className="gap-1">
                        <LockKeyhole className="size-3" />
                        Tarefa em {stage.autoTaskDeadlineDays} dia(s)
                      </Badge>
                    ) : (
                      <Badge variant="muted">Sem tarefa automática</Badge>
                    )}
                    {stage.requireObservationToComplete ? (
                      <Badge variant="warning">Exige observação</Badge>
                    ) : null}
                    {stage.requireBudgetToAdvance ? (
                      <Badge variant="warning">Exige orçamento</Badge>
                    ) : null}
                    {stage.requireApprovedBudgetToAdvance ? (
                      <Badge variant="warning">Exige aprovado</Badge>
                    ) : null}
                  </div>

                  {stage.autoTaskInstructions ? (
                    <p className="mt-3 line-clamp-3 whitespace-pre-line text-xs text-muted-foreground">
                      {stage.autoTaskInstructions}
                    </p>
                  ) : null}
                </article>
              ))
          )}
        </div>
      ) : activeRefKind ? (
        <ReferenceCatalogList
          kind={activeRefKind}
          items={sortedRefs}
          canManage={canManage}
          canDeleteRecords={canDeleteRecords}
          editingId={editingReferenceId}
          editingName={editingReferenceName}
          savingId={savingReferenceId}
          togglingId={togglingReferenceId}
          inputRef={referenceInputRef}
          onEditingNameChange={setEditingReferenceName}
          onStartEdit={startEditingReference}
          onCancelEdit={cancelEditingReference}
          onSaveEdit={(item) => void saveEditingReference(activeRefKind, item)}
          onToggle={(item, checked) =>
            void handleToggleReference(activeRefKind, item, checked)
          }
          onDelete={(item) =>
            setDeleteTarget({
              type: 'reference',
              kind: activeRefKind,
              item,
            })
          }
        />
      ) : null}

      <StageFormDialog
        open={stageDialogOpen}
        onOpenChange={setStageDialogOpen}
        stage={editingStage}
        nextOrder={nextStageOrder}
        onSaved={handleSaved}
      />

      {activeRefKind ? (
        <ReferenceCreateDialog
          open={refDialogOpen}
          onOpenChange={setRefDialogOpen}
          kind={activeRefKind}
          onCreated={(created) =>
            handleReferenceCreated(activeRefKind, created)
          }
        />
      ) : null}

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        entityLabel={
          deleteTarget?.type === 'stage'
            ? 'etapa do Kanban'
            : (deleteTarget
                ? SECTION_CONFIG[deleteTarget.kind].singular
                : 'configuração')
        }
        itemName={
          deleteTarget?.type === 'stage'
            ? deleteTarget.stage.name
            : (deleteTarget?.item.name ?? '')
        }
        itemCode={
          deleteTarget?.type === 'stage'
            ? deleteTarget.stage.slug
            : deleteTarget?.item.slug
        }
        onConfirm={handleDelete}
      />
    </div>
  );
}
