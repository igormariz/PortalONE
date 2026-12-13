import { useEffect, useState, type FormEvent } from 'react';
import type {
  WarehouseCaseModel,
  WarehouseCaseModelUpdateResponse,
  WarehouseCategory,
  WarehouseItemKind,
} from '@portalone/shared';
import {
  Cpu,
  ImagePlus,
  Loader2,
  Plug,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import { getErrorMessage } from '@/lib/format';
import {
  createWarehouseCaseModel,
  deleteWarehouseCaseModelImage,
  listWarehouseCategories,
  listWarehouseItemModels,
  updateWarehouseCaseModel,
  uploadWarehouseCaseModelImage,
} from '@/lib/resources';
import { WarehouseModelImage } from './warehouse-common';
import {
  categoryOption,
  itemModelOption,
  renderCategoryOption,
  renderItemModelOption,
} from './warehouse-search-options';

type CompositionRow = {
  itemModelId: string;
  itemModelKind?: WarehouseItemKind;
  expectedQuantity: string;
  selectedOption?: SearchableSelectOption;
};

function parseDimensionInput(value: string): {
  value: number | null;
  invalid: boolean;
} {
  const normalized = value.trim().replace(',', '.');
  if (!normalized) return { value: null, invalid: false };
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 999_999.99) {
    return { value: null, invalid: true };
  }
  return { value: Math.round(parsed * 100) / 100, invalid: false };
}

export type CaseModelSavedOptions = {
  isNew: boolean;
  updateResult?: WarehouseCaseModelUpdateResponse;
};

function describeIntegrityNotification(
  notification: WarehouseCaseModelUpdateResponse['integrityNotifications'][number],
): string {
  const parts: string[] = [];
  for (const missing of notification.missingItems) {
    parts.push(
      `faltam ${missing.missingQuantity} un. de ${missing.itemModelName} (${missing.currentQuantity}/${missing.expectedQuantity})`,
    );
  }
  for (const extra of notification.extraItems) {
    parts.push(
      extra.expectedQuantity > 0
        ? `${extra.currentQuantity} un. de ${extra.itemModelName} acima da receita`
        : `fora da receita: ${extra.currentQuantity} un. de ${extra.itemModelName} (removido da receita do case)`,
    );
  }
  return parts.length > 0 ? parts.join(' · ') : 'pendência de conferência';
}

