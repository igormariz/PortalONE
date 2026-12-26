import { useEffect, useState, type FormEvent } from 'react';
import type { LogisticsKit } from '@portalone/shared';
import { Briefcase, Cpu, Info, Loader2, Minus, Plus, Save, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '@/components/ui/searchable-select';
import { Textarea } from '@/components/ui/textarea';
import {
  caseModelOption,
  categoryOption,
  itemModelOption,
  renderCaseModelOption,
  renderCategoryOption,
  renderItemModelOption,
} from '@/components/warehouse/warehouse-search-options';
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import { getErrorMessage } from '@/lib/format';
import {
  createLogisticsKit,
  listWarehouseCaseModels,
  listWarehouseCategories,
  listWarehouseItemModels,
  updateLogisticsKit,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type KitKind = 'ITEM' | 'CASE';
type KitRow = {
  kind: KitKind;
  modelId: string;
  quantity: string;
  selectedOption?: SearchableSelectOption;
};

export function LogisticsKitDialog({
  open,
  onOpenChange,
  kit,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kit: LogisticsKit | null;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [selectedCategoryOption, setSelectedCategoryOption] =
    useState<SearchableSelectOption | null>(null);
  const [description, setDescription] = useState('');
  const [rows, setRows] = useState<KitRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(kit?.name ?? '');
    setCode(kit?.code ?? '');
    setCategoryId(kit?.categoryId ?? null);
    setSelectedCategoryOption(
      kit?.categoryId && kit.categoryName
        ? {
            value: kit.categoryId,
            label: kit.categoryName,
          }
        : null,
    );
    setDescription(kit?.description ?? '');
    setRows(
      kit?.items.map((item) => ({
        kind: item.itemModelId ? 'ITEM' : 'CASE',
        modelId: item.itemModelId ?? item.caseModelId ?? '',
        quantity: String(item.quantity),
        selectedOption: {
          value: item.itemModelId ?? item.caseModelId ?? '',
          label: item.itemModelName ?? item.caseModelName ?? 'Modelo',
        },
      })) ?? [],
    );
    setAttempted(false);
    setError(null);
  }, [open, kit]);

  function addRow(defaultKind: KitKind = 'CASE') {
    setRows((current) => [
      ...current,
      { kind: defaultKind, modelId: '', quantity: '1' },
    ]);
  }

  function updateRow(index: number, patch: Partial<KitRow>) {
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...patch } : row,
      ),
    );
  }

  function stepRowQuantity(index: number, delta: number) {
    setRows((current) =>
      current.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const parsed = Number(row.quantity);
        const base = Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
        return { ...row, quantity: String(Math.max(1, Math.min(999, base + delta))) };
      }),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'logistics-kit-name': 'Nome do kit de equipamentos',
        'logistics-kit-code': 'Código',
      },
    });

    const trimmedCode = code.trim();
    if (trimmedCode && !/^\d+$/.test(trimmedCode)) {
      issues.push({
        fieldId: 'logistics-kit-code',
        message: 'O código deve conter apenas números (ex.: 00001).',
      });
    }
    if (rows.length === 0) {
      issues.push({
        message:
          'Adicione ao menos um modelo de case ou equipamento ao kit de equipamentos.',
      });
    }

    const emptyRowIndex = rows.findIndex((row) => !row.modelId);
    if (emptyRowIndex >= 0) {
      issues.push({
        fieldId: `logistics-kit-model-${emptyRowIndex}`,
        message: 'Selecione o modelo em todas as linhas do kit de equipamentos.',
      });
    }
    if (
      rows.some(
        (row) =>
          !Number.isInteger(Number(row.quantity)) || Number(row.quantity) < 1,
      )
    ) {
      issues.push({
        message:
          'As quantidades do kit de equipamentos devem ser inteiras e maiores que zero.',
      });
    }
    const keys = rows
      .filter((row) => row.modelId)
      .map((row) => `${row.kind}:${row.modelId}`);
    if (new Set(keys).size !== keys.length) {
      issues.push({
        message: 'Não repita o mesmo modelo no kit de equipamentos.',
      });
    }

    setAttempted(true);
    if (
      validation.showIssues(issues, {
        form,
        title: 'Revise o kit de equipamentos',
      })
    ) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        ...(trimmedCode ? { code: trimmedCode } : {}),
        categoryId: categoryId || null,
        name: name.trim(),
        description: description.trim() || null,
        items: rows.map((row) => ({
          itemModelId: row.kind === 'ITEM' ? row.modelId : null,
          caseModelId: row.kind === 'CASE' ? row.modelId : null,
          quantity: Number(row.quantity),
        })),
      };

      if (kit) {
        await updateLogisticsKit(kit.id, payload);
        onSaved('Kit de equipamentos atualizado.');
      } else {
        await createLogisticsKit(payload);
        onSaved('Kit de equipamentos criado.');
      }
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar o kit de equipamentos',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível salvar o kit de equipamentos',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <DialogHeader>
            <DialogTitle>
              {kit ? 'Editar Kit de equipamentos' : 'Novo Kit de equipamentos'}
            </DialogTitle>
            <DialogDescription>
              Monte uma receita reutilizável de Cases e Equipamentos. Ao aplicar o
              Kit de equipamentos em um evento, os itens são explodidos em demandas
              independentes.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                {error}
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="logistics-kit-name">
                  Nome do kit de equipamentos *
                </Label>
                <Input
                  id="logistics-kit-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Ex.: Kit de equipamentos P.A. Line Array Médio"
                  required
                  minLength={2}
                  maxLength={160}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="logistics-kit-code">Código (opcional)</Label>
                <Input
                  id="logistics-kit-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="Ex.: 00001 ou 1"
                  maxLength={20}
                />
                <p className="text-[11px] text-muted-foreground">
                  Somente números, único entre Cases, Equipamentos e Kits. Em
                  branco, gera automaticamente pela sequência única.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="logistics-kit-category">Categoria (opcional)</Label>
                <SearchableSelect
                  id="logistics-kit-category"
                  value={categoryId}
                  selectedOption={selectedCategoryOption}
                  onChange={(value, option) => {
                    setCategoryId(value);
                    setSelectedCategoryOption(option ?? null);
                  }}
                  placeholder="Selecionar categoria..."
                  searchPlaceholder="Buscar categoria por nome ou prefixo..."
                  allowClear
                  loadOptions={async (query) => {
                    const categories = await listWarehouseCategories();
                    const normalized = query.trim().toLowerCase();
                    const filtered = categories.filter(
                      (item) =>
                        (item.isActive || item.id === categoryId) &&
                        (!normalized ||
                          `${item.name} ${item.prefix}`
                            .toLowerCase()
                            .includes(normalized)),
                    );
                    return {
                      options: filtered.map(categoryOption),
                      hasMore: false,
                    };
                  }}
                  renderOption={renderCategoryOption}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="logistics-kit-description">Descrição técnica</Label>
              <Textarea
                id="logistics-kit-description"
                rows={2}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Aplicação recomendada, capacidade de público ou observações de montagem..."
                maxLength={3000}
              />
            </div>

            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3 text-xs text-amber-950">
              <Info className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <p className="leading-5">
                <strong>Regra de Composição:</strong> Modelos classificados como{' '}
                <em>Equipamento em Case</em> são vinculados exclusivamente dentro
                de Cases e não entram avulsos em Kits de equipamentos. Utilize{' '}
                <strong>Cases</strong> e <strong>Equipamentos Individuais</strong>.
              </p>
            </div>

            <div className="space-y-3 rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-zinc-900">
                    Composição do Kit de equipamentos ({rows.length})
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Combine Modelos de Case e Modelos de Equipamento sem repetir o
                    mesmo modelo.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addRow('CASE')}
                  >
                    <Plus className="size-4" />
                    + Case
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addRow('ITEM')}
                  >
                    <Plus className="size-4" />
                    + Equipamento
                  </Button>
                </div>
              </div>

              {rows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-6 text-center text-xs text-zinc-500">
                  Nenhum componente adicionado. Use os botões acima para incluir
                  Cases ou Equipamentos no Kit de equipamentos.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {rows.map((row, index) => {
                    const blocked = new Set(
                      rows
                        .filter(
                          (other, otherIndex) =>
                            otherIndex !== index && other.kind === row.kind,
                        )
                        .map((other) => other.modelId)
                        .filter(Boolean),
                    );

                    return (
                      <div
                        key={index}
                        className="space-y-2 rounded-2xl border border-zinc-200/90 bg-white p-3 shadow-2xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div
                            role="group"
                            aria-label={`Tipo do componente ${index + 1}`}
                            className="inline-flex rounded-xl border border-zinc-200 bg-zinc-100/80 p-1"
                          >
                            <button
                              type="button"
                              aria-pressed={row.kind === 'CASE'}
                              onClick={() => {
                                if (row.kind === 'CASE') return;
                                updateRow(index, {
                                  kind: 'CASE',
                                  modelId: '',
                                  selectedOption: undefined,
                                });
                              }}
                              className={cn(
                                'inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors',
                                row.kind === 'CASE'
                                  ? 'bg-white text-zinc-900 shadow-2xs'
                                  : 'text-zinc-600 hover:text-zinc-900',
                              )}
                            >
                              <Briefcase className="size-3.5 text-amber-600" />
                              Case
                            </button>
                            <button
                              type="button"
                              aria-pressed={row.kind === 'ITEM'}
                              onClick={() => {
                                if (row.kind === 'ITEM') return;
                                updateRow(index, {
                                  kind: 'ITEM',
                                  modelId: '',
                                  selectedOption: undefined,
                                });
                              }}
                              className={cn(
                                'inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors',
                                row.kind === 'ITEM'
                                  ? 'bg-white text-zinc-900 shadow-2xs'
                                  : 'text-zinc-600 hover:text-zinc-900',
                              )}
                            >
                              <Cpu className="size-3.5 text-amber-600" />
                              Equipamento
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <div className="inline-flex items-center rounded-xl border border-zinc-200 bg-[#faf9f6] p-0.5">
                              <button
                                type="button"
                                onClick={() => stepRowQuantity(index, -1)}
                                className="flex size-9 items-center justify-center rounded-lg text-zinc-600 hover:bg-white hover:text-zinc-900"
                                aria-label={`Diminuir quantidade da linha ${index + 1}`}
                              >
                                <Minus className="size-3.5" />
                              </button>
                              <Input
                                type="number"
                                min="1"
                                max="999"
                                step="1"
                                value={row.quantity}
                                onChange={(event) =>
                                  updateRow(index, {
                                    quantity: event.target.value,
                                  })
                                }
                                className="sv-stencil h-9 w-16 border-0 bg-transparent px-1 text-center text-sm font-bold shadow-none focus-visible:ring-0"
                                aria-label={`Quantidade ${index + 1}`}
                                required
                              />
                              <button
                                type="button"
                                onClick={() => stepRowQuantity(index, 1)}
                                className="flex size-9 items-center justify-center rounded-lg text-zinc-600 hover:bg-white hover:text-zinc-900"
                                aria-label={`Aumentar quantidade da linha ${index + 1}`}
                              >
                                <Plus className="size-3.5" />
                              </button>
                            </div>

                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-10 text-zinc-500 hover:text-rose-700"
                              onClick={() =>
                                setRows((current) =>
                                  current.filter(
                                    (_, itemIndex) => itemIndex !== index,
                                  ),
                                )
                              }
                              aria-label={`Remover linha ${index + 1}`}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        </div>

                        <SearchableSelect
                          id={`logistics-kit-model-${index}`}
                          value={row.modelId || null}
                          selectedOption={row.selectedOption ?? null}
                          onChange={(value, option) =>
                            updateRow(index, {
                              modelId: value ?? '',
                              selectedOption: option ?? undefined,
                            })
                          }
                          placeholder={
                            row.kind === 'ITEM'
                              ? 'Buscar modelo de equipamento...'
                              : 'Buscar modelo de case...'
                          }
                          searchPlaceholder={
                            row.kind === 'ITEM'
                              ? 'Digite nome, marca, código ou categoria...'
                              : 'Digite nome ou categoria do case...'
                          }
                          loadOptions={async (query) => {
                            if (row.kind === 'ITEM') {
                              const models = await listWarehouseItemModels({
                                q: query || undefined,
                                isActive: 'true',
                                itemKind: 'EQUIPAMENTO',
                                equipmentMode: 'INDIVIDUAL',
                                limit: 30,
                              });
                              const filtered = models.filter(
                                (model) =>
                                  model.itemKind === 'EQUIPAMENTO' &&
                                  model.equipmentMode === 'INDIVIDUAL' &&
                                  (model.id === row.modelId ||
                                    !blocked.has(model.id)),
                              );
                              return {
                                options: filtered.map(itemModelOption),
                                hasMore: models.length >= 30,
                              };
                            }
                            const models = await listWarehouseCaseModels({
                              q: query || undefined,
                              isActive: 'true',
                              limit: 30,
                            });
                            const filtered = models.filter(
                              (model) =>
                                model.id === row.modelId ||
                                !blocked.has(model.id),
                            );
                            return {
                              options: filtered.map(caseModelOption),
                              hasMore: models.length >= 30,
                            };
                          }}
                          renderOption={
                            row.kind === 'ITEM'
                              ? renderItemModelOption
                              : renderCaseModelOption
                          }
                          aria-label={`Modelo do kit de equipamentos ${index + 1}`}
                          invalid={attempted && !row.modelId}
                          required
                        />
                      </div>
                    );
                  })}
                </div>
              )}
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
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {submitting ? 'Salvando...' : 'Salvar Kit de equipamentos'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
