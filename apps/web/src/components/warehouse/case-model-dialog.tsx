import { useEffect, useState, type FormEvent } from 'react';
import type {
  WarehouseCaseModel,
  WarehouseCategory,
} from '@portalone/shared';
import { ImagePlus, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import { Textarea } from '@/components/ui/textarea';
import { SearchableSelect, type SearchableSelectOption } from '@/components/ui/searchable-select';
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import { getErrorMessage } from '@/lib/format';
import {
  createWarehouseCaseModel,
  deleteWarehouseCaseModelImage,
  listWarehouseItemModels,
  updateWarehouseCaseModel,
  uploadWarehouseCaseModelImage,
} from '@/lib/resources';
import { WarehouseModelImage } from './warehouse-common';
import {
  itemModelOption,
  renderItemModelOption,
} from './warehouse-search-options';

type CompositionRow = {
  itemModelId: string;
  expectedQuantity: string;
  selectedOption?: SearchableSelectOption;
};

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
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const [categoryId, setCategoryId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tareWeightKg, setTareWeightKg] = useState('');
  const [items, setItems] = useState<CompositionRow[]>([]);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCategoryId(caseModel?.categoryId ?? categories[0]?.id ?? '');
    setName(caseModel?.name ?? '');
    setDescription(caseModel?.description ?? '');
    setTareWeightKg(
      caseModel?.tareWeightKg !== null && caseModel?.tareWeightKg !== undefined
        ? String(caseModel.tareWeightKg)
        : '',
    );
    setItems(
      caseModel?.items.map((item) => ({
        itemModelId: item.itemModelId,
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'warehouse-case-model-name': 'Nome do modelo de case',
        'warehouse-case-model-category': 'Categoria',
      },
    });

    const emptyRowIndex = items.findIndex((row) => !row.itemModelId);
    if (emptyRowIndex >= 0) {
      issues.push({
        fieldId: `warehouse-case-composition-item-${emptyRowIndex}`,
        message: 'Selecione o modelo de item em todas as linhas da composição.',
      });
    }
    if (
      items.some(
        (row) =>
          !Number.isInteger(Number(row.expectedQuantity)) ||
          Number(row.expectedQuantity) < 1,
      )
    ) {
      issues.push({ message: 'As quantidades da composição devem ser inteiras e maiores que zero.' });
    }
    const ids = items.map((row) => row.itemModelId).filter(Boolean);
    if (new Set(ids).size !== ids.length) {
      issues.push({ message: 'Não repita o mesmo modelo de item na composição.' });
    }
    if (tareWeightKg && (!Number.isFinite(Number(tareWeightKg)) || Number(tareWeightKg) < 0)) {
      issues.push({ fieldId: 'warehouse-case-model-weight', message: 'Informe um peso de tara válido.' });
    }

    setAttempted(true);
    if (validation.showIssues(issues, { form, title: 'Revise o modelo de case' })) return;

    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        categoryId,
        name: name.trim(),
        description: description.trim() || null,
        tareWeightKg: tareWeightKg ? Number(tareWeightKg) : null,
        items: items.map((row) => ({
          itemModelId: row.itemModelId,
          expectedQuantity: Number(row.expectedQuantity),
        })),
      };

      let saved = caseModel
        ? await updateWarehouseCaseModel(caseModel.id, payload)
        : await createWarehouseCaseModel(payload);

      if (imageFile) {
        saved = await uploadWarehouseCaseModelImage(saved.id, imageFile);
      } else if (removeImage && saved.imagePath) {
        saved = await deleteWarehouseCaseModelImage(saved.id);
      }

      onSaved(caseModel ? 'Modelo de case atualizado.' : 'Modelo de case criado.');
      onOpenChange(false);
      void saved;
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar o modelo de case',
      });
      if (!shown) setError(getErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>{caseModel ? 'Editar modelo de case' : 'Novo modelo de case'}</DialogTitle>
            <DialogDescription>
              Defina a composição esperada. Ela é usada no cálculo de integridade dos cases físicos.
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
                <Label htmlFor="warehouse-case-model-name">Nome do modelo *</Label>
                <Input
                  id="warehouse-case-model-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  minLength={2}
                  maxLength={160}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-case-model-category">Categoria *</Label>
                <Select
                  id="warehouse-case-model-category"
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                  required
                >
                  <option value="">Selecione</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name} ({category.prefix})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-case-model-weight">Peso de tara (kg)</Label>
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
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="warehouse-case-model-description">Descrição</Label>
                <Textarea
                  id="warehouse-case-model-description"
                  rows={2}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={3000}
                />
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-border/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">Composição esperada</p>
                  <p className="text-[11px] text-muted-foreground">
                    Informe quais modelos e quantidades um case completo deve conter.
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={addRow}>
                  <Plus className="size-4" />
                  Adicionar item
                </Button>
              </div>

              {items.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Nenhum item na composição. Cases deste modelo sempre nascerão incompletos.
                </p>
              ) : (
                <div className="space-y-2">
                  {items.map((row, index) => (
                    <div key={index} className="grid gap-2 sm:grid-cols-[1fr_110px_44px]">
                      <SearchableSelect
                        id={`warehouse-case-composition-item-${index}`}
                        value={row.itemModelId || null}
                        selectedOption={row.selectedOption ?? null}
                        onChange={(value, option) =>
                          updateRow(index, {
                            itemModelId: value ?? '',
                            selectedOption: option ?? undefined,
                          })
                        }
                        placeholder="Buscar modelo de item..."
                        searchPlaceholder="Digite nome, marca, código ou categoria..."
                        loadOptions={async (search) => {
                          const models = await listWarehouseItemModels({
                            q: search || undefined,
                            isActive: 'true',
                            trackByAsset: true,
                            limit: 30,
                          });
                          const blocked = new Set(
                            items
                              .filter((_, rowIndex) => rowIndex !== index)
                              .map((item) => item.itemModelId)
                              .filter(Boolean),
                          );
                          const filtered = models.filter(
                            (item) =>
                              item.id === row.itemModelId ||
                              !blocked.has(item.id),
                          );
                          return {
                            options: filtered.map(itemModelOption),
                            hasMore: models.length >= 30,
                          };
                        }}
                        renderOption={renderItemModelOption}
                        aria-label={`Modelo de item ${index + 1}`}
                        invalid={attempted && !row.itemModelId}
                        required
                      />
                      <Input
                        type="number"
                        min="1"
                        step="1"
                        value={row.expectedQuantity}
                        onChange={(event) =>
                          updateRow(index, { expectedQuantity: event.target.value })
                        }
                        aria-label={`Quantidade esperada ${index + 1}`}
                        required
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setItems((current) => current.filter((_, i) => i !== index))}
                        aria-label={`Remover item ${index + 1}`}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 rounded-xl border border-border/70 p-3">
              <p className="text-sm font-medium">Foto do case</p>
              <div className="flex flex-wrap items-center gap-3">
                <WarehouseModelImage
                  path={caseModel?.thumbPath}
                  previewUrl={imagePreview}
                  alt={name || 'Modelo de case'}
                  className="size-20"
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
                    PNG, JPG ou WebP até 5 MB. Será convertida para WebP com miniatura.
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
                    <p className="text-xs text-amber-700">A foto será removida ao salvar.</p>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-muted/20 p-2 text-xs text-muted-foreground">
              <ImagePlus className="size-4" />
              A imagem é exibida nos cards de case e nos detalhes operacionais.
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {submitting ? 'Salvando...' : 'Salvar modelo'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