export function WarehouseCaseModelDialog({
  open,
  onOpenChange,
  categories,
  caseModel,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: WarehouseCategory[];
  caseModel: WarehouseCaseModel | null;
  onSaved: (
    message: string,
    savedModel: WarehouseCaseModel,
    options: CaseModelSavedOptions,
  ) => void;
}) {
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const [categoryId, setCategoryId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tareWeightKg, setTareWeightKg] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [lengthCm, setLengthCm] = useState('');
  const [widthCm, setWidthCm] = useState('');
  const [items, setItems] = useState<CompositionRow[]>([]);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCategoryId(
      caseModel?.categoryId ??
        categories.find((c) => c.isActive)?.id ??
        categories[0]?.id ??
        '',
    );
    setName(caseModel?.name ?? '');
    setDescription(caseModel?.description ?? '');
    setTareWeightKg(
      caseModel?.tareWeightKg !== null && caseModel?.tareWeightKg !== undefined
        ? String(caseModel.tareWeightKg)
        : '',
    );
    setHeightCm(
      caseModel?.heightCm !== null && caseModel?.heightCm !== undefined
        ? String(caseModel.heightCm)
        : '',
    );
    setLengthCm(
      caseModel?.lengthCm !== null && caseModel?.lengthCm !== undefined
        ? String(caseModel.lengthCm)
        : '',
    );
    setWidthCm(
      caseModel?.widthCm !== null && caseModel?.widthCm !== undefined
        ? String(caseModel.widthCm)
        : '',
    );
    setItems(
      caseModel?.items.map((item) => ({
        itemModelId: item.itemModelId,
        itemModelKind: item.itemModelKind,
        expectedQuantity: String(item.expectedQuantity),
        selectedOption: {
          value: item.itemModelId,
          label: item.itemModelName,
        },
      })) ?? [],
    );
    setImageFile(null);
    setRemoveImage(false);
    setAttempted(false);
    setError(null);
  }, [open, caseModel, categories]);

  function addRow() {
    setItems((current) => [
      ...current,
      { itemModelId: '', expectedQuantity: '1' },
    ]);
  }

  function updateRow(index: number, patch: Partial<CompositionRow>) {
    setItems((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...patch } : row,
      ),
    );
  }

  useEffect(() => {
    if (!imageFile) {
      setImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const selectedCategory = categories.find((cat) => cat.id === categoryId);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'warehouse-case-model-name': 'Nome do modelo de case',
        'warehouse-case-model-category': 'Categoria',
      },
    });

    if (!categoryId) {
      issues.push({
        fieldId: 'warehouse-case-model-category',
        message: 'Selecione a categoria do modelo de case.',
      });
    }

    const emptyRowIndex = items.findIndex((row) => !row.itemModelId);
    if (emptyRowIndex >= 0) {
      issues.push({
        fieldId: `warehouse-case-composition-item-${emptyRowIndex}`,
        message: 'Selecione o modelo em todas as linhas da receita do case.',
      });
    }
    if (
      items.some(
        (row) =>
          !Number.isInteger(Number(row.expectedQuantity)) ||
          Number(row.expectedQuantity) < 1,
      )
    ) {
      issues.push({
        message:
          'As quantidades da receita do case devem ser inteiras e maiores que zero.',
      });
    }
    const ids = items.map((row) => row.itemModelId).filter(Boolean);
    if (new Set(ids).size !== ids.length) {
      issues.push({
        message: 'Não repita o mesmo modelo na receita do case.',
      });
    }
    if (
      tareWeightKg &&
      (!Number.isFinite(Number(tareWeightKg)) || Number(tareWeightKg) < 0)
    ) {
      issues.push({
        fieldId: 'warehouse-case-model-weight',
        message: 'Informe um peso de tara válido.',
      });
    }
    const dimensionInputs = [
      {
        fieldId: 'warehouse-case-model-height',
        label: 'Altura',
        raw: heightCm,
      },
      {
        fieldId: 'warehouse-case-model-length',
        label: 'Comprimento',
        raw: lengthCm,
      },
      {
        fieldId: 'warehouse-case-model-width',
        label: 'Largura',
        raw: widthCm,
      },
    ];
    const parsedDimensions = dimensionInputs.map((input) => ({
      ...input,
      parsed: parseDimensionInput(input.raw),
    }));
    for (const input of parsedDimensions) {
      if (input.parsed.invalid) {
        issues.push({
          fieldId: input.fieldId,
          message: `${input.label} deve ser um valor positivo em centímetros.`,
        });
      }
    }

    setAttempted(true);
    if (
      validation.showIssues(issues, {
        form,
        title: 'Revise o modelo de case',
      })
    ) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        categoryId,
        name: name.trim(),
        description: description.trim() || null,
        tareWeightKg: tareWeightKg ? Number(tareWeightKg) : null,
        heightCm: parsedDimensions[0]?.parsed.value ?? null,
        lengthCm: parsedDimensions[1]?.parsed.value ?? null,
        widthCm: parsedDimensions[2]?.parsed.value ?? null,
        items: items.map((row) => ({
          itemModelId: row.itemModelId,
          expectedQuantity: Number(row.expectedQuantity),
        })),
      };

      let saved: WarehouseCaseModel;
      let updateResult: WarehouseCaseModelUpdateResponse | undefined;

      if (caseModel) {
        updateResult = await updateWarehouseCaseModel(caseModel.id, payload);
        saved = updateResult.caseModel;
      } else {
        saved = await createWarehouseCaseModel(payload);
      }

      if (imageFile) {
        saved = await uploadWarehouseCaseModelImage(saved.id, imageFile);
      } else if (removeImage && saved.imagePath) {
        saved = await deleteWarehouseCaseModelImage(saved.id);
      }

      if (updateResult && updateResult.affectedCasesCount > 0) {
        const messages: string[] = [];
        if (updateResult.removedItems.length > 0) {
          messages.push(
            `Removidos da receita: ${updateResult.removedItems
              .map(
                (item) =>
                  `${item.previousExpectedQuantity}x ${item.itemModelName}`,
              )
              .join(', ')}.`,
          );
        }
        messages.push(
          `${updateResult.affectedCasesCount} case(s) físico(s) ficaram com pendência de conferência: ${updateResult.integrityNotifications
            .map((item) => item.caseCode)
            .join(', ')}.`,
        );
        for (const notification of updateResult.integrityNotifications) {
          messages.push(
            `${notification.caseCode}: ${describeIntegrityNotification(notification)}.`,
          );
        }
        showValidationAlert({
          title: 'Receita do case alterada — confira os cases físicos',
          messages,
          tone: 'warning',
        });
      }

      onSaved(
        caseModel ? 'Modelo de case atualizado.' : 'Modelo de case criado.',
        saved,
        { isNew: !caseModel, updateResult },
      );
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar o modelo de case',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível salvar o modelo de case',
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
              {caseModel ? 'Editar modelo de case' : 'Novo modelo de case'}
            </DialogTitle>
            <DialogDescription>
              Defina a receita do case combinando equipamentos do tipo Em Case e
              acessórios internos conferidos por quantidade.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="warehouse-case-model-name">
                  Nome do modelo de case *
                </Label>
                <Input
                  id="warehouse-case-model-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Ex.: Case 6x Painel LED P2.6 + Cabos AC"
                  required
                  minLength={2}
                  maxLength={160}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-case-model-category">
                  Categoria *
                </Label>
                <SearchableSelect
                  id="warehouse-case-model-category"
                  value={categoryId || null}
                  selectedOption={
                    selectedCategory ? categoryOption(selectedCategory) : null
                  }
                  onChange={(value) => setCategoryId(value ?? '')}
                  placeholder="Selecione a categoria..."
                  searchPlaceholder="Buscar categoria por nome ou prefixo..."
                  loadOptions={async (query) => {
                    const all = await listWarehouseCategories();
                    const q = query.trim().toLowerCase();
                    const filtered = all
                      .filter(
                        (cat) => cat.isActive || cat.id === categoryId,
                      )
                      .filter(
                        (cat) =>
                          !q ||
                          cat.name.toLowerCase().includes(q) ||
                          cat.prefix.toLowerCase().includes(q),
                      );
                    return { options: filtered.map(categoryOption) };
                  }}
                  renderOption={renderCategoryOption}
                  aria-label="Categoria do modelo de case"
                  invalid={attempted && !categoryId}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-case-model-weight">
                  Peso de tara (kg)
                </Label>
                <Input
                  id="warehouse-case-model-weight"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.001"
                  value={tareWeightKg}
                  onChange={(event) => setTareWeightKg(event.target.value)}
                />
              </div>
              <div className="space-y-2 rounded-2xl border border-border/70 bg-[#faf9f6] p-3.5 sm:col-span-2">
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                  Dimensões (cm)
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="warehouse-case-model-height">
                      Altura (cm)
                    </Label>
                    <Input
                      id="warehouse-case-model-height"
                      type="text"
                      inputMode="decimal"
                      value={heightCm}
                      onChange={(event) => setHeightCm(event.target.value)}
                      placeholder="Ex.: 45,5"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="warehouse-case-model-length">
                      Comprimento (cm)
                    </Label>
                    <Input
                      id="warehouse-case-model-length"
                      type="text"
                      inputMode="decimal"
                      value={lengthCm}
                      onChange={(event) => setLengthCm(event.target.value)}
                      placeholder="Ex.: 60"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="warehouse-case-model-width">
                      Largura (cm)
                    </Label>
                    <Input
                      id="warehouse-case-model-width"
                      type="text"
                      inputMode="decimal"
                      value={widthCm}
                      onChange={(event) => setWidthCm(event.target.value)}
                      placeholder="Ex.: 40,25"
                    />
                  </div>
                </div>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="warehouse-case-model-description">
                  Descrição
                </Label>
                <Textarea
                  id="warehouse-case-model-description"
                  rows={2}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={3000}
                />
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-border/70 bg-[#faf9f6] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-zinc-900">
                    Receita esperada do case
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Aceita <strong>Equipamentos (Em Case)</strong> e{' '}
                    <strong>Acessórios por quantidade</strong>. A integridade do
                    Case físico reflete ambos.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addRow}
                >
                  <Plus className="size-4" />
                  Adicionar item à receita
                </Button>
              </div>

              {items.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border bg-white p-4 text-center text-xs text-muted-foreground">
                  Nenhum item na receita. Cases deste modelo nascerão
                  incompletos até que a receita seja definida.
                </p>
              ) : (
                <div className="space-y-2">
                  {items.map((row, index) => (
                    <div
                      key={index}
                      className="grid items-center gap-2 rounded-xl border border-zinc-200/80 bg-white p-2 sm:grid-cols-[1fr_auto_96px_40px]"
                    >
                      <SearchableSelect
                        id={`warehouse-case-composition-item-${index}`}
                        value={row.itemModelId || null}
                        selectedOption={row.selectedOption ?? null}
                        onChange={(value, option) => {
                          const meta = option?.meta as
                            | { itemKind?: WarehouseItemKind }
                            | undefined;
                          updateRow(index, {
                            itemModelId: value ?? '',
                            itemModelKind: meta?.itemKind,
                            selectedOption: option ?? undefined,
                          });
                        }}
                        placeholder="Buscar equipamento ou acessório..."
                        searchPlaceholder="Digite nome, marca, código ou categoria..."
                        loadOptions={async (search) => {
                          const models = await listWarehouseItemModels({
                            q: search || undefined,
                            isActive: 'true',
                            equipmentMode: 'EM_CASE',
                            limit: 50,
                          });
                          const blocked = new Set(
                            items
                              .filter((_, rowIndex) => rowIndex !== index)
                              .map((item) => item.itemModelId)
                              .filter(Boolean),
                          );
                          const eligible = models.filter(
                            (item) =>
                              item.equipmentMode === 'EM_CASE' &&
                              (item.itemKind === 'ACESSORIO' ||
                                item.trackByAsset) &&
                              (item.id === row.itemModelId ||
                                !blocked.has(item.id)),
                          );
                          return {
                            options: eligible.map(itemModelOption),
                            hasMore: models.length >= 50,
                          };
                        }}
                        renderOption={renderItemModelOption}
                        emptyMessage="Nenhum equipamento (Em Case) ou acessório ativo encontrado."
                        aria-label={`Item da receita ${index + 1}`}
                        invalid={attempted && !row.itemModelId}
                        required
                      />
                      {row.itemModelKind ? (
                        <Badge
                          variant={
                            row.itemModelKind === 'ACESSORIO'
                              ? 'warning'
                              : 'secondary'
                          }
                          className="w-fit text-[10px]"
                        >
                          {row.itemModelKind === 'ACESSORIO' ? (
                            <>
                              <Plug className="mr-1 size-3" />
                              Acessório (Qtd)
                            </>
                          ) : (
                            <>
                              <Cpu className="mr-1 size-3" />
                              Equipamento (Em Case)
                            </>
                          )}
                        </Badge>
                      ) : (
                        <span className="hidden sm:inline" />
                      )}
                      <Input
                        type="number"
                        min="1"
                        step="1"
                        value={row.expectedQuantity}
                        onChange={(event) =>
                          updateRow(index, {
                            expectedQuantity: event.target.value,
                          })
                        }
                        aria-label={`Quantidade esperada ${index + 1}`}
                        required
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() =>
                          setItems((current) =>
                            current.filter((_, i) => i !== index),
                          )
                        }
                        aria-label={`Remover item ${index + 1}`}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 rounded-2xl border border-border/70 p-3.5">
              <p className="text-sm font-medium">Foto do modelo de case</p>
              <div className="flex flex-wrap items-center gap-3">
                <WarehouseModelImage
                  path={caseModel?.thumbPath}
                  previewUrl={imagePreview}
                  alt={name || 'Modelo de case'}
                  className="size-20 rounded-xl"
                  icon="case"
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <Input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(event) => {
                      setImageFile(event.target.files?.[0] ?? null);
                      setRemoveImage(false);
                    }}
                    aria-label="Foto do modelo de case"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    PNG, JPG ou WebP até 5 MB. Convertida para WebP com
                    miniatura.
                  </p>
                  {caseModel?.imagePath && !imageFile ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setRemoveImage(true)}
                      disabled={removeImage}
                    >
                      <Trash2 className="size-4" />
                      Remover foto
                    </Button>
                  ) : null}
                  {removeImage ? (
                    <p className="text-xs text-amber-700">
                      A foto será removida ao salvar.
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-border/70 bg-muted/20 p-2.5 text-xs text-muted-foreground">
              <ImagePlus className="size-4 shrink-0 text-amber-600" />
              A foto é exibida nos cards de Case físico e no seletor de
              disponibilidade.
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
              {submitting ? 'Salvando...' : 'Salvar modelo de case'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
