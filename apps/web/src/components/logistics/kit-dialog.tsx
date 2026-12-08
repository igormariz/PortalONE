import { useEffect, useState, type FormEvent } from 'react';
import type { LogisticsKit } from '@portalone/shared';
import { Loader2, Plus, Save, Trash2 } from 'lucide-react';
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
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '@/components/ui/searchable-select';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import { getErrorMessage } from '@/lib/format';
import {
  createLogisticsKit,
  listWarehouseCaseModels,
  listWarehouseItemModels,
  updateLogisticsKit,
} from '@/lib/resources';
import {
  caseModelOption,
  itemModelOption,
  renderCaseModelOption,
  renderItemModelOption,
} from '@/components/warehouse/warehouse-search-options';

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
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rows, setRows] = useState<KitRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(kit?.name ?? '');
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

  function addRow() {
    setRows((current) => [
      ...current,
      { kind: 'ITEM', modelId: '', quantity: '1' },
    ]);
  }

  function updateRow(index: number, patch: Partial<KitRow>) {
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...patch } : row,
      ),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: { 'logistics-kit-name': 'Nome do kit' },
    });

    const emptyRowIndex = rows.findIndex((row) => !row.modelId);
    if (emptyRowIndex >= 0) {
      issues.push({
        fieldId: `logistics-kit-model-${emptyRowIndex}`,
        message: 'Selecione o modelo em todas as linhas do kit.',
      });
    }
    if (
      rows.some(
        (row) =>
          !Number.isInteger(Number(row.quantity)) || Number(row.quantity) < 1,
      )
    ) {
      issues.push({
        message: 'As quantidades do kit devem ser inteiras e maiores que zero.',
      });
    }
    const keys = rows
      .filter((row) => row.modelId)
      .map((row) => `${row.kind}:${row.modelId}`);
    if (new Set(keys).size !== keys.length) {
      issues.push({ message: 'Não repita o mesmo modelo no kit.' });
    }

    setAttempted(true);
    if (validation.showIssues(issues, { form, title: 'Revise o kit' })) return;

    setSubmitting(true);
    setError(null);
    try {
      const payload = {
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
        onSaved('Kit atualizado.');
      } else {
        await createLogisticsKit(payload);
        onSaved('Kit criado.');
      }
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar o kit',
      });
      if (!shown) setError(getErrorMessage(caught));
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
            <DialogTitle>{kit ? 'Editar kit' : 'Novo kit'}</DialogTitle>
            <DialogDescription>
              Monte kits com modelos de item e/ou modelos de case e suas
              quantidades. O kit é aplicado como demandas independentes.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="logistics-kit-name">Nome do kit *</Label>
              <Input
                id="logistics-kit-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                minLength={2}
                maxLength={160}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="logistics-kit-description">Descrição</Label>
              <Textarea
                id="logistics-kit-description"
                rows={2}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={3000}
              />
            </div>

            <div className="space-y-3 rounded-xl border border-border/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">Composição do kit</p>
                  <p className="text-[11px] text-muted-foreground">
                    Busque modelos de item ou de case. O mesmo modelo não pode
                    aparecer duas vezes.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addRow}
                >
                  <Plus className="size-4" />
                  Adicionar linha
                </Button>
              </div>

              {rows.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Nenhum item adicionado ao kit.
                </p>
              ) : (
                <div className="space-y-2">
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
                        className="grid gap-2 sm:grid-cols-[120px_1fr_100px_44px]"
                      >
                        <Select
                          value={row.kind}
                          onChange={(event) => {
                            const kind = event.target.value as KitKind;
                            updateRow(index, {
                              kind,
                              modelId: '',
                              selectedOption: undefined,
                            });
                          }}
                          aria-label={`Tipo do modelo ${index + 1}`}
                        >
                          <option value="ITEM">Modelo de Item</option>
                          <option value="CASE">Modelo de Case</option>
                        </Select>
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
                              ? 'Buscar modelo de item...'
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
                                limit: 30,
                              });
                              const filtered = models.filter(
                                (model) =>
                                  model.id === row.modelId ||
                                  !blocked.has(model.id),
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
                          aria-label={`Modelo do kit ${index + 1}`}
                          invalid={attempted && !row.modelId}
                          required
                        />
                        <Input
                          type="number"
                          min="1"
                          step="1"
                          value={row.quantity}
                          onChange={(event) =>
                            updateRow(index, { quantity: event.target.value })
                          }
                          aria-label={`Quantidade ${index + 1}`}
                          required
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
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
              {submitting ? 'Salvando...' : 'Salvar kit'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
