import { useEffect, useState, type FormEvent } from 'react';
import type {
  WarehouseCategory,
  WarehouseCategoryCreateRequest,
} from '@portalone/shared';
import { Loader2, Save } from 'lucide-react';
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
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(category?.name ?? '');
    setPrefix(category?.prefix ?? '');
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
      },
    });

    if (!/^[A-Z0-9]{2,8}$/.test(prefix.trim().toUpperCase())) {
      issues.push({
        fieldId: 'warehouse-category-prefix',
        message: 'Use de 2 a 8 caracteres alfanuméricos no prefixo (A-Z e 0-9).',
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
        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>{category ? 'Editar categoria' : 'Nova categoria'}</DialogTitle>
            <DialogDescription>
              O prefixo é usado para gerar códigos de patrimônios e cases.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-category-name">Nome *</Label>
              <Input
                id="warehouse-category-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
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
                  setPrefix(event.target.value.toUpperCase().replace(/\s+/g, ''))
                }
                required
                minLength={2}
                maxLength={8}
                pattern="[A-Z0-9]{2,8}"
                placeholder="LED"
                autoCapitalize="characters"
              />
              <p className="text-[11px] text-muted-foreground">
                2 a 8 caracteres. Exemplos: LED, SOM, CAM. O prefixo não pode ser
                alterado depois que a categoria gerar códigos.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-category-description">Descrição</Label>
              <Textarea
                id="warehouse-category-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={3}
                maxLength={2000}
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
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {submitting ? 'Salvando...' : 'Salvar categoria'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
