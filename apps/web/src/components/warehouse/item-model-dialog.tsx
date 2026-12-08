import { useEffect, useState, type FormEvent } from 'react';
import type {
  WarehouseCategory,
  WarehouseItemKind,
  WarehouseItemModel,
} from '@portalone/shared';
import { ImagePlus, Loader2, Save, Trash2 } from 'lucide-react';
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
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import { getErrorMessage } from '@/lib/format';
import {
  createWarehouseItemModel,
  deleteWarehouseItemModelImage,
  updateWarehouseItemModel,
  uploadWarehouseItemModelImage,
} from '@/lib/resources';
import { WarehouseModelImage } from './warehouse-common';

export function WarehouseItemModelDialog({
  open,
  onOpenChange,
  categories,
  itemModel,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: WarehouseCategory[];
  itemModel: WarehouseItemModel | null;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const [categoryId, setCategoryId] = useState('');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [modelCode, setModelCode] = useState('');
  const [itemKind, setItemKind] = useState<WarehouseItemKind>('EQUIPAMENTO');
  const [trackByAsset, setTrackByAsset] = useState(true);
  const [bulkStockQuantity, setBulkStockQuantity] = useState('0');
  const [description, setDescription] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [powerWatts, setPowerWatts] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCategoryId(itemModel?.categoryId ?? categories[0]?.id ?? '');
    setName(itemModel?.name ?? '');
    setBrand(itemModel?.brand ?? '');
    setModelCode(itemModel?.modelCode ?? '');
    setItemKind(itemModel?.itemKind ?? 'EQUIPAMENTO');
    setTrackByAsset(itemModel?.trackByAsset ?? true);
    setBulkStockQuantity(String(itemModel?.bulkStockQuantity ?? 0));
    setDescription(itemModel?.description ?? '');
    setWeightKg(itemModel?.weightKg !== null && itemModel?.weightKg !== undefined ? String(itemModel.weightKg) : '');
    setPowerWatts(itemModel?.powerWatts !== null && itemModel?.powerWatts !== undefined ? String(itemModel.powerWatts) : '');
    setImageFile(null);
    setRemoveImage(false);
    setError(null);
  }, [open, itemModel, categories]);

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
        'warehouse-item-name': 'Nome do modelo',
        'warehouse-item-category': 'Categoria',
      },
    });

    if (weightKg && (!Number.isFinite(Number(weightKg)) || Number(weightKg) < 0)) {
      issues.push({ fieldId: 'warehouse-item-weight', message: 'Informe um peso válido.' });
    }
    if (
      powerWatts &&
      (!Number.isInteger(Number(powerWatts)) || Number(powerWatts) < 0)
    ) {
      issues.push({ fieldId: 'warehouse-item-power', message: 'Informe uma potência válida em watts.' });
    }
    if (
      !trackByAsset &&
      (!Number.isInteger(Number(bulkStockQuantity)) ||
        Number(bulkStockQuantity) < 0)
    ) {
      issues.push({
        fieldId: 'warehouse-item-bulk-stock',
        message: 'Informe a quantidade total em estoque como inteiro maior ou igual a zero.',
      });
    }

    if (validation.showIssues(issues, { form, title: 'Revise o modelo de item' })) return;

    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        categoryId,
        name: name.trim(),
        brand: brand.trim() || null,
        modelCode: modelCode.trim() || null,
        itemKind,
        trackByAsset,
        bulkStockQuantity: trackByAsset ? 0 : Number(bulkStockQuantity),
        description: description.trim() || null,
        weightKg: weightKg ? Number(weightKg) : null,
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

      onSaved(itemModel ? 'Modelo de item atualizado.' : 'Modelo de item criado.');
      onOpenChange(false);
      void saved;
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar o modelo de item',
      });
      if (!shown) setError(getErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>{itemModel ? 'Editar modelo de item' : 'Novo modelo de item'}</DialogTitle>
            <DialogDescription>
              Cadastre o modelo comercial que dará origem aos patrimônios físicos.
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
                <Label htmlFor="warehouse-item-name">Nome do modelo *</Label>
                <Input
                  id="warehouse-item-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  minLength={2}
                  maxLength={160}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-item-category">Categoria *</Label>
                <Select
                  id="warehouse-item-category"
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
                <Label htmlFor="warehouse-item-kind">Tipo</Label>
                <Select
                  id="warehouse-item-kind"
                  value={itemKind}
                  onChange={(event) => setItemKind(event.target.value as WarehouseItemKind)}
                >
                  <option value="EQUIPAMENTO">Equipamento</option>
                  <option value="ACESSORIO">Acessório</option>
                </Select>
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
                <Label htmlFor="warehouse-item-code">Código do modelo</Label>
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
              <div className="space-y-2 rounded-xl border border-border/70 bg-muted/10 p-3 sm:col-span-2">
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="warehouse-item-track-by-asset"
                    checked={trackByAsset}
                    onCheckedChange={(checked) =>
                      setTrackByAsset(checked === true)
                    }
                    aria-label="Checkout controlado por patrimônio"
                  />
                  <div className="min-w-0">
                    <Label htmlFor="warehouse-item-track-by-asset">
                      Checkout controlado por patrimônio
                    </Label>
                    <p className="mt-0.5 text-[11px] leading-5 text-muted-foreground">
                      Desmarcado, o modelo é conferido por nome e quantidade,
                      sem gerar códigos patrimoniais individuais.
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
                      Este saldo é usado no cálculo de disponibilidade da
                      Logística e não cria patrimônios individuais.
                    </p>
                  </div>
                ) : null}
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="warehouse-item-description">Descrição</Label>
                <Textarea
                  id="warehouse-item-description"
                  rows={3}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={3000}
                />
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-border/70 p-3">
              <p className="text-sm font-medium">Foto do modelo</p>
              <div className="flex flex-wrap items-center gap-3">
                <WarehouseModelImage
                  path={itemModel?.thumbPath}
                  previewUrl={imagePreview}
                  alt={name || 'Modelo de item'}
                  className="size-20"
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
                    PNG, JPG ou WebP até 5 MB. Será convertida para WebP com miniatura.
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
                    <p className="text-xs text-amber-700">A foto será removida ao salvar.</p>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-muted/20 p-2 text-xs text-muted-foreground">
              <ImagePlus className="size-4" />
              A imagem aparece nos patrimônios e ajuda na separação visual do armazém.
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
