import { useEffect, useState, type FormEvent } from 'react';
import type {
  WarehouseCategory,
  WarehouseEquipmentMode,
  WarehouseItemKind,
  WarehouseItemModel,
} from '@portalone/shared';
import {
  Boxes,
  Briefcase,
  Cpu,
  ImagePlus,
  Loader2,
  Plug,
  Save,
  Trash2,
} from 'lucide-react';
import { useValidationAlert } from '@/components/ui/floating-alert';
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
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Textarea } from '@/components/ui/textarea';
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import { getErrorMessage } from '@/lib/format';
import {
  createWarehouseItemModel,
  deleteWarehouseItemModelImage,
  listWarehouseCategories,
  updateWarehouseItemModel,
  uploadWarehouseItemModelImage,
} from '@/lib/resources';
import { cn } from '@/lib/utils';
import { WarehouseModelImage } from './warehouse-common';
import { categoryOption, renderCategoryOption } from './warehouse-search-options';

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

export function WarehouseItemModelDialog({
  open,
  onOpenChange,
  categories,
  itemModel,
  defaultKind = 'EQUIPAMENTO',
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: WarehouseCategory[];
  itemModel: WarehouseItemModel | null;
  defaultKind?: WarehouseItemKind;
  onSaved: (
    message: string,
    savedModel: WarehouseItemModel,
    isNew: boolean,
  ) => void;
}) {
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const [categoryId, setCategoryId] = useState('');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [modelCode, setModelCode] = useState('');
  const [itemKind, setItemKind] = useState<WarehouseItemKind>('EQUIPAMENTO');
  const [equipmentMode, setEquipmentMode] =
    useState<WarehouseEquipmentMode>('INDIVIDUAL');
  const [trackByAsset, setTrackByAsset] = useState(true);
  const [bulkStockQuantity, setBulkStockQuantity] = useState('0');
  const [description, setDescription] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [lengthCm, setLengthCm] = useState('');
  const [widthCm, setWidthCm] = useState('');
  const [powerWatts, setPowerWatts] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const initialKind = itemModel?.itemKind ?? defaultKind;
    const initialMode: WarehouseEquipmentMode =
      initialKind === 'ACESSORIO'
        ? 'EM_CASE'
        : (itemModel?.equipmentMode ?? 'INDIVIDUAL');
    setCategoryId(
      itemModel?.categoryId ??
        categories.find((c) => c.isActive)?.id ??
        categories[0]?.id ??
        '',
    );
    setName(itemModel?.name ?? '');
    setBrand(itemModel?.brand ?? '');
    setModelCode(itemModel?.modelCode ?? '');
    setItemKind(initialKind);
    setEquipmentMode(initialMode);
    setTrackByAsset(
      initialKind === 'ACESSORIO'
        ? false
        : initialMode === 'EM_CASE'
          ? true
          : (itemModel?.trackByAsset ?? true),
    );
    setBulkStockQuantity(
      initialKind === 'ACESSORIO' || initialMode === 'EM_CASE'
        ? '0'
        : String(itemModel?.bulkStockQuantity ?? 0),
    );
    setDescription(itemModel?.description ?? '');
    setWeightKg(
      itemModel?.weightKg !== null && itemModel?.weightKg !== undefined
        ? String(itemModel.weightKg)
        : '',
    );
    setHeightCm(
      itemModel?.heightCm !== null && itemModel?.heightCm !== undefined
        ? String(itemModel.heightCm)
        : '',
    );
    setLengthCm(
      itemModel?.lengthCm !== null && itemModel?.lengthCm !== undefined
        ? String(itemModel.lengthCm)
        : '',
    );
    setWidthCm(
      itemModel?.widthCm !== null && itemModel?.widthCm !== undefined
        ? String(itemModel.widthCm)
        : '',
    );
    setPowerWatts(
      itemModel?.powerWatts !== null && itemModel?.powerWatts !== undefined
        ? String(itemModel.powerWatts)
        : '',
    );
    setImageFile(null);
    setRemoveImage(false);
    setAttempted(false);
    setError(null);
  }, [open, itemModel, categories, defaultKind]);

  useEffect(() => {
    if (!imageFile) {
      setImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const isAccessory = itemKind === 'ACESSORIO';
  const isCaseEquipment = !isAccessory && equipmentMode === 'EM_CASE';
  const selectedCategory = categories.find((cat) => cat.id === categoryId);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'warehouse-item-name': 'Nome do modelo',
        'warehouse-item-category': 'Categoria',
      },
    });

    if (!categoryId) {
      issues.push({
        fieldId: 'warehouse-item-category',
        message: 'Selecione a categoria do modelo.',
      });
    }
    if (
      weightKg &&
      (!Number.isFinite(Number(weightKg)) || Number(weightKg) < 0)
    ) {
      issues.push({
        fieldId: 'warehouse-item-weight',
        message: 'Informe um peso válido.',
      });
    }
    const dimensionInputs = [
      {
        fieldId: 'warehouse-item-height',
        label: 'Altura',
        raw: heightCm,
      },
      {
        fieldId: 'warehouse-item-length',
        label: 'Comprimento',
        raw: lengthCm,
      },
      {
        fieldId: 'warehouse-item-width',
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
    if (
      powerWatts &&
      (!Number.isInteger(Number(powerWatts)) || Number(powerWatts) < 0)
    ) {
      issues.push({
        fieldId: 'warehouse-item-power',
        message: 'Informe uma potência válida em watts.',
      });
    }
    if (
      !isAccessory &&
      !isCaseEquipment &&
      !trackByAsset &&
      (!Number.isInteger(Number(bulkStockQuantity)) ||
        Number(bulkStockQuantity) < 0)
    ) {
      issues.push({
        fieldId: 'warehouse-item-bulk-stock',
        message:
          'Informe a quantidade total em estoque como inteiro maior ou igual a zero.',
      });
    }

    setAttempted(true);
    if (
      validation.showIssues(issues, {
        form,
        title: 'Revise o modelo de item',
      })
    ) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const effectiveMode: WarehouseEquipmentMode = isAccessory
        ? 'EM_CASE'
        : equipmentMode;
      const effectiveTrackByAsset = isAccessory
        ? false
        : effectiveMode === 'EM_CASE'
          ? true
          : trackByAsset;
      const payload = {
        categoryId,
        name: name.trim(),
        brand: brand.trim() || null,
        modelCode: modelCode.trim() || null,
        itemKind,
        equipmentMode: effectiveMode,
        trackByAsset: effectiveTrackByAsset,
        bulkStockQuantity:
          isAccessory || effectiveMode === 'EM_CASE' || effectiveTrackByAsset
            ? 0
            : Number(bulkStockQuantity),
        description: description.trim() || null,
        weightKg: weightKg ? Number(weightKg) : null,
        heightCm: parsedDimensions[0]?.parsed.value ?? null,
        lengthCm: parsedDimensions[1]?.parsed.value ?? null,
        widthCm: parsedDimensions[2]?.parsed.value ?? null,
        powerWatts: powerWatts ? Number(powerWatts) : null,
      };

      let saved = itemModel
        ? await updateWarehouseItemModel(itemModel.id, payload)
        : await createWarehouseItemModel(payload);

      if (imageFile) {
        saved = await uploadWarehouseItemModelImage(saved.id, imageFile);
      } else if (removeImage && saved.imagePath) {
        saved = await deleteWarehouseItemModelImage(saved.id);
      }

      onSaved(
        itemModel
          ? 'Modelo atualizado com sucesso.'
          : isAccessory
            ? 'Modelo de acessório criado (uso exclusivo em cases).'
            : 'Modelo de equipamento criado.',
        saved,
        !itemModel,
      );
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar o modelo',
      });
      if (!shown) {
        const msg = getErrorMessage(caught);
        setError(msg);
        showValidationAlert({
          title: 'Não foi possível salvar o modelo',
          messages: [msg],
          tone: 'error',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <DialogHeader>
            <DialogTitle>
              {itemModel ? 'Editar modelo do catálogo' : 'Novo modelo do catálogo'}
            </DialogTitle>
            <DialogDescription>
              Escolha o enquadramento operacional: Equipamento Individual
              (avulso na Logística/Kits de equipamentos), Equipamento em Case
              (vinculado apenas a Cases) ou Acessório (por quantidade dentro de
              Cases).
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label>Enquadramento operacional *</Label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  aria-pressed={!isAccessory && equipmentMode === 'INDIVIDUAL'}
                  onClick={() => {
                    setItemKind('EQUIPAMENTO');
                    setEquipmentMode('INDIVIDUAL');
                    if (isAccessory) {
                      setTrackByAsset(true);
                    }
                  }}
                  className={cn(
                    'flex min-h-12 items-start gap-2.5 rounded-2xl border p-3 text-left transition-all',
                    !isAccessory && equipmentMode === 'INDIVIDUAL'
                      ? 'border-amber-400 bg-amber-50/70 text-zinc-900 ring-1 ring-amber-300/60'
                      : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                  )}
                >
                  <Cpu className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      Equipamento Individual
                    </span>
                    <span className="block text-[11px] leading-4 text-zinc-500">
                      Reservável avulso na Logística e em Kits de equipamentos
                      (por código ou quantidade).
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={!isAccessory && equipmentMode === 'EM_CASE'}
                  onClick={() => {
                    setItemKind('EQUIPAMENTO');
                    setEquipmentMode('EM_CASE');
                    setTrackByAsset(true);
                    setBulkStockQuantity('0');
                  }}
                  className={cn(
                    'flex min-h-12 items-start gap-2.5 rounded-2xl border p-3 text-left transition-all',
                    !isAccessory && equipmentMode === 'EM_CASE'
                      ? 'border-amber-400 bg-amber-50/70 text-zinc-900 ring-1 ring-amber-300/60'
                      : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                  )}
                >
                  <Briefcase className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      Equipamento em Case
                    </span>
                    <span className="block text-[11px] leading-4 text-zinc-500">
                      Unidades físicas com código no Armazém vinculadas a Cases
                      (não sai avulso).
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={itemKind === 'ACESSORIO'}
                  onClick={() => {
                    setItemKind('ACESSORIO');
                    setEquipmentMode('EM_CASE');
                    setTrackByAsset(false);
                    setBulkStockQuantity('0');
                  }}
                  className={cn(
                    'flex min-h-12 items-start gap-2.5 rounded-2xl border p-3 text-left transition-all',
                    itemKind === 'ACESSORIO'
                      ? 'border-amber-400 bg-amber-50/70 text-zinc-900 ring-1 ring-amber-300/60'
                      : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                  )}
                >
                  <Plug className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      Acessório
                    </span>
                    <span className="block text-[11px] leading-4 text-zinc-500">
                      Sem código individual; vinculado exclusivamente a Cases
                      por quantidade.
                    </span>
                  </span>
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="warehouse-item-name">Nome do modelo *</Label>
                <Input
                  id="warehouse-item-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={
                    isAccessory
                      ? 'Ex.: Cabo PowerCON AC 2m / Garra Clamp'
                      : 'Ex.: Painel LED P2.6 Indoor / Moving Beam 380W'
                  }
                  required
                  minLength={2}
                  maxLength={160}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="warehouse-item-category">Categoria *</Label>
                <SearchableSelect
                  id="warehouse-item-category"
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
                  aria-label="Categoria do modelo"
                  invalid={attempted && !categoryId}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="warehouse-item-brand">Marca</Label>
                <Input
                  id="warehouse-item-brand"
                  value={brand}
                  onChange={(event) => setBrand(event.target.value)}
                  maxLength={120}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-item-code">Código comercial</Label>
                <Input
                  id="warehouse-item-code"
                  value={modelCode}
                  onChange={(event) => setModelCode(event.target.value)}
                  maxLength={120}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-item-weight">Peso (kg)</Label>
                <Input
                  id="warehouse-item-weight"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.001"
                  value={weightKg}
                  onChange={(event) => setWeightKg(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-item-power">Potência (W)</Label>
                <Input
                  id="warehouse-item-power"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  value={powerWatts}
                  onChange={(event) => setPowerWatts(event.target.value)}
                />
              </div>

              <div className="space-y-2 rounded-2xl border border-border/70 bg-[#faf9f6] p-3.5 sm:col-span-2">
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                  Dimensões (cm)
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="warehouse-item-height">Altura (cm)</Label>
                    <Input
                      id="warehouse-item-height"
                      type="text"
                      inputMode="decimal"
                      value={heightCm}
                      onChange={(event) => setHeightCm(event.target.value)}
                      placeholder="Ex.: 45,5"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="warehouse-item-length">
                      Comprimento (cm)
                    </Label>
                    <Input
                      id="warehouse-item-length"
                      type="text"
                      inputMode="decimal"
                      value={lengthCm}
                      onChange={(event) => setLengthCm(event.target.value)}
                      placeholder="Ex.: 60"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="warehouse-item-width">Largura (cm)</Label>
                    <Input
                      id="warehouse-item-width"
                      type="text"
                      inputMode="decimal"
                      value={widthCm}
                      onChange={(event) => setWidthCm(event.target.value)}
                      placeholder="Ex.: 40,25"
                    />
                  </div>
                </div>
              </div>

              {isAccessory ? (
                <div className="sv-warm-amber-glow flex items-start gap-3 rounded-2xl p-3.5 sm:col-span-2">
                  <Boxes className="mt-0.5 size-4 shrink-0 text-amber-700" />
                  <div className="min-w-0 text-xs leading-5 text-amber-950">
                    <p className="font-semibold">
                      Acessório vinculado exclusivamente a Cases (sem código
                      individual)
                    </p>
                    <p className="mt-0.5 text-amber-900/85">
                      Acessórios não geram etiqueta individual nem saem avulsos
                      em Kits de equipamentos ou listas de eventos. Adicione-os à
                      receita de um{' '}
                      <strong>Modelo de Case</strong> e confira as quantidades
                      diretamente em cada Case físico.
                    </p>
                  </div>
                </div>
              ) : isCaseEquipment ? (
                <div className="sv-warm-amber-glow flex items-start gap-3 rounded-2xl p-3.5 sm:col-span-2">
                  <Briefcase className="mt-0.5 size-4 shrink-0 text-amber-700" />
                  <div className="min-w-0 text-xs leading-5 text-amber-950">
                    <p className="font-semibold">
                      Equipamento em Case — controle obrigatório por código
                      individual
                    </p>
                    <p className="mt-0.5 text-amber-900/85">
                      Cadastre as unidades físicas reais na aba{' '}
                      <strong>Equipamentos</strong> para compor{' '}
                      <strong>Modelos de Case</strong> e limitar a criação de
                      Cases físicos. Este modelo não aparece para reserva avulsa
                      na Logística.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 rounded-2xl border border-border/70 bg-[#faf9f6] p-3.5 sm:col-span-2">
                  <div className="flex items-start gap-3">
                    <Checkbox
                      id="warehouse-item-track-by-asset"
                      checked={trackByAsset}
                      onCheckedChange={(checked) =>
                        setTrackByAsset(checked === true)
                      }
                      aria-label="Checkout controlado por código individual"
                    />
                    <div className="min-w-0">
                      <Label htmlFor="warehouse-item-track-by-asset">
                        Checkout controlado por código individual
                      </Label>
                      <p className="mt-0.5 text-[11px] leading-5 text-muted-foreground">
                        Ativo: gera equipamentos com código único/QR Code para
                        reserva avulsa na Logística e em Kits de equipamentos.
                        Desmarcado: item individual conferido por Nome ×
                        Quantidade.
                      </p>
                    </div>
                  </div>
                  {!trackByAsset ? (
                    <div className="space-y-1.5 border-t border-border/60 pt-3">
                      <Label htmlFor="warehouse-item-bulk-stock">
                        Quantidade total em estoque *
                      </Label>
                      <Input
                        id="warehouse-item-bulk-stock"
                        type="number"
                        min="0"
                        step="1"
                        inputMode="numeric"
                        value={bulkStockQuantity}
                        onChange={(event) =>
                          setBulkStockQuantity(event.target.value)
                        }
                        required
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Saldo operacional usado pela Logística no cálculo de
                        disponibilidade do período e conferido por quantidade na
                        expedição.
                      </p>
                    </div>
                  ) : null}
                </div>
              )}

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="warehouse-item-description">Descrição</Label>
                <Textarea
                  id="warehouse-item-description"
                  rows={2}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={3000}
                />
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-border/70 p-3.5">
              <p className="text-sm font-medium">Foto do modelo</p>
              <div className="flex flex-wrap items-center gap-3">
                <WarehouseModelImage
                  path={itemModel?.thumbPath}
                  previewUrl={imagePreview}
                  alt={name || 'Modelo de item'}
                  className="size-20 rounded-xl"
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <Input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(event) => {
                      setImageFile(event.target.files?.[0] ?? null);
                      setRemoveImage(false);
                    }}
                    aria-label="Foto do modelo de item"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    PNG, JPG ou WebP até 5 MB. Convertida automaticamente para
                    WebP com miniatura.
                  </p>
                  {itemModel?.imagePath && !imageFile ? (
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
              A foto aparece nos cards do catálogo, equipamentos e telas de
              separação.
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
              {submitting ? 'Salvando...' : 'Salvar modelo'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
