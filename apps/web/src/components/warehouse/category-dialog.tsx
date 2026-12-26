import { useEffect, useState, type FormEvent } from 'react';
import type {
  WarehouseCategory,
  WarehouseCategoryCreateRequest,
} from '@portalone/shared';
import { Check, Loader2, Save } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import { getErrorMessage } from '@/lib/format';
import {
  createWarehouseCategory,
  updateWarehouseCategory,
} from '@/lib/resources';
import { cn } from '@/lib/utils';
import { CategoryPill, STUDIO_CATEGORY_COLORS } from './studio-primitives';

export function WarehouseCategoryDialog({
  open,
  onOpenChange,
  category,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: WarehouseCategory | null;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const [name, setName] = useState('');
  const [prefix, setPrefix] = useState('');
  const [color, setColor] = useState('#F59E0B');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(category?.name ?? '');
    setPrefix(category?.prefix ?? '');
    setColor(category?.color ?? '#F59E0B');
    setDescription(category?.description ?? '');
    setError(null);
  }, [open, category]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'warehouse-category-name': 'Nome da categoria',
        'warehouse-category-prefix': 'Prefixo',
        'warehouse-category-color': 'Cor hexadecimal',
      },
    });

    if (!/^[A-Z0-9]{2,8}$/.test(prefix.trim().toUpperCase())) {
      issues.push({
        fieldId: 'warehouse-category-prefix',
        message: 'Use de 2 a 8 caracteres alfanuméricos no prefixo (A-Z e 0-9).',
      });
    }
    if (!/^#[0-9A-Fa-f]{6}$/.test(color.trim())) {
      issues.push({
        fieldId: 'warehouse-category-color',
        message: 'Informe uma cor hexadecimal válida no formato #RRGGBB.',
      });
    }

    if (validation.showIssues(issues, { form, title: 'Revise a categoria' })) {
      return;
    }

    setSubmitting(true);
    setError(null);
    const payload: WarehouseCategoryCreateRequest = {
      name: name.trim(),
      prefix: prefix.trim().toUpperCase(),
      color: color.trim().toUpperCase(),
      description: description.trim() || null,
    };

    try {
      if (category) {
        await updateWarehouseCategory(category.id, payload);
        onSaved('Categoria atualizada.');
      } else {
        await createWarehouseCategory(payload);
        onSaved('Categoria criada.');
      }
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar a categoria',
      });
      if (!shown) setError(getErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <DialogHeader>
            <DialogTitle>
              {category ? 'Editar categoria' : 'Nova categoria'}
            </DialogTitle>
            <DialogDescription>
              Defina o nome, a identificação visual e a cor usada nas etiquetas
              do Armazém e da Logística.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-category-name">Nome *</Label>
                <Input
                  id="warehouse-category-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Ex.: Painéis de LED"
                  required
                  minLength={2}
                  maxLength={120}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-category-prefix">Prefixo *</Label>
                <Input
                  id="warehouse-category-prefix"
                  value={prefix}
                  onChange={(event) =>
                    setPrefix(
                      event.target.value.toUpperCase().replace(/\s+/g, ''),
                    )
                  }
                  required
                  minLength={2}
                  maxLength={8}
                  pattern="[A-Z0-9]{2,8}"
                  placeholder="LED"
                  autoCapitalize="characters"
                  className="sv-stencil uppercase"
                />
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Os códigos do Armazém são somente numéricos e seguem uma sequência
              única compartilhada por Cases, Equipamentos e Kits (ex.:{' '}
              <strong>00001</strong>, <strong>00002</strong>...). O campo acima
              é apenas uma identificação visual da categoria.
            </p>

            <div className="space-y-2 rounded-2xl border border-border/70 bg-[#faf9f6] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="warehouse-category-color">
                  Cor visual da categoria
                </Label>
                <CategoryPill
                  name={name.trim() || 'Prévia da categoria'}
                  prefix={prefix.trim() || 'PRE'}
                  color={color}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {STUDIO_CATEGORY_COLORS.map((swatch) => {
                  const selected =
                    color.toUpperCase() === swatch.toUpperCase();
                  return (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setColor(swatch)}
                      aria-label={`Selecionar cor ${swatch}`}
                      aria-pressed={selected}
                      className={cn(
                        'flex size-9 items-center justify-center rounded-full border-2 text-white transition-transform hover:scale-105',
                        selected
                          ? 'border-zinc-900 ring-2 ring-zinc-900/20'
                          : 'border-white shadow-xs',
                      )}
                      style={{ backgroundColor: swatch }}
                    >
                      {selected ? <Check className="size-4" /> : null}
                    </button>
                  );
                })}
                <Input
                  id="warehouse-category-color"
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                  maxLength={7}
                  placeholder="#F59E0B"
                  className="sv-stencil w-28 uppercase"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="warehouse-category-description">Descrição</Label>
              <Textarea
                id="warehouse-category-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="Observações operacionais sobre a categoria..."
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
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {submitting ? 'Salvando...' : 'Salvar categoria'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
