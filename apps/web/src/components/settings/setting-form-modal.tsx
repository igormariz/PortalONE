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
import { getErrorMessage } from '@/lib/format';
import { createPersonCategory, createVenueType } from '@/lib/resources';

export type SettingKind = 'person-category' | 'venue-type';
type SettingItem = PersonCategory | VenueType;

type SettingFormModalProps = {
  kind: SettingKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (item: SettingItem) => void;
};

export function SettingFormModal({
  kind,
  open,
  onOpenChange,
  onCreated,
}: SettingFormModalProps) {
  const isCategory = kind === 'person-category';
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setName('');
    setError(null);
    setSubmitting(false);
  }, [open, kind]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();

    if (trimmed.length < 2) {
      setError(
        isCategory
          ? 'O nome da classificação deve ter pelo menos 2 caracteres.'
          : 'O nome do tipo de local deve ter pelo menos 2 caracteres.',
      );
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const created = isCategory
        ? await createPersonCategory({ name: trimmed })
        : await createVenueType({ name: trimmed });
      onCreated(created);
      onOpenChange(false);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isCategory ? 'Nova classificação' : 'Novo tipo de local'}
          </DialogTitle>
          <DialogDescription>
            Informe apenas o nome. O cadastro será criado ativo e organizado em
            ordem alfabética.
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
              <Label htmlFor="setting-name">Nome *</Label>
              <Input
                id="setting-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={isCategory ? 'Ex.: Parceiro' : 'Ex.: Galpão'}
                maxLength={120}
                required
                autoFocus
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
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              {submitting ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
