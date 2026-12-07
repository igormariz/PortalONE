import { useEffect, useState, type FormEvent } from 'react';
import type { PersonCategory, VenueType } from '@portalone/shared';
import { Loader2 } from 'lucide-react';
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
import { Switch } from '@/components/ui/switch';
import { ApiError } from '@/lib/api';
import { getErrorMessage, slugify } from '@/lib/format';
import { collectFormIssues } from '@/lib/form-validation';
import { useFormValidation } from '@/hooks/use-form-validation';
import {
  createPersonCategory,
  createVenueType,
  updatePersonCategory,
  updateVenueType,
} from '@/lib/resources';

type SettingKind = 'person-category' | 'venue-type';
type SettingItem = PersonCategory | VenueType;

type SettingFormModalProps = {
  kind: SettingKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: SettingItem | null;
  onSaved: (message: string) => void;
};

export function SettingFormModal({
  kind,
  open,
  onOpenChange,
  item,
  onSaved,
}: SettingFormModalProps) {
  const isCategory = kind === 'person-category';
  const label = isCategory ? 'classificação' : 'tipo de local';
  const validation = useFormValidation();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setName(item?.name ?? '');
    setSlug(item?.slug ?? '');
    setSortOrder(String(item?.sortOrder ?? 0));
    setIsActive(item?.isActive ?? true);
    setSlugTouched(Boolean(item));
    setError(null);
    setSubmitting(false);
  }, [open, item]);

  function handleNameChange(value: string) {
    setName(value);
    if (!item && !slugTouched) {
      setSlug(slugify(value));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'setting-name': 'Nome',
        'setting-slug': 'Identificador',
        'setting-order': 'Ordem',
      },
    });

    if (validation.showIssues(issues, { form })) {
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const parsedSortOrder = Number(sortOrder) || 0;

      if (isCategory) {
        if (item) {
          await updatePersonCategory(item.id, {
            name,
            isActive,
            sortOrder: parsedSortOrder,
          });
        } else {
          await createPersonCategory({
            slug,
            name,
            isActive,
            sortOrder: parsedSortOrder,
          });
        }
      } else if (item) {
        await updateVenueType(item.id, {
          name,
          isActive,
          sortOrder: parsedSortOrder,
        });
      } else {
        await createVenueType({
          slug,
          name,
          isActive,
          sortOrder: parsedSortOrder,
        });
      }

      onSaved(
        `${isCategory ? 'Classificação' : 'Tipo de local'} ${
          item ? 'atualizado' : 'criado'
        } com sucesso.`,
      );
      onOpenChange(false);
    } catch (caughtError) {
      const validationShown = validation.showApiValidationError(caughtError, {
        form,
        fieldLabels: {
          name: 'Nome',
          slug: 'Identificador',
          sortOrder: 'Ordem',
        },
      });
      setError(
        validationShown
          ? null
          : caughtError instanceof ApiError
            ? caughtError.message
            : getErrorMessage(caughtError),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {item ? 'Editar' : 'Nova'} {label}
          </DialogTitle>
          <DialogDescription>
            {item
              ? 'Altere o nome, a ordem ou o status desta configuração.'
              : 'Adicione uma nova opção aos formulários de cadastro.'}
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
              <Label htmlFor="setting-name">Nome</Label>
              <Input
                id="setting-name"
                value={name}
                onChange={(event) => handleNameChange(event.target.value)}
                minLength={2}
                maxLength={120}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="setting-slug">Identificador</Label>
              <Input
                id="setting-slug"
                value={slug}
                onChange={(event) => {
                  setSlug(event.target.value);
                  setSlugTouched(true);
                }}
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                disabled={Boolean(item)}
                required
              />
              <p className="text-xs text-muted-foreground">
                {item
                  ? 'O identificador não pode ser alterado.'
                  : 'Gerado a partir do nome. Use minúsculas, números e hífens.'}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="setting-order">Ordem</Label>
                <Input
                  id="setting-order"
                  type="number"
                  min={0}
                  value={sortOrder}
                  onChange={(event) => setSortOrder(event.target.value)}
                />
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border/70 p-3">
                <div>
                  <p className="text-sm font-medium">Ativo</p>
                  <p className="text-xs text-muted-foreground">
                    Disponível em novos cadastros.
                  </p>
                </div>
                <Switch
                  checked={isActive}
                  onCheckedChange={setIsActive}
                  aria-label="Configuração ativa"
                />
              </div>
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
