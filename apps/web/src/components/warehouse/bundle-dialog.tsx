import { useEffect, useState, type FormEvent } from 'react';
import type {
  WarehouseBundle,
  WarehouseCaseModel,
  WarehouseItemModel,
} from '@portalone/shared';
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
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import { getErrorMessage } from '@/lib/format';
import {
  createWarehouseBundle,
  updateWarehouseBundle,
} from '@/lib/resources';

type BundleRow = { target: string; quantity: string };

function targetValue(itemModelId: string | null, caseModelId: string | null): string {
  if (itemModelId) return `item:${itemModelId}`;
  if (caseModelId) return `case:${caseModelId}`;
  return '';
}

export function WarehouseBundleDialog({
  open,
  onOpenChange,
  itemModels,
  caseModels,
  bundle,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemModels: WarehouseItemModel[];
  caseModels: WarehouseCaseModel[];
  bundle: WarehouseBundle | null;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rows, setRows] = useState<BundleRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(bundle?.name ?? '');
    setDescription(bundle?.description ?? '');
    setRows(
      bundle?.items.map((item) => ({
        target: targetValue(item.itemModelId, item.caseModelId),
        quantity: String(item.quantity),
      })) ?? [],
    );
    setError(null);
  }, [open, bundle]);

  function addRow() {
    setRows((current) => [...current, { target: '', quantity: '1' }]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: { 'warehouse-bundle-name': 'Nome do conjunto' },
    });

    if (rows.some((row) => !row.target)) {
      issues.push({ message: 'Selecione o modelo de item ou de case em todas as linhas.' });
    }
    if (
      rows.some(
        (row) =>
          !Number.isInteger(Number(row.quantity)) || Number(row.quantity) < 1,
      )
    ) {
      issues.push({ message: 'As quantidades do conjunto devem ser inteiras e maiores que zero.' });
    }
    if (new Set(rows.map((row) => row.target).filter(Boolean)).size !== rows.filter((row) => row.target).length) {
      issues.push({ message: 'Não repita o mesmo modelo no conjunto.' });
    }

    if (validation.showIssues(issues, { form, title: 'Revise o conjunto' })) return;

    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        items: rows.map((row) => {
          const [kind, id] = row.target.split(':');
          return {
            itemModelId: kind === 'item' && id ? id : null,
            caseModelId: kind === 'case' && id ? id : null,
            quantity: Number(row.quantity),
          };
        }),
      };

      if (bundle) {
        await updateWarehouseBundle(bundle.id, payload);
        onSaved('Conjunto atualizado.');
      } else {
        await createWarehouseBundle(payload);
        onSaved('Conjunto criado.');
      }
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar o conjunto',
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
            <DialogTitle>{bundle ? 'Editar conjunto' : 'Novo conjunto'}</DialogTitle>
            <DialogDescription>
              Monte kits com modelos de item e/ou modelos de case e suas quantidades.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-bundle-name">Nome do conjunto *</Label>
              <Input
                id="warehouse-bundle-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                minLength={2}
                maxLength={160}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-bundle-description">Descrição</Label>
              <Textarea
                id="warehouse-bundle-description"
                rows={2}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={3000}
              />
            </div>

            <div className="space-y-3 rounded-xl border border-border/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">Composição do conjunto</p>
                  <p className="text-[11px] text-muted-foreground">
                    O mesmo modelo não pode aparecer duas vezes.
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={addRow}>
                  <Plus className="size-4" />
                  Adicionar linha
                </Button>
              </div>

              {rows.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Nenhum item adicionado ao conjunto.
                </p>
              ) : (
                <div className="space-y-2">
                  {rows.map((row, index) => (
                    <div key={index} className="grid gap-2 sm:grid-cols-[1fr_100px_44px]">
                      <Select
                        value={row.target}
                        onChange={(event) =>
                          setRows((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, target: event.target.value }
                                : item,
                            ),
                          )
                        }
                        aria-label={`Modelo do conjunto ${index + 1}`}
                        required
                      >
                        <option value="">Selecione o modelo</option>
                        <optgroup label="Modelos de item">
                          {itemModels.map((item) => (
                            <option key={item.id} value={`item:${item.id}`}>
                              {item.name} · {item.categoryPrefix}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Modelos de case">
                          {caseModels.map((item) => (
                            <option key={item.id} value={`case:${item.id}`}>
                              {item.name} · {item.categoryPrefix}
                            </option>
                          ))}
                        </optgroup>
                      </Select>
                      <Input
                        type="number"
                        min="1"
                        step="1"
                        value={row.quantity}
                        onChange={(event) =>
                          setRows((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, quantity: event.target.value }
                                : item,
                            ),
                          )
                        }
                        aria-label={`Quantidade ${index + 1}`}
                        required
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() =>
                          setRows((current) => current.filter((_, itemIndex) => itemIndex !== index))
                        }
                        aria-label={`Remover linha ${index + 1}`}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {submitting ? 'Salvando...' : 'Salvar conjunto'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
